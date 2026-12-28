// Working in a credit union's core banking from here.
//
// Every call to a credit union is made by this server: it signs the request
// that opens a session with the credit union's own secret, keeps the access
// token, and passes on what the support person asked for. The browser holds no
// secret and no token of a credit union.
//
// Two kinds of session. One only looks, and opens by itself for anyone allowed
// to look. One may change things: it needs a ticket, a reason and the support
// person's password again, lasts an hour, and every change it sends is written
// on the ticket and in the audit log here, as well as at the credit union.
import { getAuthUserId, retrieveAccount } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  query,
  type ActionCtx,
} from "./_generated/server";
import { audit, byId, fail, isoNow, requireUser, type DataContext, type Profile } from "./access";
import { DEFAULT_PERMISSIONS } from "../shared/permissions";
import {
  deriveSecret,
  masterSecretReady,
  normalizeCode,
  signedHeaders,
} from "../shared/coreBanking";
import {
  CALL_TIMEOUT_MS,
  ENTRY_CODES_PATH,
  MAX_ANSWER_BYTES,
  MAX_REQUEST_BYTES,
  SESSIONS_END_PATH,
  SESSIONS_PATH,
  accessOf,
  apiUrlFor,
  appEntryUrl,
  changeLine,
  endBody,
  entryBody,
  nonce,
  onlyLooks,
  openBody,
  parseOpened,
  problemText,
  queryText,
  reasonProblem,
  safeApiPath,
  sessionLive,
  tokenFresh,
  type Access,
  type Agent,
  type Opened,
} from "../shared/cuAccess";

const AREA = "coreBanking";
const NOT_ALLOWED = "Your workspace permission does not let you work in core banking.";
const NO_CHANGES = "Your workspace permission lets you look, not make changes.";

async function accessFor(ctx: DataContext, user: Profile): Promise<Access> {
  const role = user.role === "Agent" ? "User" : user.role;
  const settings = await byId(ctx, "permissions", "workspace");
  const level = settings?.grants[AREA]?.[role] ?? DEFAULT_PERMISSIONS.coreBanking[role];
  return accessOf({ role: user.role, owner: user.owner, status: user.status, level });
}

const findByCode = (ctx: DataContext, code: string) =>
  ctx.db
    .query("creditUnions")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();

const mine = (ctx: DataContext, userId: string, code: string) =>
  ctx.db
    .query("cuSessions")
    .withIndex("by_user_code", (q) => q.eq("userId", userId).eq("code", code))
    .collect();

// What a browser may know of a session: never its token.
const shown = (row: Doc<"cuSessions">) => ({
  kind: row.kind,
  lookOnly: row.lookOnly,
  ticket: row.ticket,
  reason: row.reason,
  workingAs: row.workingAs,
  openedAt: row.openedAt,
  expiresAt: row.expiresAt,
});

// -- what the pages read ---------------------------------------------------------

export const overview = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx, "Agent");
    const access = await accessFor(ctx, user);
    if (access === "none") return { access, configured: false, creditUnions: [] };
    const now = Date.now();
    const rows = await ctx.db.query("creditUnions").collect();
    return {
      access,
      configured: masterSecretReady(process.env.CORE_BANKING_MASTER_SECRET),
      creditUnions: await Promise.all(
        rows
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(async (row) => {
            const live = (await mine(ctx, user.id, row.code)).filter(
              (session) => session.kind === "API" && sessionLive(session, now),
            );
            const changing = live.find((session) => !session.lookOnly);
            return {
              code: row.code,
              name: row.name,
              active: row.active,
              // Without both there is nowhere to send a request, or nobody to name in it.
              ready: row.active && !!row.apiUrl && !!row.tenant,
              appReady: row.active && !!row.apiUrl && !!row.tenant && !!row.appUrl,
              lastSeenAt: row.lastSeenAt,
              changing: changing ? shown(changing) : null,
            };
          }),
      ),
    };
  },
});

