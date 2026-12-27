import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  MAX_DESCRIPTION,
  SCREEN_MODULE_NAMES,
  callbackUrl,
  deriveSecret,
  describeIssue,
  equalHex,
  externalIdFor,
  hmacHex,
  masterSecretReady,
  moduleFromScreen,
  normalizeApiUrl,
  normalizeCode,
  parseIntake,
  priorityFor,
  retryDelayMs,
  retryableStatus,
  signature,
  signedHeaders,
  statusCallback,
  ticketLink,
  validCallbackPath,
  verifySignature,
} from "./coreBanking.ts";
import { MODULES } from "./ticketDefaults.ts";

const SECRET = "s3cret-s3cret-s3cret-s3cret-s3cret";
const TIMESTAMP = "1766480000";
const BODY = '{"a":1}';
const NOW = Number(TIMESTAMP) * 1000;
const expected = createHmac("sha256", SECRET).update(`${TIMESTAMP}.${BODY}`).digest("hex");

const sample = () => ({
  event: "monitoring.issue",
  version: 1,
  tenant: "example-cu",
  project: "QSS",
  credit_union: { code: "cu0123", name: "Example Credit Union" },
  issue: {
    id: 40,
    title: "TypeError: x is not a function",
    source: "APP",
    kind: "TypeError",
    message: "x is not a function",
    culprit: "openLoan (src/pages/LoansPage.js)",
    stack: "TypeError: x is not a function\n    at openLoan",
    handled: false,
    status: "OPEN",
    occurrences: 4,
    first_seen_at: "2026-12-23T10:30:00+00:00",
    last_seen_at: "2026-12-23T10:41:00+00:00",
    first_release: "1.4.0",
    last_release: "1.4.1",
    screen: "/loans",
  },
  requested_by: "kofi",
  callback_path: "/v1/monitoring/issuedesk/callback",
});

test("the signature matches node:crypto for the known vector", async () => {
  assert.equal(await hmacHex(SECRET, `${TIMESTAMP}.${BODY}`), expected);
  assert.equal(await signature(SECRET, TIMESTAMP, BODY), `v1=${expected}`);
  const check = (given: string | null, extra = {}) =>
    verifySignature({
      secret: SECRET,
      timestamp: TIMESTAMP,
      signature: given,
      body: BODY,
      nowMs: NOW,
      ...extra,
    });
  assert.equal(await check(`v1=${expected}`), null);
  assert.equal(await check(`v1=${expected.toUpperCase()}`), null);
  assert.equal(await check(expected), "signature");
  assert.equal(await check(null), "signature");
  assert.equal(await check("v1="), "signature");
  assert.equal(
    await check(`v1=${expected.slice(0, 63)}0`.replace(/0$/, expected.endsWith("0") ? "1" : "0")),
    "signature",
  );
  assert.equal(await check(`v1=${expected}`, { body: '{"a":2}' }), "signature");
  assert.equal(await check(`v1=${expected}`, { secret: `${SECRET}x` }), "signature");
});

test("a timestamp more than 300 seconds away is refused", async () => {
  const check = (nowMs: number, timestamp: string | null = TIMESTAMP) =>
    verifySignature({ secret: SECRET, timestamp, signature: `v1=${expected}`, body: BODY, nowMs });
  assert.equal(await check(NOW + 300000), null);
  assert.equal(await check(NOW - 300000), null);
  assert.equal(await check(NOW + 301000), "timestamp");
  assert.equal(await check(NOW - 301000), "timestamp");
  assert.equal(await check(NOW, null), "timestamp");
  assert.equal(await check(NOW, "soon"), "timestamp");
  assert.equal(await check(NOW, "1766480000.5"), "timestamp");
});

test("hex strings are compared in full", () => {
  assert.equal(equalHex("abcd", "ABCD"), true);
  assert.equal(equalHex("abcd", "abce"), false);
  assert.equal(equalHex("abcd", "abc"), false);
  assert.equal(equalHex("abc", "abcd"), false);
  assert.equal(equalHex("", ""), false);
  assert.equal(equalHex("ab", ""), false);
});

test("a credit union secret is derived from the master secret, code and version", async () => {
  const master = "m".repeat(32);
  const first = await deriveSecret(master, "CU0123", 1);
  assert.equal(first, createHmac("sha256", master).update("CU0123:1").digest("hex"));
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(first, await deriveSecret(master, "CU0123", 2));
  assert.notEqual(first, await deriveSecret(master, "CU0124", 1));
  assert.equal(masterSecretReady(master), true);
  assert.equal(masterSecretReady("m".repeat(31)), false);
  assert.equal(masterSecretReady(undefined), false);
});

test("signed headers carry what the receiver checks", async () => {
  const headers = await signedHeaders(SECRET, "CU0123", BODY, NOW + 999);
  assert.deepEqual(headers, {
    "X-QSS-Credit-Union": "CU0123",
    "X-QSS-Timestamp": TIMESTAMP,
    "X-QSS-Signature": `v1=${expected}`,
  });
});

