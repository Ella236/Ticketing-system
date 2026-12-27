// Pure helpers for tickets sent by a credit union's core banking deployment.
// Nothing here touches the database, so the file runs unchanged under
// `node --test` and inside Convex.

export const INTAKE_PATH = "/integrations/core-banking/tickets";
export const INTAKE_EVENT = "monitoring.issue";
export const MAX_BODY = 64000;
export const MAX_SKEW_SECONDS = 300;
export const MIN_MASTER_SECRET = 32;
export const MAX_CALLBACK_ATTEMPTS = 6;
export const SYSTEM_REPORTER_ID = "system:core-banking";

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message))));
}

export const masterSecretReady = (master: string | undefined): master is string =>
  typeof master === "string" && master.length >= MIN_MASTER_SECRET;

// A credit union's secret is derived on demand and never stored. Raising the
// key version replaces it.
export const deriveSecret = (master: string, code: string, keyVersion: number) =>
  hmacHex(master, `${code}:${keyVersion}`);

// Compares two hex strings without stopping at the first difference.
export function equalHex(left: string, right: string) {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  let difference = a.length ^ b.length;
  for (let index = 0; index < a.length; index++)
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index % (b.length || 1));
  return difference === 0 && b.length > 0;
}

export const signature = async (secret: string, timestamp: string | number, body: string) =>
  `v1=${await hmacHex(secret, `${timestamp}.${body}`)}`;

export async function signedHeaders(secret: string, code: string, body: string, nowMs: number) {
  const timestamp = String(Math.floor(nowMs / 1000));
  return {
    "X-QSS-Credit-Union": code,
    "X-QSS-Timestamp": timestamp,
    "X-QSS-Signature": await signature(secret, timestamp, body),
  };
}

export type SignatureFailure = "timestamp" | "signature";
export async function verifySignature(input: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowMs: number;
}): Promise<SignatureFailure | null> {
  const timestamp = input.timestamp ?? "";
  const given = input.signature ?? "";
  // The digest is always computed, whatever is wrong with the headers.
  const expected = await hmacHex(input.secret, `${timestamp}.${input.body}`);
  const match = /^v1=([0-9a-fA-F]{64})$/.exec(given);
  const equal = equalHex(match ? match[1] : "", expected);
  if (!/^\d{1,12}$/.test(timestamp)) return "timestamp";
  if (Math.abs(Math.floor(input.nowMs / 1000) - Number(timestamp)) > MAX_SKEW_SECONDS)
    return "timestamp";
  return equal ? null : "signature";
}

export function normalizeCode(value: unknown) {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  return /^[A-Z0-9][A-Z0-9._\/-]{0,29}$/.test(code) ? code : null;
}

// The stored address is https only, with no sign-in details, query or trailing slash.
export function normalizeApiUrl(value: string) {
  const text = value.trim();
  if (!text) return { ok: true as const, value: undefined };
  if (!text.startsWith("https://") || /\s/.test(text) || text.length > 300)
    return { ok: false as const, error: "The API address must start with https://." };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return {
      ok: false as const,
      error: "Enter a full API address, such as https://api.example.org.",
    };
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password)
    return { ok: false as const, error: "The API address must be a plain https:// address." };
  if (url.search || url.hash)
    return { ok: false as const, error: "Leave out anything after ? or # in the API address." };
  return { ok: true as const, value: `${url.origin}${url.pathname}`.replace(/\/+$/, "") };
}

export const validCallbackPath = (path: unknown): path is string =>
  typeof path === "string" &&
  path.length <= 200 &&
  /^\/[A-Za-z0-9._~\/-]*$/.test(path) &&
  !path.includes("//") &&
  !path.split("/").includes("..");

// Joins the stored address and the path, and refuses any result that leaves that address.
export function callbackUrl(apiUrl: string, path: string) {
  if (!validCallbackPath(path) || !apiUrl.startsWith("https://")) return null;
  try {
    const base = new URL(apiUrl);
    const target = new URL(`${apiUrl.replace(/\/+$/, "")}${path}`);
    return target.origin === base.origin && target.protocol === "https:" ? target.toString() : null;
  } catch {
    return null;
  }
}