export const session = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, "Agent");
    const access = await accessFor(ctx, user);
    const code = normalizeCode(args.code) ?? "";
    const row = access === "none" ? null : await findByCode(ctx, code);
    if (!row) return null;
    const now = Date.now();
    const live = (await mine(ctx, user.id, code)).filter(
      (item) => item.kind === "API" && sessionLive(item, now),
    );
    const changing = live.find((item) => !item.lookOnly);
    const tickets = await ctx.db
      .query("tickets")
      .withIndex("by_credit_union", (q) => q.eq("creditUnion", code))
      .collect();
    return {
      access,
      code,
      name: row.name,
      active: row.active,
      ready: row.active && !!row.apiUrl && !!row.tenant,
      appReady: row.active && !!row.apiUrl && !!row.tenant && !!row.appUrl,
      changing: changing ? shown(changing) : null,
      // The credit union's user these sessions work as, so its own row is left alone.
      workingAs: live.find((item) => item.workingAs)?.workingAs,
      // The tickets this credit union has open, to pick the one the work is for.
      tickets: tickets
        .filter((ticket) => ticket.status !== "Closed")
        .sort((a, b) => b._creationTime - a._creationTime)
        .slice(0, 50)
        .map((ticket) => ({ id: ticket.id, title: ticket.title, status: ticket.status })),
    };
  },
});

// Who worked at a credit union from here, and what they changed. For administrators.
export const log = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, "Admin");
    const code = normalizeCode(args.code) ?? "";
    const names = new Map<string, string>();
    const nameOf = async (id: string) => {
      if (!names.has(id)) names.set(id, (await byId(ctx, "profiles", id))?.name ?? "Someone");
      return names.get(id)!;
    };
    const sessions = await ctx.db
      .query("cuSessions")
      .withIndex("by_code", (q) => q.eq("code", code))
      .order("desc")
      .take(100);
    const changes = await ctx.db
      .query("cuChanges")
      .withIndex("by_code", (q) => q.eq("code", code))
      .order("desc")
      .take(200);
    const now = Date.now();
    return {
      sessions: await Promise.all(
        sessions.map(async (row) => ({
          ...shown(row),
          id: row._id,
          who: await nameOf(row.userId),
          endedAt: row.endedAt,
          live: sessionLive(row, now),
        })),
      ),
      changes: await Promise.all(
        changes.map(async (row) => ({
          id: row._id,
          who: await nameOf(row.userId),
          ticket: row.ticket,
          method: row.method,
          path: row.path,
          title: row.title,
          status: row.status,
          at: row.at,
        })),
      ),
    };
  },
});

// -- what the actions read and write -----------------------------------------------

type Gate = {
  agent: Agent;
  access: Access;
  code: string;
  tenant: string;
  apiUrl: string;
  appUrl?: string;
  keyVersion: number;
};

export const gate = internalQuery({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<Gate> => {
    const user = await requireUser(ctx, "Agent");
    const access = await accessFor(ctx, user);
    if (access === "none") return fail(NOT_ALLOWED);
    const row = await findByCode(ctx, normalizeCode(args.code) ?? "");
    if (!row) return fail("Credit union unavailable.");
    if (!row.active) return fail(`${row.name} is switched off in Settings › Integrations.`);
    if (!row.apiUrl || !row.tenant)
      return fail(
        `Set the API address and the tenant name of ${row.name} in Settings › Integrations first.`,
      );
    return {
      agent: { id: user.id, name: user.name, email: user.email || undefined },
      access,
      code: row.code,
      tenant: row.tenant,
      apiUrl: row.apiUrl,
      appUrl: row.appUrl,
      keyVersion: row.keyVersion,
    };
  },
});

export const held = internalQuery({
  args: { userId: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    return (await mine(ctx, args.userId, args.code))
      .filter((row) => row.kind === "API" && sessionLive(row, now))
      .map((row) => ({
        id: row._id,
        sessionId: row.sessionId,
        lookOnly: row.lookOnly,
        ticket: row.ticket,
        expiresAt: row.expiresAt,
        token: row.token,
        tokenExpiresAt: row.tokenExpiresAt,
      }));
  },
});

