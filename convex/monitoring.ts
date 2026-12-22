import { sameValue } from "../shared/equality";
import { v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { audit, byId, clean, fail, nextNumber, publicFields, requireUser } from "./access";
import { sample } from "./schema";
import { notify } from "./notifications";
import { internal } from "./_generated/api";
import { onCallAt } from "../shared/oncall";

const MIN = 60000;
const HOUR = MIN * 60;
const DAY = HOUR * 24;
const STALE = 60000;
const OFFLINE = 90000;
const editable = v.union(
  v.literal("servers"),
  v.literal("rules"),
  v.literal("checks"),
  v.literal("policies"),
  v.literal("rotations"),
  v.literal("overrides"),
  v.literal("incidents"),
);
const values = v.record(v.string(), v.any());

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx, "Agent");
    const [servers, rules, checks, policies, rotations, overrides, incidents] = await Promise.all([
      ctx.db.query("servers").collect(),
      ctx.db.query("rules").collect(),
      ctx.db.query("checks").order("desc").collect(),
      ctx.db.query("policies").collect(),
      ctx.db.query("rotations").collect(),
      ctx.db.query("overrides").collect(),
      ctx.db.query("incidents").order("desc").take(1000),
    ]);
    return {
      servers: servers.map(publicFields),
      rules: rules.map(publicFields),
      policies: policies.map(publicFields),
      rotations: rotations.map(publicFields),
      overrides: overrides.map(publicFields),
      incidents: incidents.map(publicFields),
      checks: await Promise.all(
        checks.map(async (check) => ({
          ...publicFields(check),
          pings: (
            await ctx.db
              .query("pings")
              .withIndex("by_check", (q) => q.eq("checkId", check.id))
              .order("desc")
              .take(30)
          ).map(({ at, source }) => ({ at, source })),
        })),
      ),
    };
  },
});

export const samples = query({
  args: {
    serverId: v.string(),
    hours: v.union(v.literal(1), v.literal(6), v.literal(24), v.literal(168)),
  },
  handler: async (ctx, { serverId, hours }) => {
    await requireUser(ctx, "Agent");
    const since = Date.now() - hours * HOUR;
    const rows = await ctx.db
      .query(hours === 168 ? "serverRollups" : "serverSamples")
      .withIndex("by_server_at", (q) => q.eq("serverId", serverId).gte("at", since))
      .order("desc")
      .take(3000);
    return rows.reverse().map(({ at, metrics }) => ({ at, metrics }));
  },
});

const fields = {
  servers: ["name", "os", "arch", "agent", "group", "cores", "memGb", "diskGb", "policyId"],
  rules: ["serverId", "metric", "threshold", "minutes", "enabled"],
  checks: ["name", "periodMin", "graceMin", "policyId", "paused"],
  policies: ["name", "steps"],
  rotations: [
    "name",
    "timezone",
    "participants",
    "cadence",
    "customDays",
    "startsAt",
    "atOnce",
    "restrict",
  ],
  overrides: ["userId", "from", "to"],
  incidents: ["status"],
};

