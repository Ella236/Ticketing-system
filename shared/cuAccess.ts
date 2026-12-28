// Pure helpers for working in a credit union's core banking from here: what is
// sent to open a session, which addresses a session may call, and how an answer
// is read. Nothing here touches the database, so the file runs unchanged under
// `node --test` and inside Convex.

export const SESSIONS_PATH = "/v1/support/sessions";
export const SESSIONS_END_PATH = "/v1/support/sessions/end";
export const ENTRY_CODES_PATH = "/v1/support/entry-codes";
export const APP_ENTRY_PATH = "/support-entry";

export const MIN_REASON = 10;
export const MAX_REASON = 300;
export const MAX_TICKET = 60;
// An access token is asked for again this long before it runs out.
export const TOKEN_MARGIN_MS = 30000;
export const CALL_TIMEOUT_MS = 20000;
export const MAX_ANSWER_BYTES = 1500000;
export const MAX_REQUEST_BYTES = 200000;

export type Access = "none" | "look" | "change";
export type Agent = { id: string; name: string; email?: string };

// The same three levels every workspace permission has. For core banking:
// View opens nothing, Edit looks, Modify changes.
export function accessOf(input: {
  role: "Admin" | "Agent" | "Reporter";
  owner?: boolean;
  status: string;
  level: "View" | "Edit" | "Modify";
}): Access {
  if (input.status !== "Active" || input.role === "Reporter") return "none";
  if (input.owner) return "change";
  return input.level === "Modify" ? "change" : input.level === "Edit" ? "look" : "none";
}

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
// A number used once. Each signed request carries a new one, and the credit
// union refuses a request whose number it has seen.
export function nonce(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(24))) {
  return Array.from(bytes, (byte) => BASE64URL[byte & 63]).join("");
}

const oneLine = (value: string | undefined, max: number) =>
  (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function reasonProblem(ticket: string | undefined, reason: string | undefined) {
  if (!oneLine(ticket, MAX_TICKET)) return "Choose the ticket this work is for.";
  if (oneLine(reason, MAX_REASON).length < MIN_REASON)
    return "Say what you are going to do and why, in a sentence. The credit union reads this beside every change.";
  return null;
}

const agentOf = (agent: Agent) => ({
  id: agent.id,
  name: oneLine(agent.name, 120) || "Support",
  ...(agent.email ? { email: agent.email.slice(0, 254) } : {}),
});

export function openBody(input: {
  tenant: string;
  nonce: string;
  agent: Agent;
  ticket?: string;
  reason?: string;
  sessionId?: string;
}) {
  const ticket = oneLine(input.ticket, MAX_TICKET);
  const reason = oneLine(input.reason, MAX_REASON);
  return {
    tenant: input.tenant,
    nonce: input.nonce,
    action: "session.open" as const,
    agent: agentOf(input.agent),
    ...(ticket ? { ticket } : {}),
    ...(ticket && reason ? { reason } : {}),
    ...(input.sessionId ? { session_id: input.sessionId } : {}),
  };
}

export const endBody = (input: { tenant: string; nonce: string; sessionId: string }) => ({
  tenant: input.tenant,
  nonce: input.nonce,
  action: "session.end" as const,
  session_id: input.sessionId,
});

export function entryBody(input: {
  tenant: string;
  nonce: string;
  agent: Agent;
  ticket?: string;
  reason?: string;
}) {
  const ticket = oneLine(input.ticket, MAX_TICKET);
  const reason = oneLine(input.reason, MAX_REASON);
  return {
    tenant: input.tenant,
    nonce: input.nonce,
    action: "entry.code" as const,
    agent: agentOf(input.agent),
    ...(ticket ? { ticket } : {}),
    ...(ticket && reason ? { reason } : {}),
  };
}

// What a session may call: the credit union's API, and nothing that signs in,
// opens or ends sessions, or acts as "me" (a session is not a person there).
const CLOSED = [
  /^\/v1\/auth\/(?!me$)/,
  /^\/v1\/support\/(sessions|entry-codes|entry)(\/|$)/,
  /^\/v1\/users\/me(\/|$)/,
];
export function safeApiPath(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 300) return null;
  if (!/^\/v1\/[A-Za-z0-9._~:@%\/-]+$/.test(path)) return null;
  if (path.includes("//") || path.split("/").some((part) => part === ".." || part === "."))
    return null;
  if (/%(?![0-9A-Fa-f]{2})/.test(path) || /%2f|%5c|%2e/i.test(path)) return null;
  return CLOSED.some((closed) => closed.test(path)) ? null : path;
}

export type QueryValue = string | number | boolean | null | undefined | (string | number)[];
// The part after "?", from plain values only. Empty values are left out.
export function queryText(query: unknown): string | null {
  if (query === undefined || query === null) return "";
  if (typeof query !== "object" || Array.isArray(query)) return null;
  const params = new URLSearchParams();
  const entries = Object.entries(query as Record<string, QueryValue>);
  if (entries.length > 40) return null;
  for (const [key, value] of entries) {
    if (!/^[A-Za-z0-9_.-]{1,60}$/.test(key)) return null;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null || item === "") continue;
      if (!["string", "number", "boolean"].includes(typeof item)) return null;
      const text = String(item);
      if (text.length > 600) return null;
      params.append(key, text);
    }
  }
  return params.toString();
}