export const ticketFor = internalQuery({
  args: { ticket: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx, "Agent");
    const ticket = await byId(ctx, "tickets", args.ticket.trim());
    if (!ticket) return fail("That ticket does not exist.");
    if (ticket.status === "Closed") return fail("That ticket is closed. Reopen it or pick another.");
    if (ticket.creditUnion && ticket.creditUnion !== args.code)
      return fail("That ticket belongs to another credit union.");
    return ticket.id;
  },
});

export const keep = internalMutation({
  args: {
    id: v.optional(v.id("cuSessions")),
    userId: v.string(),
    code: v.string(),
    kind: v.union(v.literal("API"), v.literal("APP")),
    sessionId: v.string(),
    lookOnly: v.boolean(),
    ticket: v.optional(v.string()),
    reason: v.optional(v.string()),
    workingAs: v.optional(v.string()),
    expiresAt: v.number(),
    token: v.optional(v.string()),
    tokenExpiresAt: v.optional(v.number()),
  },
  handler: async (ctx, { id, ...fields }) => {
    if (id) {
      await ctx.db.patch(id, { token: fields.token, tokenExpiresAt: fields.tokenExpiresAt });
      return;
    }
    await ctx.db.insert("cuSessions", { ...fields, openedAt: Date.now() });
    const what = fields.lookOnly ? "to look" : `to change, ticket ${fields.ticket}`;
    const where = fields.kind === "APP" ? "open the application" : "open a session";
    await audit(ctx, fields.userId, `${where} ${what}`, AREA, fields.code);
  },
});

export const close = internalMutation({
  args: { ids: v.array(v.id("cuSessions")), userId: v.string(), code: v.string(), said: v.boolean() },
  handler: async (ctx, args) => {
    for (const id of args.ids) await ctx.db.patch(id, { endedAt: Date.now(), token: undefined });
    if (args.said && args.ids.length) await audit(ctx, args.userId, "end a session", AREA, args.code);
  },
});

export const noteChange = internalMutation({
  args: {
    code: v.string(),
    userId: v.string(),
    sessionId: v.string(),
    ticket: v.string(),
    method: v.string(),
    path: v.string(),
    title: v.optional(v.string()),
    status: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("cuChanges", { ...args, at: Date.now() });
    const line = changeLine(args.method, args.path, args.status, args.title);
    await audit(ctx, args.userId, `${line} (ticket ${args.ticket})`, AREA, args.code);
    if (await byId(ctx, "tickets", args.ticket))
      await ctx.db.insert("ticketEvents", {
        id: crypto.randomUUID(),
        ticketId: args.ticket,
        authorId: args.userId,
        kind: "comment",
        text: `Core banking (${args.code}): ${line}`,
        at: isoNow(),
        internal: true,
      });
  },
});

// -- talking to the credit union ---------------------------------------------------

type Answer = { ok: boolean; status: number; body: unknown };

async function secretOf(who: Gate) {
  const master = process.env.CORE_BANKING_MASTER_SECRET;
  if (!masterSecretReady(master))
    return fail("Set CORE_BANKING_MASTER_SECRET on the server before working in core banking.");
  return deriveSecret(master, who.code, who.keyVersion);
}

async function readAnswer(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length > MAX_ANSWER_BYTES)
    return fail("The answer is too large to show here. Narrow what you asked for.");
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function send(url: string, init: RequestInit): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch {
    return fail("The credit union's server did not answer. Check that it is running and try again.");
  }
  return { ok: response.ok, status: response.status, body: await readAnswer(response) };
}

// One signed request. Each carries a new number, so none can be sent twice.
async function signed(who: Gate, path: string, body: object): Promise<Answer> {
  const url = apiUrlFor(who.apiUrl, path);
  if (!url) return fail("The API address of this credit union is not valid.");
  const text = JSON.stringify(body);
  return send(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await signedHeaders(await secretOf(who), who.code, text, Date.now())),
    },
    body: text,
  });
}