export const change = mutation({
  args: {
    edits: v.array(
      v.object({
        table: editable,
        id: v.string(),
        before: values,
        after: values,
        remove: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, { edits }) => {
    const user = await requireUser(ctx, "Agent");
    if (edits.length > 100) return fail("Too many monitoring changes.");
    for (const edit of edits) {
      const { table, id, before, after, remove } = edit;
      const current = await byId(ctx, table, id);
      if (table === "incidents") {
        const row = await byId(ctx, "incidents", id);
        if (!row || remove) return fail("Incident unavailable.");
        if (
          row.status !== before.status ||
          !["acknowledged", "resolved"].includes(after.status) ||
          row.status === "resolved" ||
          (after.status === "acknowledged" && row.status !== "open")
        )
          return fail("The incident already changed.");
        const at = Date.now();
        await ctx.db.patch(row._id, {
          status: after.status,
          ...(after.status === "acknowledged" ? { acknowledgedAt: at } : { resolvedAt: at }),
          events: [
            ...row.events,
            {
              at,
              text: `${after.status === "acknowledged" ? "Acknowledged" : "Resolved"} by ${user.name}`,
            },
          ],
        });
      } else if (remove) {
        if (!current) continue;
        await ctx.db.delete(current._id);
        if (table === "checks") await recover(ctx, `check:${id}`, "Healthcheck removed");
        if (table === "servers" || table === "rules") {
          for (const item of await ctx.db.query("incidents").collect()) {
            if (
              item.status !== "resolved" &&
              ((table === "servers" && item.serverId === id) ||
                (table === "rules" && item.key.startsWith(`threshold:${id}:`)))
            )
              await recover(ctx, item.key, "Monitor removed");
          }
        }
      } else {
        const patch = Object.fromEntries(
          Object.entries(after).filter(([key]) => fields[table].includes(key)),
        );
        for (const key of Object.keys(patch)) {
          if (
            current &&
            !sameValue((current as Record<string, unknown>)[key] ?? null, before[key] ?? null)
          )
            return fail("The monitoring record changed. Try again.");
        }
        const next = { ...current, ...patch } as Record<string, any>;
        if ("name" in next) clean(next.name, 120);
        if ("policyId" in next && next.policyId && !(await byId(ctx, "policies", next.policyId)))
          return fail("Select an existing policy.");
        if (
          table === "rules" &&
          (!Number.isFinite(next.threshold) ||
            next.threshold <= 0 ||
            next.threshold >= 100 ||
            !Number.isInteger(next.minutes) ||
            next.minutes < 1 ||
            next.minutes > 60 ||
            (next.serverId !== "all" && !(await byId(ctx, "servers", next.serverId))))
        )
          return fail("Invalid alert rule.");
        if (
          table === "checks" &&
          (!Number.isInteger(next.periodMin) ||
            next.periodMin < 1 ||
            next.periodMin > 525600 ||
            !Number.isInteger(next.graceMin) ||
            next.graceMin < 1 ||
            next.graceMin > 1440)
        )
          return fail("Invalid healthcheck schedule.");
        if (
          table === "overrides" &&
          (!(next.from < next.to) || !(await activeStaff(ctx, next.userId)))
        )
          return fail("Invalid on-call override.");
        if (table === "rotations") {
          try {
            new Intl.DateTimeFormat("en", { timeZone: next.timezone });
          } catch {
            return fail("Invalid time zone.");
          }
          if (
            !Number.isInteger(next.atOnce) ||
            next.atOnce < 1 ||
            next.customDays < 1 ||
            next.participants.length > 50 ||
            !Number.isFinite(next.startsAt) ||
            (next.restrict &&
              ![next.restrict.from, next.restrict.to].every((time) =>
                /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),
              ))
          )
            return fail("Invalid rotation.");
          for (const id of next.participants)
            if (!(await activeStaff(ctx, id)))
              return fail("Select active staff for this rotation.");
        }
        if (
          table === "policies" &&
          (next.steps.length > 20 ||
            next.steps.some(
              (step: { afterMin: number }) =>
                !Number.isFinite(step.afterMin) || step.afterMin < 0 || step.afterMin > 10080,
            ))
        )
          return fail("Invalid escalation policy.");
        if (current) await ctx.db.patch(current._id, patch);
        else {
          if (Object.keys(before).length) return fail("The monitoring record was removed.");
          const initial =
            table === "servers"
              ? { state: "stale", registeredAt: Date.now() }
              : table === "checks"
                ? { token: crypto.randomUUID(), createdAt: Date.now() }
                : {};
          // Convex validates the final row against the schema for the selected table.
          await ctx.db.insert(table, { id, ...patch, ...initial } as never);
        }
        if (table === "checks" && after.paused === true)
          await recover(ctx, `check:${id}`, "Healthcheck paused");
      }
      await audit(ctx, user.id, remove ? "remove" : "update", table, id);
    }
  },
});

async function activeStaff(ctx: MutationCtx, id: string) {
  const row = await byId(ctx, "profiles", id);
  return row?.status === "Active" && row.role !== "Reporter" ? row : null;
}

export async function openIncident(
  ctx: MutationCtx,
  input: Pick<Doc<"incidents">, "key" | "serverId" | "kind" | "policyId" | "title" | "detail">,
) {
  const rows = await ctx.db
    .query("incidents")
    .withIndex("by_key", (q) => q.eq("key", input.key))
    .order("desc")
    .take(1);
  if (rows[0] && !rows[0].conditionClearedAt) return rows[0].id;
  const id = `INC-${String(await nextNumber(ctx, "incident")).padStart(3, "0")}`;
  const at = Date.now();
  await ctx.db.insert("incidents", {
    id,
    ...input,
    openedAt: at,
    status: "open",
    events: [{ at, text: "Incident opened" }],
  });
  const policy = input.policyId ? await byId(ctx, "policies", input.policyId) : null;
  const steps = (policy?.steps ?? []).sort((a, b) => a.afterMin - b.afterMin);
  for (const step of steps)
    await ctx.scheduler.runAfter(step.afterMin * MIN, internal.monitoring.escalate, { id, step });
  const staff = (await ctx.db.query("profiles").collect())
    .filter((row) => row.role === "Admin")
    .map((row) => row.id);
  await notify(ctx, staff, "status", `${id} · ${input.title}`, input.detail);
  return id;
}

export async function recover(ctx: MutationCtx, key: string, text: string) {
  const item = await ctx.db
    .query("incidents")
    .withIndex("by_key", (q) => q.eq("key", key))
    .order("desc")
    .first();
  if (!item || item.conditionClearedAt) return;
  const at = Date.now();
  await ctx.db.patch(item._id, {
    status: "resolved",
    resolvedAt: item.resolvedAt ?? at,
    conditionClearedAt: at,
    events: [...item.events, { at, text }],
  });
}

export const escalate = internalMutation({
  args: {
    id: v.string(),
    step: v.object({
      id: v.string(),
      afterMin: v.number(),
      channel: v.string(),
      target: v.string(),
    }),
  },
  handler: async (ctx, { id, step }) => {
    const row = await byId(ctx, "incidents", id);
    if (!row || row.status !== "open") return;
    const at = Date.now();
    const rotations = await ctx.db.query("rotations").collect();
    const overrides = await ctx.db.query("overrides").collect();
    const duty = onCallAt(rotations, at, overrides);
    const targets =
      step.target === "primary"
        ? [duty.primary]
        : step.target === "everyone"
          ? rotations.flatMap((rotation) => rotation.participants)
          : step.target === "secondary"
            ? [duty.secondary]
            : [step.target];
    const recipients = [];
    for (const id of new Set(targets)) {
      if (!id) continue;
      const person = await activeStaff(ctx, id);
      if (person) recipients.push(person);
    }
    const title = `${row.id} · ${row.title}`;
    if (step.channel === "In-app")
      await notify(
        ctx,
        recipients.map((item) => item.id),
        "status",
        title,
        row.detail,
      );
    else if (step.channel === "Chat") {
      const channelId = "incident-alerts";
      if (!(await byId(ctx, "channels", channelId)))
        await ctx.db.insert("channels", {
          id: channelId,
          kind: "channel",
          name: channelId,
          topic: "Escalated incidents",
          isPrivate: true,
          createdBy: "",
        });
      for (const person of recipients) {
        const membership = await ctx.db
          .query("channelMembers")
          .withIndex("by_channel_user", (q) => q.eq("channelId", channelId).eq("userId", person.id))
          .unique();
        if (!membership)
          await ctx.db.insert("channelMembers", { channelId, userId: person.id, lastReadAt: 0 });
      }
      if (recipients.length)
        await ctx.db.insert("messages", {
          id: crypto.randomUUID(),
          channelId,
          authorId: "",
          at,
          text: `${title}\n${row.detail}`,
          reactions: {},
          system: true,
        });
    } else if (recipients.length) {
      await ctx.scheduler.runAfter(0, internal.delivery.send, {
        id,
        channel: step.channel,
        recipients: recipients.map((person) => ({ id: person.id, email: person.email })),
        title,
        body: row.detail,
      });
    }
    const text = recipients.length
      ? `${step.channel}: ${recipients.map((item) => item.name).join(", ")}${["In-app", "Chat"].includes(step.channel) ? "" : " (queued)"}`
      : `No active recipient for ${step.channel}`;
    await ctx.db.patch(row._id, { events: [...row.events, { at, text }] });
  },
});

async function ping(ctx: MutationCtx, check: Doc<"checks">, source: "Manual" | "External") {
  if (check.paused) return;
  const at = Date.now();
  await ctx.db.patch(check._id, { lastPingAt: at });
  await ctx.db.insert("pings", { checkId: check.id, at, source });
  await recover(ctx, `check:${check.id}`, "Recovered: a ping arrived");
}
export const manualPing = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    await requireUser(ctx, "Agent");
    const row = await byId(ctx, "checks", id);
    if (!row || row.paused) return fail("This healthcheck is unavailable or paused.");
    await ping(ctx, row, "Manual");
  },
});
export const recordPing = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const row = await ctx.db
      .query("checks")
      .withIndex("by_token", (q) => q.eq("token", token))
      .unique();
    if (!row) return false;
    await ping(ctx, row, "External");
    return true;
  },
});

