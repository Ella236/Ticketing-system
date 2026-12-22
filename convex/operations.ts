import { paginationOptsValidator } from "convex/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { audit, byId, clean, fail, nextNumber, publicFields, requireUser } from "./access";
import { deploymentStatus, environment } from "./schema";
import { applicationIds, detectionSeverity } from "../shared/operationsCatalog";
import { openIncident, recover } from "./monitoring";
import { notify } from "./notifications";

const environments = ["Production", "Staging", "UAT"] as const;
const HOUR = 3600000;
const anomalyStatus = v.union(v.literal("Open"), v.literal("Investigating"), v.literal("Resolved"));
const releaseKind = v.union(
  v.literal("Major"),
  v.literal("Minor"),
  v.literal("Patch"),
  v.literal("Hotfix"),
);

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx, "Agent");
    const [paused, hourly, matrix] = await Promise.all([
      ctx.db.query("pausedRules").collect(),
      ctx.db
        .query("anomalyHourly")
        .withIndex("by_bucket", (q) =>
          q.gte("bucket", Math.floor(Date.now() / HOUR) * HOUR - 23 * HOUR),
        )
        .collect(),
      Promise.all(
        applicationIds.flatMap((appId) =>
          environments.map((env) =>
            ctx.db
              .query("deployments")
              .withIndex("by_environment", (q) =>
                q.eq("appId", appId).eq("env", env).eq("status", "Succeeded"),
              )
              .order("desc")
              .first(),
          ),
        ),
      ),
    ]);
    return {
      hourly: hourly.map(publicFields),
      liveDeployments: matrix.flatMap((row) => (row ? [publicFields(row)] : [])),
      paused: paused.map((item) => item.id),
    };
  },
});

function displayAnomaly(row: Doc<"anomalies">) {
  const scale =
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: row.currency ?? "KES",
    }).resolvedOptions().maximumFractionDigits ?? 2;
  return {
    ...publicFields(row),
    amount: row.amountMinor === undefined ? undefined : row.amountMinor / 10 ** scale,
  };
}

export const anomalies = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireUser(ctx, "Agent");
    const result = await ctx.db
      .query("anomalies")
      .withIndex("by_detected")
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(displayAnomaly) };
  },
});

export const deployments = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireUser(ctx, "Agent");
    const result = await ctx.db
      .query("deployments")
      .withIndex("by_started")
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(publicFields) };
  },
});

export const versions = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireUser(ctx, "Agent");
    const result = await ctx.db.query("releases").order("desc").paginate(paginationOpts);
    return { ...result, page: result.page.map(publicFields) };
  },
});

export const updateAnomaly = mutation({
  args: {
    id: v.string(),
    status: anomalyStatus,
    note: v.optional(v.string()),
    ownerId: v.optional(v.string()),
  },
  handler: async (ctx, { id, status, note, ownerId }) => {
    const user = await requireUser(ctx, "Agent");
    const row = await byId(ctx, "anomalies", id);
    if (!row) return fail("Anomaly unavailable.");
    if (ownerId) {
      const owner = await byId(ctx, "profiles", ownerId);
      if (!owner || owner.status !== "Active" || owner.role === "Reporter")
        return fail("Select an active staff member.");
    }
    if (status === "Resolved" && !note?.trim()) return fail("Enter the resolution note.");
    if (note && note.length > 4000) return fail("The note is too long.");
    await ctx.db.patch(row._id, {
      status,
      note,
      ownerId,
      resolvedAt: status === "Resolved" ? (row.resolvedAt ?? Date.now()) : undefined,
    });
    if (status === "Resolved")
      await recover(ctx, `banking:${id}`, `Anomaly resolved by ${user.name}`);
    else if (row.status === "Resolved" && detectionSeverity[row.checkId] === "Critical")
      await openIncident(ctx, {
        key: `banking:${id}`,
        serverId: "",
        kind: "anomaly",
        title: `Reopened critical banking anomaly · ${row.checkId}`,
        detail: row.detail,
      });
    await audit(ctx, user.id, status, "anomalies", id);
  },
});

export const pauseRule = mutation({
  args: { id: v.string(), paused: v.boolean() },
  handler: async (ctx, { id, paused }) => {
    const user = await requireUser(ctx, "Agent");
    if (!Object.hasOwn(detectionSeverity, id)) return fail("Unknown detection rule.");
    const row = await byId(ctx, "pausedRules", id);
    if (paused && !row) await ctx.db.insert("pausedRules", { id });
    if (!paused && row) await ctx.db.delete(row._id);
    await audit(ctx, user.id, paused ? "pause" : "resume", "detectionRules", id);
  },
});

