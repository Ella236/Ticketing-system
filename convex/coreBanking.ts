import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { audit, byId, clean, fail, isoNow, requireUser, type DataContext } from "./access";
import { notify } from "./notifications";
import { insertTicket } from "./tickets";
import { DEFAULT_SETTINGS } from "../shared/ticketDefaults";
import { normalizeAppUrl } from "../shared/cuAccess";
import {
  MAX_CALLBACK_ATTEMPTS,
  SYSTEM_REPORTER_ID,
  callbackUrl,
  deriveSecret,
  describeIssue,
  externalIdFor,
  masterSecretReady,
  moduleFromScreen,
  normalizeApiUrl,
  normalizeCode,
  priorityFor,
  retryDelayMs,
  retryableStatus,
  signedHeaders,
  statusCallback,
  ticketLink,
} from "../shared/coreBanking";

const AREA = "creditUnions";
const SYSTEM_ACTOR = "core-banking";

const findByCode = (ctx: DataContext, code: string) =>
  ctx.db
    .query("creditUnions")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx, "Admin");
    const rows = await ctx.db.query("creditUnions").collect();
    return {
      configured: masterSecretReady(process.env.CORE_BANKING_MASTER_SECRET),
      linksReady: (process.env.SITE_URL ?? "").trim().startsWith("https://"),
      creditUnions: await Promise.all(
        rows
          .sort((a, b) => a.code.localeCompare(b.code))
          .map(
            async ({
              code,
              name,
              tenant,
              apiUrl,
              appUrl,
              active,
              keyVersion,
              createdAt,
              lastSeenAt,
            }) => ({
              code,
              name,
              tenant,
              apiUrl,
              appUrl,
              active,
              keyVersion,
              createdAt,
              lastSeenAt,
              tickets: (
                await ctx.db
                  .query("tickets")
                  .withIndex("by_credit_union", (q) => q.eq("creditUnion", code))
                  .collect()
              ).length,
            }),
          ),
      ),
    };
  },
});

// Adds a credit union, or changes one that exists. The code is fixed once
// added: the secret and every ticket reference are built from it.
export const save = mutation({
  args: {
    code: v.string(),
    name: v.string(),
    tenant: v.optional(v.string()),
    apiUrl: v.optional(v.string()),
    appUrl: v.optional(v.string()),
    active: v.boolean(),
    create: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, "Admin");
    const code = normalizeCode(args.code);
    if (!code)
      return fail(
        "Enter the CU code using letters, numbers, dots, dashes or underscores (up to 32 characters).",
      );
    const name = clean(args.name, 120);
    const tenant = args.tenant?.trim() || undefined;
    if (tenant && !/^[A-Za-z0-9._-]{1,100}$/.test(tenant))
      return fail("The tenant name can hold letters, numbers, dots, dashes and underscores only.");
    const address = normalizeApiUrl(args.apiUrl ?? "");
    if (!address.ok) return fail(address.error);
    const application = normalizeAppUrl(args.appUrl ?? "");
    if (!application.ok) return fail(application.error);
    const fields = {
      name,
      tenant,
      apiUrl: address.value,
      appUrl: application.value,
      active: args.active,
    };
    const row = await findByCode(ctx, code);
    if (args.create) {
      if (row) return fail(`A credit union with the code ${code} already exists.`);
      await ctx.db.insert("creditUnions", {
        code,
        ...fields,
        keyVersion: 1,
        createdAt: Date.now(),
      });
      await audit(ctx, user.id, "add", AREA, code);
      return code;
    }
    if (!row) return fail("Credit union unavailable.");
    await ctx.db.patch(row._id, fields);
    await audit(
      ctx,
      user.id,
      row.active === args.active ? "update" : args.active ? "activate" : "deactivate",
      AREA,
      code,
    );
    return code;
  },
});

// Replaces the secret. The old one stops working at once.
export const rotate = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, "Admin");
    const row = await findByCode(ctx, normalizeCode(args.code) ?? "");
    if (!row) return fail("Credit union unavailable.");
    await ctx.db.patch(row._id, { keyVersion: row.keyVersion + 1 });
    await audit(ctx, user.id, `rotate secret to version ${row.keyVersion + 1}`, AREA, row.code);
  },
});