test("codes are trimmed, upper-cased and limited", () => {
  assert.equal(normalizeCode("  cu0123 "), "CU0123");
  assert.equal(normalizeCode("a-1.b_2"), "A-1.B_2");
  for (const bad of ["", " ", "CU 1", "CU:1", "-CU", "x".repeat(33), null, 12])
    assert.equal(normalizeCode(bad), null);
});

test("the API address must be a plain https address", () => {
  assert.deepEqual(normalizeApiUrl(""), { ok: true, value: undefined });
  assert.deepEqual(normalizeApiUrl(" https://api.example.org/ "), {
    ok: true,
    value: "https://api.example.org",
  });
  assert.deepEqual(normalizeApiUrl("https://api.example.org/qss//"), {
    ok: true,
    value: "https://api.example.org/qss",
  });
  for (const bad of [
    "http://api.example.org",
    "api.example.org",
    "https://user:pass@api.example.org",
    "https://api.example.org/?a=1",
    "https://api.example.org/#x",
    "https://",
    "https://a b.org",
  ])
    assert.equal(normalizeApiUrl(bad).ok, false, bad);
});

test("a callback path stays on the stored address", () => {
  assert.equal(validCallbackPath("/v1/monitoring/issuedesk/callback"), true);
  for (const bad of [
    "v1/callback",
    "//evil.example/x",
    "/a//b",
    "/a@b",
    "/a b",
    "/a\tb",
    "https://evil.example/x",
    "/x?next=https://evil.example",
    "/a/../b",
    "/a\\b",
    "",
    null,
    7,
    `/${"a".repeat(200)}`,
  ])
    assert.equal(validCallbackPath(bad), false, String(bad));
  assert.equal(
    callbackUrl("https://api.example.org", "/v1/callback"),
    "https://api.example.org/v1/callback",
  );
  assert.equal(
    callbackUrl("https://api.example.org/qss/", "/v1/callback"),
    "https://api.example.org/qss/v1/callback",
  );
  assert.equal(callbackUrl("https://api.example.org", "//evil.example/x"), null);
  assert.equal(callbackUrl("http://api.example.org", "/v1/callback"), null);
});

test("screens map onto modules that exist", () => {
  for (const name of SCREEN_MODULE_NAMES) assert.ok(MODULES.includes(name), name);
  const cases: [unknown, string][] = [
    ["/loans", "Loan"],
    ["/loans/42/schedule", "Loan"],
    ["/loan-products", "Loan"],
    ["/savings?tab=1", "Savings"],
    ["/shares", "Shares"],
    ["/time-deposits/new", "Time Deposit"],
    ["/customers/100/360", "Member"],
    ["/members", "Member"],
    ["/gl/analytics", "General Ledger"],
    ["/general-ledger", "General Ledger"],
    ["/transactions", "Transaction"],
    ["/teller", "Transaction"],
    ["/till", "Till Management"],
    ["/vault", "Vault Management"],
    ["/approvals", "Approval Center"],
    ["/deductions", "Deductions"],
    ["/sms", "SMS Management"],
    ["/mobile", "Mobile Banking"],
    ["/users", "User Management"],
    ["/roles", "User Management"],
    ["/audit", "Audit Trail"],
    ["/settings", "Settings"],
    ["/charges", "Fees and Commission"],
    ["/fees", "Fees and Commission"],
    ["/limits", "Limit Management"],
    ["/fixed-assets", "Assets and Depreciation"],
    ["/protection", "Protection Scheme"],
    ["#/Loans", "Loan"],
    ["/glossary", "Unsorted"],
    ["/dashboard", "Unsorted"],
    ["/", "Unsorted"],
    ["", "Unsorted"],
    [undefined, "Unsorted"],
    [12, "Unsorted"],
  ];
  for (const [screen, module] of cases)
    assert.equal(moduleFromScreen(screen), module, String(screen));
});

test("the sample body is accepted and tidied", () => {
  const parsed = parseIntake(sample());
  assert.ok(parsed.ok);
  assert.equal(parsed.value.tenant, "example-cu");
  assert.equal(parsed.value.creditUnionCode, "CU0123");
  assert.equal(parsed.value.issue.id, 40);
  assert.equal(parsed.value.issue.firstSeenAt, "2026-12-23T10:30:00+00:00");
  assert.equal(parsed.value.callbackPath, "/v1/monitoring/issuedesk/callback");
  assert.equal(parsed.value.requestedBy, "kofi");
  assert.equal(priorityFor(parsed.value.issue), "High");
  assert.equal(externalIdFor("CU0123", 40), "CU0123:issue:40");
  const long = sample();
  long.issue.title = "x".repeat(500);
  const tidy = parseIntake(long);
  assert.ok(tidy.ok && tidy.value.issue.title.length === 200);
});