export const recordAnomaly = internalMutation({
  args: {
    ruleCode: v.string(),
    reference: v.string(),
    branch: v.string(),
    amountMinor: v.optional(v.number()),
    currency: v.optional(v.string()),
    detail: v.string(),
    detectedAt: v.optional(v.number()),
    externalId: v.string(),
  },
  handler: async (ctx, input) => {
    const checkId = input.ruleCode;
    if (!Object.hasOwn(detectionSeverity, checkId)) return fail("Unknown detection rule.");
    const externalId = clean(input.externalId, 120);
    const existing = await ctx.db
      .query("anomalies")
      .withIndex("by_external", (q) => q.eq("externalId", externalId))
      .unique();
    if (existing) return { id: existing.id, duplicate: true };
    if (await byId(ctx, "pausedRules", checkId)) return { paused: true };
    if (
      input.amountMinor !== undefined &&
      (!Number.isSafeInteger(input.amountMinor) || !/^[A-Z]{3}$/.test(input.currency ?? ""))
    )
      return fail("Use an integer amount in minor units and a three-letter currency code.");
    const at = input.detectedAt ?? Date.now();
    if (!Number.isSafeInteger(at) || at < 0 || at > Date.now() + 60000)
      return fail("Invalid detection time.");
    const id = `ANM-${await nextNumber(ctx, "anomaly", 1000)}`;
    const reference = clean(input.reference, 120);
    const branch = clean(input.branch, 120);
    const detail = clean(input.detail, 4000);
    await ctx.db.insert("anomalies", {
      id,
      checkId,
      at,
      reference,
      branch,
      detail,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status: "Open",
      externalId,
    });
    const bucket = Math.floor(at / HOUR) * HOUR;
    const critical = detectionSeverity[checkId] === "Critical" ? 1 : 0;
    const totals = await ctx.db
      .query("anomalyHourly")
      .withIndex("by_bucket", (q) => q.eq("bucket", bucket))
      .unique();
    if (totals)
      await ctx.db.patch(totals._id, {
        count: totals.count + 1,
        critical: totals.critical + critical,
      });
    else await ctx.db.insert("anomalyHourly", { bucket, count: 1, critical });
    if (critical) {
      const policy = await ctx.db.query("policies").first();
      await openIncident(ctx, {
        key: `banking:${id}`,
        serverId: "",
        kind: "anomaly",
        policyId: policy?.id,
        title: `Critical banking anomaly · ${checkId}`,
        detail,
      });
    } else {
      const staff = (await ctx.db.query("profiles").collect()).filter(
        (user) => user.role !== "Reporter",
      );
      await notify(
        ctx,
        staff.map((user) => user.id),
        "status",
        `Banking anomaly ${id}`,
        detail,
      );
    }
    await audit(ctx, "banking-webhook", "ingest", "anomalies", id);
    return { id };
  },
});

export const recordRelease = mutation({
  args: {
    appId: v.string(),
    version: v.string(),
    kind: releaseKind,
    title: v.string(),
    notes: v.array(v.string()),
    tickets: v.array(v.string()),
  },
  handler: async (ctx, input) => {
    const user = await requireUser(ctx, "Agent");
    if (
      !applicationIds.includes(input.appId) ||
      !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(input.version) ||
      input.version.length > 80
    )
      return fail("Select an application and enter a valid version.");
    const row = await ctx.db
      .query("releases")
      .withIndex("by_app_version", (q) => q.eq("appId", input.appId).eq("version", input.version))
      .unique();
    if (row) return fail("That version is already recorded.");
    if (input.notes.length > 100 || input.tickets.length > 100)
      return fail("Too many release notes or linked tickets.");
    for (const key of input.tickets)
      if (!(await byId(ctx, "tickets", key))) return fail(`Ticket ${key} does not exist.`);
    return ctx.db.insert("releases", {
      ...input,
      title: clean(input.title, 200),
      notes: input.notes.map((note) => clean(note, 2000)),
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      authorId: user.id,
    });
  },
});

export const recordDeployment = internalMutation({
  args: {
    application: v.string(),
    version: v.string(),
    environment,
    status: deploymentStatus,
    externalId: v.string(),
    actor: v.string(),
    startedAt: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, input) => {
    if (!applicationIds.includes(input.application)) return fail("Unknown application.");
    const externalId = clean(input.externalId, 150);
    const by = clean(input.actor, 100);
    const version = clean(input.version, 80);
    const existing = await ctx.db
      .query("deployments")
      .withIndex("by_external", (q) => q.eq("externalId", externalId))
      .unique();
    if (existing) {
      if (
        existing.appId !== input.application ||
        existing.version !== version ||
        existing.env !== input.environment
      )
        return fail("This external ID belongs to another deployment.");
      if (
        existing.status === input.status ||
        input.status === "In progress" ||
        existing.status === "Rolled back"
      )
        return { id: existing.id };
      if (existing.status !== "In progress" && input.status !== "Rolled back")
        return fail("A completed deployment cannot change result.");
    }
    const startedAt = existing?.startedAt ?? input.startedAt ?? Date.now();
    if (!Number.isSafeInteger(startedAt) || startedAt < 0 || startedAt > Date.now() + 60000)
      return fail("Invalid deployment start time.");
    const id = existing?.id ?? `DEP-${await nextNumber(ctx, "deployment", 299)}`;
    const data = {
      id,
      appId: input.application,
      version,
      env: input.environment,
      status: input.status,
      by,
      startedAt,
      externalId,
      durationSec:
        input.status === "In progress"
          ? undefined
          : Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
      note: input.note?.trim().slice(0, 4000) ?? existing?.note,
    };
    if (existing) await ctx.db.patch(existing._id, data);
    else await ctx.db.insert("deployments", data);
    if (input.environment === "Production" && input.status === "Failed") {
      const policy = await ctx.db.query("policies").first();
      await openIncident(ctx, {
        key: `deployment:${id}`,
        serverId: "",
        kind: "deployment",
        policyId: policy?.id,
        title: `Production deployment failed · ${input.application} ${version}`,
        detail: data.note || `Pipeline reported a failure for ${id}.`,
      });
    }
    if (input.status !== "In progress") await recover(ctx, `stuck:${id}`, "Deployment finished");
    await audit(ctx, "deployment-webhook", input.status, "deployments", id);
    return { id };
  },
});

export const stuck = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const item of await ctx.db
      .query("deployments")
      .withIndex("by_status_started", (q) =>
        q.eq("status", "In progress").lt("startedAt", Date.now() - 30 * 60000),
      )
      .take(100)) {
      await openIncident(ctx, {
        key: `stuck:${item.id}`,
        serverId: "",
        kind: "deployment",
        title: `Deployment appears stuck · ${item.id}`,
        detail: `${item.appId} ${item.version} has been running for more than 30 minutes.`,
      });
    }
  },
});