const SCREEN_MODULES: [string, string][] = [
  ["loans", "Loan"],
  ["loan", "Loan"],
  ["savings", "Savings"],
  ["shares", "Shares"],
  ["time-deposits", "Time Deposit"],
  ["customers", "Member"],
  ["members", "Member"],
  ["gl", "General Ledger"],
  ["general-ledger", "General Ledger"],
  ["transactions", "Transaction"],
  ["teller", "Transaction"],
  ["till", "Till Management"],
  ["vault", "Vault Management"],
  ["approvals", "Approval Center"],
  ["deductions", "Deductions"],
  ["sms", "SMS Management"],
  ["mobile", "Mobile Banking"],
  ["users", "User Management"],
  ["roles", "User Management"],
  ["audit", "Audit Trail"],
  ["settings", "Settings"],
  ["charges", "Fees and Commission"],
  ["fees", "Fees and Commission"],
  ["limits", "Limit Management"],
  ["fixed-assets", "Assets and Depreciation"],
  ["protection", "Protection Scheme"],
];
export const SCREEN_MODULE_NAMES = [...new Set(SCREEN_MODULES.map((entry) => entry[1]))];
export const UNSORTED_MODULE = "Unsorted";

// Maps the first part of a core banking screen path onto an IssuDesk module.
export function moduleFromScreen(screen: unknown) {
  if (typeof screen !== "string") return UNSORTED_MODULE;
  const first = screen
    .trim()
    .toLowerCase()
    .replace(/^#/, "")
    .split(/[?#]/)[0]
    .split("/")
    .find(Boolean);
  if (!first) return UNSORTED_MODULE;
  const found = SCREEN_MODULES.find(
    ([prefix]) =>
      first === prefix ||
      first === `${prefix}s` ||
      first.startsWith(`${prefix}-`) ||
      first.startsWith(`${prefix}_`),
  );
  return found ? found[1] : UNSORTED_MODULE;
}

export type IntakeIssue = {
  id: number;
  title: string;
  handled?: boolean;
  occurrences?: number;
  source?: string;
  kind?: string;
  message?: string;
  culprit?: string;
  stack?: string;
  status?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  firstRelease?: string;
  lastRelease?: string;
  screen?: string;
};
export type Intake = {
  tenant: string;
  project?: string;
  creditUnionCode?: string;
  issue: IntakeIssue;
  requestedBy?: string;
  callbackPath?: string;
};
type Parsed = { ok: true; value: Intake } | { ok: false; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Checks the body of an intake request. The error names the first field that is wrong.
export function parseIntake(body: unknown): Parsed {
  const bad = (field: string, expected: string): Parsed => ({
    ok: false,
    error: `${field} must be ${expected}.`,
  });
  if (!isRecord(body)) return bad("The body", "a JSON object");
  if (body.event !== INTAKE_EVENT) return bad("event", `"${INTAKE_EVENT}"`);
  if (body.version !== 1) return bad("version", "1");
  if (typeof body.tenant !== "string" || !body.tenant.trim() || body.tenant.length > 100)
    return bad("tenant", "a string of 1 to 100 characters");
  const issue = body.issue;
  if (!isRecord(issue)) return bad("issue", "an object");
  if (!Number.isSafeInteger(issue.id) || (issue.id as number) < 1)
    return bad("issue.id", "a positive whole number");
  if (typeof issue.title !== "string" || !issue.title.trim())
    return bad("issue.title", "a string that is not empty");
  if (issue.handled != null && typeof issue.handled !== "boolean")
    return bad("issue.handled", "true or false");
  if (
    issue.occurrences != null &&
    (!Number.isSafeInteger(issue.occurrences) || (issue.occurrences as number) < 0)
  )
    return bad("issue.occurrences", "a whole number");
  const text: Record<string, string | undefined> = {};
  const limits: [string, number][] = [
    ["source", 40],
    ["kind", 120],
    ["message", 4000],
    ["culprit", 400],
    ["stack", MAX_BODY],
    ["status", 40],
    ["first_seen_at", 60],
    ["last_seen_at", 60],
    ["first_release", 60],
    ["last_release", 60],
    ["screen", 300],
  ];
  for (const [field, max] of limits) {
    const value = issue[field];
    if (value == null) continue;
    if (typeof value !== "string") return bad(`issue.${field}`, "a string");
    text[field] = value.trim().slice(0, max) || undefined;
  }
  let creditUnionCode: string | undefined;
  if (body.credit_union != null) {
    if (!isRecord(body.credit_union)) return bad("credit_union", "an object");
    if (body.credit_union.code != null) {
      const code = normalizeCode(body.credit_union.code);
      if (!code) return bad("credit_union.code", "a credit union code");
      creditUnionCode = code;
    }
  }
  const requestedBy = body.requested_by;
  if (requestedBy != null && typeof requestedBy !== "string")
    return bad("requested_by", "a string");
  const project = body.project;
  if (project != null && typeof project !== "string") return bad("project", "a string");
  const callbackPath = body.callback_path;
  if (callbackPath != null && !validCallbackPath(callbackPath))
    return bad("callback_path", "a path on the credit union's own address, such as /v1/callback");
  const handled = issue.handled;
  const occurrences = issue.occurrences;
  return {
    ok: true,
    value: {
      tenant: body.tenant.trim(),
      project: typeof project === "string" ? project.trim().slice(0, 60) || undefined : undefined,
      creditUnionCode,
      issue: {
        id: issue.id as number,
        title: issue.title.trim().slice(0, 200),
        handled: typeof handled === "boolean" ? handled : undefined,
        occurrences: typeof occurrences === "number" ? occurrences : undefined,
        source: text.source,
        kind: text.kind,
        message: text.message,
        culprit: text.culprit,
        stack: text.stack,
        status: text.status,
        firstSeenAt: text.first_seen_at,
        lastSeenAt: text.last_seen_at,
        firstRelease: text.first_release,
        lastRelease: text.last_release,
        screen: text.screen,
      },
      requestedBy:
        typeof requestedBy === "string" ? requestedBy.trim().slice(0, 120) || undefined : undefined,
      callbackPath: typeof callbackPath === "string" ? callbackPath : undefined,
    },
  };
}

export const externalIdFor = (code: string, issueId: number) => `${code}:issue:${issueId}`;
export const priorityFor = (issue: IntakeIssue) => (issue.handled === false ? "High" : "Medium");

const two = (value: number) => String(value).padStart(2, "0");
function when(value: string | undefined) {
  if (!value) return undefined;
  const at = new Date(value);
  if (!Number.isFinite(at.getTime())) return value;
  return `${two(at.getUTCDate())}/${two(at.getUTCMonth() + 1)}/${at.getUTCFullYear()} ${two(at.getUTCHours())}:${two(at.getUTCMinutes())} UTC`;
}

export const MAX_DESCRIPTION = 16000;
const SHORTENED = "\n… (stack shortened)";

// The ticket description: what happened first, then where, then the stack.
export function describeIssue(intake: Intake, creditUnion: { code: string; name: string }) {
  const { issue } = intake;
  const releases =
    issue.firstRelease && issue.lastRelease && issue.firstRelease !== issue.lastRelease
      ? `${issue.firstRelease} to ${issue.lastRelease}`
      : (issue.lastRelease ?? issue.firstRelease);
  const facts: [string, string | number | undefined][] = [
    ["Credit union", `${creditUnion.name} (${creditUnion.code})`],
    ["Where", issue.culprit],
    ["Screen", issue.screen],
    ["Kind", issue.kind],
    ["Raised by", issue.source],
    [
      "Handled",
      issue.handled === undefined
        ? undefined
        : issue.handled
          ? "yes, the application caught it"
          : "no, the application did not catch it",
    ],
    ["Occurrences", issue.occurrences],
    ["First seen", when(issue.firstSeenAt)],
    ["Last seen", when(issue.lastSeenAt)],
    ["Release", releases],
    ["Requested by", intake.requestedBy],
  ];
  const head = [
    issue.message || issue.title,
    "",
    ...facts
      .filter((fact) => fact[1] !== undefined && fact[1] !== "")
      .map(([label, value]) => `${label}: ${value}`),
  ].join("\n");
  if (!issue.stack) return head.slice(0, MAX_DESCRIPTION);
  const prefix = `${head}\n\nStack:\n`;
  const room = MAX_DESCRIPTION - prefix.length;
  if (room <= SHORTENED.length) return head.slice(0, MAX_DESCRIPTION);
  const stack =
    issue.stack.length > room
      ? `${issue.stack.slice(0, room - SHORTENED.length)}${SHORTENED}`
      : issue.stack;
  return `${prefix}${stack}`;
}

// The link a credit union can follow back to the ticket. Only https links are given out.
export function ticketLink(siteUrl: string | undefined, reference: string) {
  const site = (siteUrl ?? "").trim().replace(/\/+$/, "");
  if (!site.startsWith("https://")) return undefined;
  return `${site}/?ticket=${encodeURIComponent(reference)}`;
}

export function statusCallback(input: {
  tenant: string;
  issueId: number;
  reference: string;
  url: string | undefined;
  status: string;
}) {
  return {
    tenant: input.tenant,
    issue_id: input.issueId,
    reference: input.reference,
    url: input.url ?? null,
    status: input.status,
    resolved: input.status === "Resolved" || input.status === "Closed",
    release: null,
  };
}

export const retryableStatus = (status: number) =>
  status >= 500 || status === 408 || status === 429;

// Wait before the attempt after `attempt`: 30 s, 2 min, 10 min, 30 min, 2 h.
const RETRY_DELAYS = [30000, 120000, 600000, 1800000, 7200000];
export const retryDelayMs = (attempt: number) =>
  attempt >= 1 && attempt < MAX_CALLBACK_ATTEMPTS ? RETRY_DELAYS[attempt - 1] : null;