async function open(
  who: Gate,
  input: { ticket?: string; reason?: string; sessionId?: string },
): Promise<Opened> {
  const answer = await signed(
    who,
    SESSIONS_PATH,
    openBody({ tenant: who.tenant, nonce: nonce(), agent: who.agent, ...input }),
  );
  if (!answer.ok) return fail(problemText(answer.status, answer.body));
  const opened = parseOpened(answer.body, Date.now());
  return opened ?? fail("The credit union's answer was not understood. Its server may be out of date.");
}

type Held = {
  id: Doc<"cuSessions">["_id"];
  sessionId: string;
  lookOnly: boolean;
  ticket?: string;
  expiresAt: number;
  token?: string;
  tokenExpiresAt?: number;
};

// A token for a call: the kept one while it is good, else the next one of the
// same session, else (to look) a new session.
async function tokenFor(
  ctx: ActionCtx,
  who: Gate,
  want: "look" | "change",
  fresh = false,
): Promise<{ token: string; sessionId: string; ticket?: string }> {
  const rows: Held[] = await ctx.runQuery(internal.cuAccess.held, {
    userId: who.agent.id,
    code: who.code,
  });
  const row = rows.find((item) => item.lookOnly === (want === "look"));
  if (!row && want === "change")
    return fail("Open a session with a ticket and a reason before making a change.");
  if (row && !fresh && tokenFresh(row, Date.now()))
    return { token: row.token!, sessionId: row.sessionId, ticket: row.ticket };
  const base = { userId: who.agent.id, code: who.code, kind: "API" as const };
  if (row) {
    try {
      const next = await open(who, { sessionId: row.sessionId });
      await ctx.runMutation(internal.cuAccess.keep, {
        ...base,
        id: row.id,
        sessionId: next.sessionId,
        lookOnly: next.lookOnly,
        expiresAt: next.expiresAt,
        token: next.token,
        tokenExpiresAt: next.tokenExpiresAt,
      });
      return { token: next.token, sessionId: next.sessionId, ticket: row.ticket };
    } catch (error) {
      // It ended at the credit union: closed there, run out, or support switched off.
      await ctx.runMutation(internal.cuAccess.close, {
        ids: [row.id],
        userId: who.agent.id,
        code: who.code,
        said: false,
      });
      if (want === "change") throw error;
    }
  }
  const opened = await open(who, {});
  await ctx.runMutation(internal.cuAccess.keep, {
    ...base,
    sessionId: opened.sessionId,
    lookOnly: opened.lookOnly,
    workingAs: opened.workingAs,
    expiresAt: opened.expiresAt,
    token: opened.token,
    tokenExpiresAt: opened.tokenExpiresAt,
  });
  return { token: opened.token, sessionId: opened.sessionId };
}