export const recordSample = internalMutation({
  args: {
    serverId: v.string(),
    metrics: sample,
    host: v.optional(
      v.object({
        arch: v.string(),
        agent: v.string(),
        cores: v.number(),
        memGb: v.number(),
        diskGb: v.number(),
        bootAt: v.optional(v.number()),
      }),
    ),
  },
  handler: async (ctx, { serverId, metrics, host }) => {
    const row = await byId(ctx, "servers", serverId);
    if (!row) return fail("Unknown server.");
    for (const [key, value] of Object.entries(metrics)) {
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        (["cpu", "cpuUser", "cpuSys", "memory", "disk"].includes(key) && value > 100)
      )
        return fail("Invalid metric.");
    }
    if (
      host &&
      (!host.arch.trim() ||
        host.arch.length > 80 ||
        !host.agent.trim() ||
        host.agent.length > 80 ||
        !Number.isSafeInteger(host.cores) ||
        host.cores < 1 ||
        !Number.isFinite(host.memGb) ||
        host.memGb <= 0 ||
        !Number.isFinite(host.diskGb) ||
        host.diskGb <= 0 ||
        (host.bootAt !== undefined &&
          (!Number.isSafeInteger(host.bootAt) || host.bootAt < 0 || host.bootAt > Date.now())))
    )
      return fail("Invalid host information.");
    const at = Date.now();
    await ctx.db.insert("serverSamples", { serverId, at, metrics });
    await ctx.db.patch(row._id, {
      ...host,
      state: "online",
      lastSeenAt: at,
      downSince: undefined,
      metrics,
    });
    await recover(ctx, `offline:${serverId}`, "Recovered: metrics are arriving again");
    const rules = (await ctx.db.query("rules").collect()).filter(
      (rule) => rule.enabled && (rule.serverId === "all" || rule.serverId === serverId),
    );
    for (const rule of rules) {
      const key = `threshold:${rule.id}:${serverId}`;
      if (metrics[rule.metric] <= rule.threshold) {
        await recover(ctx, key, "Recovered: below the alert threshold");
        continue;
      }
      const since = at - rule.minutes * MIN;
      const samples = await ctx.db
        .query("serverSamples")
        .withIndex("by_server_at", (q) => q.eq("serverId", serverId).gte("at", since - OFFLINE))
        .order("desc")
        .take(500);
      if (!samples.length || samples[samples.length - 1].at > since) continue;
      if (
        samples.some(
          (point, index) =>
            point.metrics[rule.metric] <= rule.threshold ||
            (index > 0 && samples[index - 1].at - point.at > OFFLINE),
        )
      )
        continue;
      await openIncident(ctx, {
        key,
        serverId,
        policyId: row.policyId,
        kind: "threshold",
        title: `${row.name} ${rule.metric} above ${rule.threshold}%`,
        detail: `${rule.metric} remained above ${rule.threshold}% for ${rule.minutes} minutes.`,
      });
    }
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const at = Date.now();
    for (const check of await ctx.db.query("checks").collect()) {
      if (
        !check.paused &&
        at - (check.lastPingAt ?? check.createdAt) > (check.periodMin + check.graceMin) * MIN
      )
        await openIncident(ctx, {
          key: `check:${check.id}`,
          serverId: "",
          policyId: check.policyId,
          kind: "healthcheck",
          title: `${check.name} missed its check-in`,
          detail: "No ping within its interval and grace period.",
        });
    }
    for (const server of await ctx.db.query("servers").collect()) {
      const seen = server.lastSeenAt ?? server.registeredAt ?? at;
      const elapsed = at - seen;
      const state =
        elapsed >= OFFLINE
          ? "offline"
          : elapsed >= STALE || !server.lastSeenAt
            ? "stale"
            : "online";
      if (state !== server.state)
        await ctx.db.patch(server._id, {
          state,
          downSince: state === "offline" ? seen : undefined,
        });
      if (state === "offline")
        await openIncident(ctx, {
          key: `offline:${server.id}`,
          serverId: server.id,
          policyId: server.policyId,
          kind: "offline",
          title: `${server.name} is offline`,
          detail: "Server metrics stopped arriving.",
        });
    }
  },
});

