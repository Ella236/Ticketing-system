import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accessOf,
  apiUrlFor,
  appEntryUrl,
  changeLine,
  endBody,
  entryBody,
  nonce,
  normalizeAppUrl,
  onlyLooks,
  openBody,
  parseOpened,
  problemText,
  queryText,
  reasonProblem,
  safeApiPath,
  sessionLive,
  tokenFresh,
} from "./cuAccess.ts";

const AGENT = { id: "user-1", name: "  Esi \n Sample ", email: "esi@vendor.example" };
const REASON = "Correct the interest rate on the Susu product as the ticket asks";

test("a reporter never gets in, whatever the workspace grants", () => {
  for (const level of ["View", "Edit", "Modify"] as const)
    assert.equal(accessOf({ role: "Reporter", status: "Active", level }), "none");
  assert.equal(accessOf({ role: "Reporter", owner: true, status: "Active", level: "Modify" }), "none");
});

test("view opens nothing, edit looks, modify changes", () => {
  assert.equal(accessOf({ role: "Agent", status: "Active", level: "View" }), "none");
  assert.equal(accessOf({ role: "Agent", status: "Active", level: "Edit" }), "look");
  assert.equal(accessOf({ role: "Admin", status: "Active", level: "Modify" }), "change");
  assert.equal(accessOf({ role: "Admin", owner: true, status: "Active", level: "View" }), "change");
  assert.equal(accessOf({ role: "Admin", status: "Deactivated", level: "Modify" }), "none");
});

test("each request number is new and fits what the credit union accepts", () => {
  const seen = new Set(Array.from({ length: 200 }, () => nonce()));
  assert.equal(seen.size, 200);
  for (const value of seen) assert.match(value, /^[A-Za-z0-9_-]{16,64}$/);
});

test("a change needs a ticket and a reason worth reading", () => {
  assert.match(reasonProblem("", REASON) ?? "", /ticket/);
  assert.match(reasonProblem("TCK-12", "fix it") ?? "", /why/);
  assert.equal(reasonProblem("TCK-12", REASON), null);
});

test("opening without a ticket asks only to look", () => {
  const body = openBody({ tenant: "example-cu", nonce: "n".repeat(32), agent: AGENT, reason: REASON });
  assert.deepEqual(body, {
    tenant: "example-cu",
    nonce: "n".repeat(32),
    action: "session.open",
    agent: { id: "user-1", name: "Esi Sample", email: "esi@vendor.example" },
  });
});

test("opening with a ticket carries the ticket and the reason on one line", () => {
  const body = openBody({
    tenant: "example-cu",
    nonce: "n".repeat(32),
    agent: { id: "user-1", name: "Esi" },
    ticket: " TCK-12 ",
    reason: `${REASON}\n\nplease`,
  });
  assert.equal(body.ticket, "TCK-12");
  assert.equal(body.reason, `${REASON} please`);
  assert.deepEqual(body.agent, { id: "user-1", name: "Esi" });
});

test("carrying a session on names it", () => {
  const body = openBody({ tenant: "t", nonce: "n".repeat(32), agent: AGENT, sessionId: "abc" });
  assert.equal(body.session_id, "abc");
  assert.equal("ticket" in body, false);
});

test("each kind of request says what it is for", () => {
  assert.equal(endBody({ tenant: "t", nonce: "n".repeat(32), sessionId: "abc" }).action, "session.end");
  assert.equal(entryBody({ tenant: "t", nonce: "n".repeat(32), agent: AGENT }).action, "entry.code");
});

test("a session calls the credit union's API and nothing that signs in", () => {
  for (const path of [
    "/v1/support/overview",
    "/v1/support/entries",
    "/v1/support/trace",
    "/v1/support/access",
    "/v1/auth/me",
    "/v1/users/12/unlock",
    "/v1/savings/products/SUSU",
    "/v1/teller/transactions/R-000123/reversal",
    "/v1/loans/7:disburse",
  ])
    assert.equal(safeApiPath(path), path, path);
  for (const path of [
    "/v1/auth/login",
    "/v1/auth/refresh",
    "/v1/auth/logout",
    "/v1/support/sessions",
    "/v1/support/sessions/end",
    "/v1/support/entry",
    "/v1/support/entry-codes",
    "/v1/users/me/pin",
    "/v2/loans",
    "/v1/../admin",
    "/v1/loans//7",
    "/v1/loans/%2e%2e/x",
    "/v1/loans?x=1",
    "https://elsewhere.example/v1/loans",
    "/v1/loans/7#x",
    "/v1/",
    42,
    undefined,
  ])
    assert.equal(safeApiPath(path), null, String(path));
});

test("a query is built from plain values, and empty ones are left out", () => {
  assert.equal(queryText(undefined), "");
  assert.equal(queryText({ q: "R-0001 23", limit: 50, cursor: "", from: null }), "q=R-0001+23&limit=50");
  assert.equal(queryText({ source: ["TELLER", "MOBILE"] }), "source=TELLER&source=MOBILE");
  assert.equal(queryText({ "bad key": 1 }), null);
  assert.equal(queryText({ nested: { a: 1 } }), null);
  assert.equal(queryText([1, 2]), null);
  assert.equal(queryText({ q: "x".repeat(601) }), null);
});