// Joins the stored address, the path and the query, and refuses any result
// that leaves that address.
export function apiUrlFor(apiUrl: string | undefined, path: string, query = "") {
  if (!apiUrl || !apiUrl.startsWith("https://")) return null;
  try {
    const base = new URL(apiUrl);
    const target = new URL(`${apiUrl.replace(/\/+$/, "")}${path}${query ? `?${query}` : ""}`);
    return target.origin === base.origin && target.protocol === "https:" ? target.toString() : null;
  } catch {
    return null;
  }
}

export const CHANGE_METHODS = ["POST", "PUT", "PATCH", "DELETE"] as const;
export type ChangeMethod = (typeof CHANGE_METHODS)[number];

// The credit union's own rule for what only looks (GET, and the two kinds of
// read that are asked for with POST), kept the same here so a read is never
// asked of a session that may change things for no reason.
export const onlyLooks = (method: string, path: string) =>
  method.toUpperCase() === "GET" ||
  (method.toUpperCase() === "POST" && /^\/v1\/(reports\/|monitoring\/insights\/)/.test(path));

// The address of the credit union's application: https only, no sign-in
// details, query or trailing slash.
export function normalizeAppUrl(value: string) {
  const text = value.trim();
  if (!text) return { ok: true as const, value: undefined };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false as const, error: "Enter the full address of the application, such as https://app.example-cu.org." };
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || /\s/.test(text))
    return { ok: false as const, error: "The application address must be a plain https:// address." };
  if (url.search || url.hash || text.length > 300)
    return { ok: false as const, error: "Leave out anything after ? or # in the application address." };
  return { ok: true as const, value: `${url.origin}${url.pathname}`.replace(/\/+$/, "") };
}

// The link that opens the application already signed in. The code in it works
// once and for a minute and a half.
export function appEntryUrl(appUrl: string | undefined, code: string, tenant: string) {
  if (!appUrl || !appUrl.startsWith("https://") || !/^[A-Za-z0-9_-]{32,128}$/.test(code)) return null;
  try {
    const target = new URL(`${appUrl.replace(/\/+$/, "")}${APP_ENTRY_PATH}`);
    target.searchParams.set("code", code);
    target.searchParams.set("tenant", tenant);
    return target.toString();
  } catch {
    return null;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// What a refusal says, in the credit union's own words where it gave any.
export function problemText(status: number, body: unknown): string {
  if (isRecord(body)) {
    const fields = Array.isArray(body.errors)
      ? body.errors
          .filter(isRecord)
          .map((error) => `${String(error.field ?? "").trim()} ${String(error.message ?? "").trim()}`.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];
    const detail = typeof body.detail === "string" && body.detail.trim() ? body.detail.trim() : "";
    if (detail || fields.length)
      return [detail, ...fields].filter(Boolean).join(" · ").slice(0, 900);
  }
  if (status === 401) return "The session at the credit union is no longer accepted. Open it again.";
  if (status === 403) return "The credit union refused this.";
  if (status === 404) return "The credit union has nothing at this address.";
  if (status >= 500) return "The credit union's server could not answer. Try again in a moment.";
  return `The credit union answered with an error (${status}).`;
}

export type SessionRow = {
  lookOnly: boolean;
  expiresAt: number;
  endedAt?: number;
  token?: string;
  tokenExpiresAt?: number;
};
export const sessionLive = (row: SessionRow, nowMs: number) =>
  row.endedAt === undefined && row.expiresAt > nowMs;
export const tokenFresh = (row: SessionRow, nowMs: number) =>
  !!row.token && (row.tokenExpiresAt ?? 0) > nowMs + TOKEN_MARGIN_MS;

// What is written on the ticket and in the audit log for one change.
export function changeLine(method: string, path: string, status: number, title?: string) {
  const what = oneLine(title, 160) || `${method.toUpperCase()} ${path}`;
  const how = status >= 200 && status < 300 ? "done" : `refused (${status})`;
  return `${what} — ${how}`;
}

// What an opened session answers with. Anything else is not a session.
export type Opened = {
  sessionId: string;
  token: string;
  tokenExpiresAt: number;
  expiresAt: number;
  lookOnly: boolean;
  workingAs?: string;
};
export function parseOpened(body: unknown, nowMs: number): Opened | null {
  if (!isRecord(body)) return null;
  const { session_id, access_token, expires_in, session_expires_at, look_only, working_as } = body;
  const expiresAt = typeof session_expires_at === "string" ? Date.parse(session_expires_at) : NaN;
  if (
    typeof session_id !== "string" ||
    typeof access_token !== "string" ||
    !access_token ||
    typeof expires_in !== "number" ||
    !(expires_in > 0) ||
    Number.isNaN(expiresAt) ||
    typeof look_only !== "boolean"
  )
    return null;
  return {
    sessionId: session_id,
    token: access_token,
    tokenExpiresAt: nowMs + expires_in * 1000,
    expiresAt,
    lookOnly: look_only,
    workingAs: typeof working_as === "string" ? working_as : undefined,
  };
}