export const authorizeReveal = internalMutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, "Admin");
    const row = await findByCode(ctx, normalizeCode(args.code) ?? "");
    if (!row) return fail("Credit union unavailable.");
    await audit(ctx, user.id, `show secret (version ${row.keyVersion})`, AREA, row.code);
    return { code: row.code, keyVersion: row.keyVersion };
  },
});

// The only way a secret leaves the server. Each call is written to the audit log.
export const reveal = action({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<{ secret: string; keyVersion: number }> => {
    const master = process.env.CORE_BANKING_MASTER_SECRET;
    if (!masterSecretReady(master))
      return fail("Set CORE_BANKING_MASTER_SECRET on the server before showing a secret.");
    const allowed: { code: string; keyVersion: number } = await ctx.runMutation(
      internal.coreBanking.authorizeReveal,
      args,
    );
    return {
      secret: await deriveSecret(master, allowed.code, allowed.keyVersion),
      keyVersion: allowed.keyVersion,
    };
  },
});

export const lookup = internalQuery({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const row = await findByCode(ctx, code);
    return row ? { code: row.code, active: row.active, keyVersion: row.keyVersion } : null;
  },
});

async function systemReporter(ctx: MutationCtx) {
  const found = await byId(ctx, "profiles", SYSTEM_REPORTER_ID);
  if (found) return found;
  // Deactivated, with no sign-in account behind it: it cannot sign in and is sent nothing.
  const profile = {
    id: SYSTEM_REPORTER_ID,
    name: "Core banking",
    email: "",
    role: "Reporter" as const,
    team: "Operations" as const,
    color: "#e5edff",
    status: "Deactivated" as const,
    lastActive: "System account",
  };
  await ctx.db.insert("profiles", profile);
  return profile;
}

const text = v.optional(v.string());
export const intake = internalMutation({
  args: {
    code: v.string(),
    idempotencyKey: v.string(),
    tenant: v.string(),
    project: text,
    creditUnionCode: text,
    requestedBy: text,
    callbackPath: text,
    issue: v.object({
      id: v.number(),
      title: v.string(),
      handled: v.optional(v.boolean()),
      occurrences: v.optional(v.number()),
      source: text,
      kind: text,
      message: text,
      culprit: text,
      stack: text,
      status: text,
      firstSeenAt: text,
      lastSeenAt: text,
      firstRelease: text,
      lastRelease: text,
      screen: text,
    }),
  },
  handler: async (ctx, { code, idempotencyKey, ...payload }) => {
    const creditUnion = await findByCode(ctx, code);
    // Checked again here: the credit union may have been switched off since the signature check.
    if (!creditUnion || !creditUnion.active) return null;
    await ctx.db.patch(creditUnion._id, { lastSeenAt: Date.now() });
    const { issue } = payload;
    const externalId = externalIdFor(creditUnion.code, issue.id);
    const existing = await ctx.db
      .query("tickets")
      .withIndex("by_external", (q) => q.eq("externalId", externalId))
      .first();
    if (existing) {
      if (existing.external)
        await ctx.db.patch(existing._id, {
          external: {
            ...existing.external,
            occurrences: issue.occurrences ?? existing.external.occurrences,
          },
          updatedAt: isoNow(),
        });
      return { reference: existing.id, status: existing.status, created: false };
    }
    const reporter = await systemReporter(ctx);
    const defaults = (await byId(ctx, "settings", "workspace")) ?? DEFAULT_SETTINGS;
    const created = await insertTicket(ctx, {
      reporter,
      title: issue.title,
      description: describeIssue(payload, creditUnion),
      category: "Bug",
      module: moduleFromScreen(issue.screen),
      priority: priorityFor(issue),
      tags: new Set(["core-banking", creditUnion.code.toLowerCase()]),
      defaults,
      watchers: [],
      context: { browser: "", os: "", screen: issue.screen ?? "", timezone: "", locale: "" },
      source: "Core banking",
      origin: `${creditUnion.name} (${creditUnion.code})`,
      autoFilled: ["Module", "Priority", "Response target", "Due date", "Checklist"],
      event: "sent this ticket from core banking",
      extra: {
        creditUnion: creditUnion.code,
        externalId,
        external: {
          tenant: payload.tenant,
          issueId: issue.id,
          callbackPath: payload.callbackPath,
          idempotencyKey,
          occurrences: issue.occurrences,
        },
      },
    });
    // With nobody to assign, every admin is told, so the ticket is not silent.
    const recipients = created.assigneeId
      ? [created.assigneeId]
      : created.people.filter((person) => person.role === "Admin").map((person) => person.id);
    await notify(
      ctx,
      recipients,
      "assignment",
      created.assigneeId
        ? `New ticket ${created.id}`
        : `New ticket ${created.id} needs an assignee`,
      `${creditUnion.name}: ${issue.title}`,
      created.id,
    );
    return { reference: created.id, status: created.status, created: true };
  },
});