test("a handled or unstated error is Medium", () => {
  const handled = sample();
  handled.issue.handled = true;
  const one = parseIntake(handled);
  assert.ok(one.ok && priorityFor(one.value.issue) === "Medium");
  const unstated: any = sample();
  delete unstated.issue.handled;
  const two = parseIntake(unstated);
  assert.ok(two.ok && priorityFor(two.value.issue) === "Medium");
});

test("a wrong body names the field", () => {
  const cases: [(body: any) => void, RegExp][] = [
    [(body) => (body.event = "other"), /^event /],
    [(body) => (body.version = 2), /^version /],
    [(body) => (body.tenant = ""), /^tenant /],
    [(body) => delete body.issue, /^issue /],
    [(body) => (body.issue.id = "40"), /^issue\.id /],
    [(body) => (body.issue.id = 0), /^issue\.id /],
    [(body) => (body.issue.title = " "), /^issue\.title /],
    [(body) => (body.issue.handled = "no"), /^issue\.handled /],
    [(body) => (body.issue.occurrences = 1.5), /^issue\.occurrences /],
    [(body) => (body.issue.stack = ["a"]), /^issue\.stack /],
    [(body) => (body.credit_union = "CU0123"), /^credit_union /],
    [(body) => (body.credit_union.code = "CU 0123"), /^credit_union\.code /],
    [(body) => (body.requested_by = 5), /^requested_by /],
    [(body) => (body.callback_path = "https://evil.example/x"), /^callback_path /],
    [(body) => (body.callback_path = "//evil.example/x"), /^callback_path /],
  ];
  for (const [change, pattern] of cases) {
    const body = sample();
    change(body);
    const parsed = parseIntake(body);
    assert.ok(!parsed.ok, pattern.source);
    assert.match(parsed.error, pattern);
  }
  for (const body of [null, [], "text", 4]) assert.equal(parseIntake(body).ok, false);
});

test("the description reads top to bottom and never exceeds the limit", () => {
  const parsed = parseIntake(sample());
  assert.ok(parsed.ok);
  const creditUnion = { code: "CU0123", name: "Example Credit Union" };
  assert.equal(
    describeIssue(parsed.value, creditUnion),
    [
      "x is not a function",
      "",
      "Credit union: Example Credit Union (CU0123)",
      "Where: openLoan (src/pages/LoansPage.js)",
      "Screen: /loans",
      "Kind: TypeError",
      "Raised by: APP",
      "Handled: no, the application did not catch it",
      "Occurrences: 4",
      "First seen: 23/12/2026 10:30 UTC",
      "Last seen: 23/12/2026 10:41 UTC",
      "Release: 1.4.0 to 1.4.1",
      "Requested by: kofi",
      "",
      "Stack:",
      "TypeError: x is not a function",
      "    at openLoan",
    ].join("\n"),
  );
  const huge = sample();
  huge.issue.stack = "at frame\n".repeat(7000);
  const big = parseIntake(huge);
  assert.ok(big.ok);
  const text = describeIssue(big.value, creditUnion);
  assert.equal(text.length, MAX_DESCRIPTION);
  assert.ok(text.endsWith("(stack shortened)"));
  const bare = parseIntake({
    event: "monitoring.issue",
    version: 1,
    tenant: "t",
    issue: { id: 1, title: "Boom" },
  });
  assert.ok(bare.ok);
  assert.equal(
    describeIssue(bare.value, creditUnion),
    "Boom\n\nCredit union: Example Credit Union (CU0123)",
  );
});

test("links are given out for https sites only", () => {
  assert.equal(
    ticketLink("https://desk.example.org/", "TKT-0012"),
    "https://desk.example.org/?ticket=TKT-0012",
  );
  assert.equal(ticketLink("http://localhost:5173", "TKT-0012"), undefined);
  assert.equal(ticketLink(undefined, "TKT-0012"), undefined);
});

test("the status callback says whether the ticket is finished", () => {
  const base = {
    tenant: "example-cu",
    issueId: 40,
    reference: "TKT-0012",
    url: "https://desk.example.org/?ticket=TKT-0012",
  };
  assert.deepEqual(statusCallback({ ...base, status: "In Progress" }), {
    tenant: "example-cu",
    issue_id: 40,
    reference: "TKT-0012",
    url: "https://desk.example.org/?ticket=TKT-0012",
    status: "In Progress",
    resolved: false,
    release: null,
  });
  assert.equal(statusCallback({ ...base, status: "Resolved" }).resolved, true);
  assert.equal(statusCallback({ ...base, status: "Closed" }).resolved, true);
  assert.equal(statusCallback({ ...base, url: undefined, status: "New" }).url, null);
});

test("only passing failures are retried, six attempts at most", () => {
  for (const status of [500, 502, 503, 408, 429]) assert.equal(retryableStatus(status), true);
  for (const status of [301, 400, 401, 404, 422]) assert.equal(retryableStatus(status), false);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(retryDelayMs), [
    30000,
    120000,
    600000,
    1800000,
    7200000,
    null,
    null,
  ]);
});