function average(points: Doc<"serverSamples">[]) {
  const keys = Object.keys(points[0].metrics) as (keyof Doc<"serverSamples">["metrics"])[];
  return Object.fromEntries(
    keys.map((key) => [
      key,
      points.reduce((sum, point) => sum + point.metrics[key], 0) / points.length,
    ]),
  ) as Doc<"serverSamples">["metrics"];
}
export const rollup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const end = Math.floor(Date.now() / HOUR) * HOUR;
    const start = end - HOUR;
    for (const server of await ctx.db.query("servers").collect()) {
      const points = await ctx.db
        .query("serverSamples")
        .withIndex("by_server_at", (q) =>
          q.eq("serverId", server.id).gte("at", start).lt("at", end),
        )
        .collect();
      if (!points.length) continue;
      const existing = await ctx.db
        .query("serverRollups")
        .withIndex("by_server_at", (q) => q.eq("serverId", server.id).eq("at", start))
        .unique();
      const metrics = average(points);
      if (existing) await ctx.db.patch(existing._id, { metrics });
      else await ctx.db.insert("serverRollups", { serverId: server.id, at: start, metrics });
    }
  },
});

export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const tables = [
      ["serverSamples", 2],
      ["serverRollups", 8],
      ["pings", 30],
    ] as const;
    let more = false;
    for (const [table, days] of tables) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_at", (q) => q.lt("at", Date.now() - days * DAY))
        .take(500);
      for (const row of rows) await ctx.db.delete(row._id);
      if (rows.length === 500) more = true;
    }
    if (more) await ctx.scheduler.runAfter(0, internal.monitoring.prune, {});
  },
});