export const callbackTarget = internalQuery({
  args: { ticketId: v.string() },
  handler: async (ctx, { ticketId }) => {
    const ticket = await byId(ctx, "tickets", ticketId);
    if (!ticket?.external || !ticket.creditUnion) return null;
    const creditUnion = await findByCode(ctx, ticket.creditUnion);
    return {
      status: ticket.status,
      external: ticket.external,
      code: ticket.creditUnion,
      creditUnion: creditUnion && {
        active: creditUnion.active,
        apiUrl: creditUnion.apiUrl,
        keyVersion: creditUnion.keyVersion,
      },
    };
  },
});

export const note = internalMutation({
  args: { ticketId: v.string(), text: v.string() },
  handler: async (ctx, args) => {
    await audit(ctx, SYSTEM_ACTOR, args.text, "tickets", args.ticketId);
  },
});

// Tells the credit union's own API that a ticket it sent has moved.
export const sendStatus = internalAction({
  args: { ticketId: v.string(), status: v.string(), attempt: v.number() },
  handler: async (ctx, { ticketId, status, attempt }): Promise<void> => {
    const target = await ctx.runQuery(internal.coreBanking.callbackTarget, { ticketId });
    // A later change has its own send; an older status is never sent after it.
    if (!target || target.status !== status) return;
    const skip = (reason: string) =>
      ctx.runMutation(internal.coreBanking.note, {
        ticketId,
        text: `status callback (${status}) ${reason}`,
      });
    const master = process.env.CORE_BANKING_MASTER_SECRET;
    const { creditUnion, external } = target;
    if (!creditUnion) return void (await skip("skipped: the credit union was removed"));
    if (!creditUnion.active) return void (await skip("skipped: the credit union is not active"));
    if (!creditUnion.apiUrl) return void (await skip("skipped: no API address is recorded"));
    if (!external.callbackPath) return void (await skip("skipped: no callback path was sent"));
    if (!masterSecretReady(master))
      return void (await skip("skipped: the server secret is not set"));
    const url = callbackUrl(creditUnion.apiUrl, external.callbackPath);
    if (!url) return void (await skip("skipped: the callback address is not valid"));
    const body = JSON.stringify(
      statusCallback({
        tenant: external.tenant,
        issueId: external.issueId,
        reference: ticketId,
        url: ticketLink(process.env.SITE_URL, ticketId),
        status,
      }),
    );
    const secret = await deriveSecret(master, target.code, creditUnion.keyVersion);
    let answer: number | null = null;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await signedHeaders(secret, target.code, body, Date.now())),
        },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      answer = response.status;
    } catch {
      // No answer at all is retried below.
    }
    if (answer !== null && answer >= 200 && answer < 300) return;
    if (answer !== null && !retryableStatus(answer))
      return void (await skip(`refused by the credit union (HTTP ${answer})`));
    const delay = retryDelayMs(attempt);
    if (delay === null)
      return void (await skip(
        `not delivered after ${MAX_CALLBACK_ATTEMPTS} attempts (${answer === null ? "no answer" : `HTTP ${answer}`})`,
      ));
    await ctx.scheduler.runAfter(delay, internal.coreBanking.sendStatus, {
      ticketId,
      status,
      attempt: attempt + 1,
    });
  },
});