test("a call never leaves the credit union's own address", () => {
  assert.equal(
    apiUrlFor("https://api.example-cu.org/", "/v1/support/trace", "q=R-1"),
    "https://api.example-cu.org/v1/support/trace?q=R-1",
  );
  assert.equal(
    apiUrlFor("https://api.example-cu.org/core", "/v1/users"),
    "https://api.example-cu.org/core/v1/users",
  );
  assert.equal(apiUrlFor("http://api.example-cu.org", "/v1/users"), null);
  assert.equal(apiUrlFor(undefined, "/v1/users"), null);
});

test("which requests only look, as the credit union sees it", () => {
  assert.equal(onlyLooks("GET", "/v1/loans"), true);
  assert.equal(onlyLooks("POST", "/v1/reports/trial-balance"), true);
  assert.equal(onlyLooks("POST", "/v1/monitoring/insights/trends"), true);
  assert.equal(onlyLooks("POST", "/v1/monitoring/insights"), false);
  assert.equal(onlyLooks("POST", "/v1/users/12/unlock"), false);
  assert.equal(onlyLooks("DELETE", "/v1/reports/x"), false);
});

test("the application address is a plain https address", () => {
  assert.deepEqual(normalizeAppUrl(" https://app.example-cu.org/ "), {
    ok: true,
    value: "https://app.example-cu.org",
  });
  assert.deepEqual(normalizeAppUrl(""), { ok: true, value: undefined });
  for (const bad of [
    "http://app.example-cu.org",
    "app.example-cu.org",
    "https://user:pw@app.example-cu.org",
    "https://app.example-cu.org/?x=1",
    "https://app.example-cu.org/#/login",
  ])
    assert.equal(normalizeAppUrl(bad).ok, false, bad);
});

test("the link into the application carries the code and the credit union, and nothing else", () => {
  const code = "c".repeat(43);
  assert.equal(
    appEntryUrl("https://app.example-cu.org", code, "example-cu"),
    `https://app.example-cu.org/support-entry?code=${code}&tenant=example-cu`,
  );
  assert.equal(appEntryUrl(undefined, code, "example-cu"), null);
  assert.equal(appEntryUrl("http://app.example-cu.org", code, "example-cu"), null);
  assert.equal(appEntryUrl("https://app.example-cu.org", "short", "example-cu"), null);
});

test("a refusal is told in the credit union's own words", () => {
  assert.equal(
    problemText(403, { detail: "Support access is switched off at this credit union." }),
    "Support access is switched off at this credit union.",
  );
  assert.equal(
    problemText(422, {
      detail: "Some fields are missing or not valid.",
      errors: [{ field: "interest_rate", message: "Input should be less than 100" }],
    }),
    "Some fields are missing or not valid. · interest_rate Input should be less than 100",
  );
  assert.match(problemText(401, null), /no longer accepted/);
  assert.match(problemText(502, "<html>"), /could not answer/);
  assert.match(problemText(418, {}), /418/);
});

test("a session is live until it ends or runs out, and its token is asked for early", () => {
  const now = 1_000_000;
  const row = { lookOnly: true, expiresAt: now + 60_000, token: "t", tokenExpiresAt: now + 31_000 };
  assert.equal(sessionLive(row, now), true);
  assert.equal(sessionLive({ ...row, endedAt: now - 1 }, now), false);
  assert.equal(sessionLive({ ...row, expiresAt: now }, now), false);
  assert.equal(tokenFresh(row, now), true);
  assert.equal(tokenFresh({ ...row, tokenExpiresAt: now + 29_000 }, now), false);
  assert.equal(tokenFresh({ ...row, token: undefined }, now), false);
});

test("what is written on the ticket for a change", () => {
  assert.equal(changeLine("post", "/v1/users/12/unlock", 204, "Unlock ama"), "Unlock ama — done");
  assert.equal(
    changeLine("put", "/v1/savings/products/SUSU", 422),
    "PUT /v1/savings/products/SUSU — refused (422)",
  );
});

test("only a whole answer is taken for an opened session", () => {
  const now = Date.parse("2026-12-28T09:00:00Z");
  const body = {
    session_id: "11111111-2222-4333-8444-555555555555",
    token_type: "Bearer",
    access_token: "a.b.c",
    expires_in: 300,
    session_expires_at: "2026-12-28T10:00:00Z",
    look_only: false,
    working_as: "support",
  };
  assert.deepEqual(parseOpened(body, now), {
    sessionId: body.session_id,
    token: "a.b.c",
    tokenExpiresAt: now + 300_000,
    expiresAt: Date.parse("2026-12-28T10:00:00Z"),
    lookOnly: false,
    workingAs: "support",
  });
  assert.equal(parseOpened({ ...body, access_token: "" }, now), null);
  assert.equal(parseOpened({ ...body, session_expires_at: "soon" }, now), null);
  assert.equal(parseOpened({ ...body, look_only: undefined }, now), null);
  assert.equal(parseOpened(null, now), null);
});