async function call(
  ctx: ActionCtx,
  who: Gate,
  want: "look" | "change",
  request: { method: string; url: string; body?: string; idempotencyKey?: string },
): Promise<Answer & { sessionId: string; ticket?: string }> {
  let last: (Answer & { sessionId: string; ticket?: string }) | null = null;
  for (const fresh of [false, true]) {
    const held = await tokenFor(ctx, who, want, fresh);
    const answer = await send(request.url, {
      method: request.method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${held.token}`,
        ...(request.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(request.idempotencyKey ? { "Idempotency-Key": request.idempotencyKey } : {}),
      },
      body: request.body,
    });
    last = { ...answer, sessionId: held.sessionId, ticket: held.ticket };
    // Refused as signed out: the token was ended over there. Ask once for the next.
    if (answer.status !== 401) break;
  }
  return last!;
}

// -- what the pages ask for ---------------------------------------------------------

// Makes sure the session that only looks is open, before a page sends its
// reads: several reads at once would otherwise each open one.
export const enter = action({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<{ access: Access }> => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    await tokenFor(ctx, who, "look");
    return { access: who.access };
  },
});

// Reads anything of the credit union's API. Opens a session that only looks
// when there is none.
export const read = action({
  args: { code: v.string(), path: v.string(), query: v.optional(v.any()), body: v.optional(v.any()) },
  handler: async (ctx, args): Promise<Answer> => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    const path = safeApiPath(args.path);
    const query = queryText(args.query);
    // A report is asked for with POST and a body, and still only reads.
    const method = args.body === undefined ? "GET" : "POST";
    if (!path || query === null || !onlyLooks(method, path))
      return fail("This is not something that can be read from a credit union.");
    const url = apiUrlFor(who.apiUrl, path, query);
    if (!url) return fail("The API address of this credit union is not valid.");
    const body = args.body === undefined ? undefined : JSON.stringify(args.body);
    if (body && body.length > MAX_REQUEST_BYTES) return fail("That is too much to send at once.");
    const { ok, status, body: answer } = await call(ctx, who, "look", { method, url, body });
    return { ok, status, body: ok ? answer : { detail: problemText(status, answer) } };
  },
});

// Opens the session that may change things. The password is asked for again,
// and checked here, before anything is sent to the credit union.
export const openChange = action({
  args: { code: v.string(), ticket: v.string(), reason: v.string(), password: v.string() },
  handler: async (ctx, args) => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    if (who.access !== "change") return fail(NO_CHANGES);
    const problem = reasonProblem(args.ticket, args.reason);
    if (problem) return fail(problem);
    await confirmPassword(ctx, who, args.password);
    const ticket: string = await ctx.runQuery(internal.cuAccess.ticketFor, {
      ticket: args.ticket,
      code: who.code,
    });
    const rows: Held[] = await ctx.runQuery(internal.cuAccess.held, {
      userId: who.agent.id,
      code: who.code,
    });
    const before = rows.filter((row) => !row.lookOnly);
    for (const row of before)
      await signed(who, SESSIONS_END_PATH, endBody({ tenant: who.tenant, nonce: nonce(), sessionId: row.sessionId }));
    if (before.length)
      await ctx.runMutation(internal.cuAccess.close, {
        ids: before.map((row) => row.id),
        userId: who.agent.id,
        code: who.code,
        said: false,
      });
    const opened = await open(who, { ticket, reason: args.reason });
    if (opened.lookOnly) return fail("The credit union opened a session that only looks.");
    await ctx.runMutation(internal.cuAccess.keep, {
      userId: who.agent.id,
      code: who.code,
      kind: "API",
      sessionId: opened.sessionId,
      lookOnly: false,
      ticket,
      reason: args.reason.replace(/\s+/g, " ").trim().slice(0, 300),
      workingAs: opened.workingAs,
      expiresAt: opened.expiresAt,
      token: opened.token,
      tokenExpiresAt: opened.tokenExpiresAt,
    });
    return { expiresAt: opened.expiresAt, ticket };
  },
});

async function confirmPassword(ctx: ActionCtx, who: Gate, password: string) {
  const userId = await getAuthUserId(ctx);
  if (!userId || !who.agent.email || !password) return fail("Enter your password to continue.");
  let found: Awaited<ReturnType<typeof retrieveAccount>> | null = null;
  let tooMany = false;
  try {
    found = await retrieveAccount(ctx, {
      provider: "password",
      account: { id: who.agent.email, secret: password },
    });
  } catch (error) {
    tooMany = error instanceof Error && error.message.includes("TooManyFailedAttempts");
  }
  if (tooMany) return fail("Too many wrong passwords. Wait a while, then try again.");
  if (!found || found.user._id !== userId)
    return fail("That password is not right. Nothing was opened.");
}

// Sends one change through the session that may change things, and writes it
// down here whatever the answer was.
export const change = action({
  args: {
    code: v.string(),
    method: v.union(v.literal("POST"), v.literal("PUT"), v.literal("PATCH"), v.literal("DELETE")),
    path: v.string(),
    body: v.optional(v.any()),
    title: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<Answer> => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    if (who.access !== "change") return fail(NO_CHANGES);
    const path = safeApiPath(args.path);
    if (!path || path.startsWith("/v1/support/"))
      return fail("This is not something that can be changed at a credit union from here.");
    const url = apiUrlFor(who.apiUrl, path);
    if (!url) return fail("The API address of this credit union is not valid.");
    const body = args.body === undefined ? undefined : JSON.stringify(args.body);
    if (body && body.length > MAX_REQUEST_BYTES) return fail("That is too much to send at once.");
    const key = args.idempotencyKey?.trim();
    if (key && !/^[A-Za-z0-9._:-]{8,100}$/.test(key)) return fail("The request key is not valid.");
    const answer = await call(ctx, who, "change", {
      method: args.method,
      url,
      body,
      idempotencyKey: key,
    });
    await ctx.runMutation(internal.cuAccess.noteChange, {
      code: who.code,
      userId: who.agent.id,
      sessionId: answer.sessionId,
      ticket: answer.ticket ?? "",
      method: args.method,
      path,
      title: args.title?.replace(/\s+/g, " ").trim().slice(0, 160) || undefined,
      status: answer.status,
    });
    return {
      ok: answer.ok,
      status: answer.status,
      body: answer.ok ? answer.body : { detail: problemText(answer.status, answer.body) },
    };
  },
});

// Ends the session that may change things; with `all`, the one that looks too.
export const end = action({
  args: { code: v.string(), all: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    const rows: Held[] = await ctx.runQuery(internal.cuAccess.held, {
      userId: who.agent.id,
      code: who.code,
    });
    const closing = rows.filter((row) => args.all || !row.lookOnly);
    for (const row of closing) {
      try {
        await signed(who, SESSIONS_END_PATH, endBody({ tenant: who.tenant, nonce: nonce(), sessionId: row.sessionId }));
      } catch {
        // Unreachable: it still ends here, and runs out over there by itself.
      }
    }
    await ctx.runMutation(internal.cuAccess.close, {
      ids: closing.map((row) => row.id),
      userId: who.agent.id,
      code: who.code,
      said: true,
    });
    return closing.length;
  },
});

// A link that opens the credit union's own application already signed in as
// support. With a ticket and a reason it may change things there, and then the
// password is asked for again; without, it only looks.
export const openApp = action({
  args: {
    code: v.string(),
    ticket: v.optional(v.string()),
    reason: v.optional(v.string()),
    password: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ url: string; lookOnly: boolean }> => {
    const who: Gate = await ctx.runQuery(internal.cuAccess.gate, { code: args.code });
    if (!who.appUrl)
      return fail("Set the application address of this credit union in Settings › Integrations first.");
    let ticket: string | undefined;
    if (args.ticket?.trim()) {
      if (who.access !== "change") return fail(NO_CHANGES);
      const problem = reasonProblem(args.ticket, args.reason);
      if (problem) return fail(problem);
      await confirmPassword(ctx, who, args.password ?? "");
      ticket = await ctx.runQuery(internal.cuAccess.ticketFor, { ticket: args.ticket, code: who.code });
    }
    const answer = await signed(
      who,
      ENTRY_CODES_PATH,
      entryBody({ tenant: who.tenant, nonce: nonce(), agent: who.agent, ticket, reason: args.reason }),
    );
    if (!answer.ok) return fail(problemText(answer.status, answer.body));
    const body = answer.body as { code?: unknown; session_id?: unknown; look_only?: unknown } | null;
    const url =
      typeof body?.code === "string" ? appEntryUrl(who.appUrl, body.code, who.tenant) : null;
    if (!url || typeof body?.session_id !== "string")
      return fail("The credit union's answer was not understood. Its server may be out of date.");
    const lookOnly = body.look_only !== false;
    await ctx.runMutation(internal.cuAccess.keep, {
      userId: who.agent.id,
      code: who.code,
      kind: "APP",
      sessionId: body.session_id,
      lookOnly,
      ticket,
      reason: ticket ? args.reason?.replace(/\s+/g, " ").trim().slice(0, 300) : undefined,
      // The application keeps its own time; here it is only a record of the visit.
      expiresAt: Date.now() + (lookOnly ? 8 : 1) * 3600000,
    });
    return { url, lookOnly };
  },
});
