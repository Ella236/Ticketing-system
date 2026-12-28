import assert from "node:assert/strict";
import { test } from "node:test";
import { FIX_FORMS, type FixForm } from "./cuForms.ts";
import { draftOf, fieldKey, fixPath, fixTitle, requestKey, requestOf, unavailableOf } from "./cuFixes.ts";

const form = (id: string) => FIX_FORMS.find((item) => item.id === id)!;

const SAVINGS = {
  code: "SV1",
  name: "Regular savings",
  description: null,
  annual_interest_rate: "5.00",
  minimum_balance: "20.00",
  compute_interest: true,
  overdraw: null,
  is_active: true,
  unavailable_fields: ["gl_bank_transfer"],
};

test("every form reads from and saves to the API, and names its fields once", () => {
  assert.ok(FIX_FORMS.length >= 11);
  for (const item of FIX_FORMS) {
    assert.match(item.path, /^\/v1\//);
    assert.match(item.list ?? item.read ?? "", /^\/v1\//);
    assert.equal(!!item.list, item.path.includes("{key}"));
    const keys = item.fields.map(fieldKey);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(item.fields.length > 0);
    assert.deepEqual(item.skipped, []);
  }
});

test("a draft shows what was read, with nothing for what is not set", () => {
  const draft = draftOf(form("savings-products"), SAVINGS);
  assert.equal(draft.name, "Regular savings");
  assert.equal(draft.description, "");
  assert.equal(draft.annual_interest_rate, "5.00");
  assert.equal(draft.compute_interest, true);
  assert.equal(draft.overdraw, false);
});

test("a product that sends only what changes sends exactly that", () => {
  const item = form("savings-products");
  const draft = { ...draftOf(item, SAVINGS), annual_interest_rate: "6.5", overdraw: true };
  const request = requestOf(item, SAVINGS, draft);
  assert.deepEqual(request, {
    ok: true,
    body: { annual_interest_rate: "6.5", overdraw: true },
    changed: ["Annual interest rate", "Overdraw"],
  });
});

test("clearing a value sends null, and a field the database lacks is never sent", () => {
  const item = form("savings-products");
  const draft = { ...draftOf(item, SAVINGS), minimum_balance: "", gl_bank_transfer: "10100" };
  const request = requestOf(item, SAVINGS, draft);
  assert.deepEqual(request, { ok: true, body: { minimum_balance: null }, changed: ["Minimum balance"] });
  assert.deepEqual([...unavailableOf(SAVINGS)], ["gl_bank_transfer"]);
});

test("nothing changed, a bad number and a missing value are refused in words", () => {
  const item = form("savings-products");
  const same = draftOf(item, SAVINGS);
  assert.deepEqual(requestOf(item, SAVINGS, same), { ok: false, problem: "Nothing was changed." });
  assert.deepEqual(requestOf(item, SAVINGS, { ...same, annual_interest_rate: "six" }), {
    ok: false,
    problem: "Annual interest rate must be a number.",
  });
  const loans = form("loan-products");
  const read = { code: "LN1", name: "Personal loan", annual_interest_rate: "24" };
  assert.deepEqual(requestOf(loans, read, { ...draftOf(loans, read), name: " " }), {
    ok: false,
    problem: "Name is needed.",
  });
});

test("a product saved whole sends every value it holds, not only the change", () => {
  const loans = form("loan-products");
  const read = { code: "LN1", name: "Personal loan", annual_interest_rate: "24", allowed_purposes: ["School", "Trade"] };
  const request = requestOf(loans, read, { ...draftOf(loans, read), annual_interest_rate: "19" });
  assert.ok(request.ok);
  assert.equal(request.body.name, "Personal loan");
  assert.equal(request.body.annual_interest_rate, "19");
  assert.deepEqual(request.body.allowed_purposes, ["School", "Trade"]);
  assert.equal("code" in request.body, false);
  assert.deepEqual(request.changed, ["Annual interest rate"]);
});

test("settings kept under a revision send it back with the values in their place", () => {
  const watch = form("staff-watch");
  const read = { revision: 4, settings: { opens: "06:00", closes: "20:00", reversals: 5, smallest: "200.00" } };
  const draft = { ...draftOf(watch, read), "settings.reversals": "8" };
  const request = requestOf(watch, read, draft);
  assert.ok(request.ok);
  assert.equal(request.body.revision, 4);
  assert.deepEqual(request.body.settings, { opens: "06:00", closes: "20:00", reversals: 8, smallest: "200.00" });
  assert.deepEqual(request.changed, ["Reversals"]);
});

test("a whole number, a choice and a length are checked before anything is sent", () => {
  const channels = form("member-channels");
  // Every value the server would give, each one fit to be sent back.
  const settings: Record<string, unknown> = {};
  for (const field of channels.fields)
    settings[field.name] =
      field.kind === "flag" ? true : field.kind === "whole" ? 3 : field.kind === "choice" ? field.choices![0] : "*920#";
  const read = { revision: 1, settings };
  const base = draftOf(channels, read);
  const fine = requestOf(channels, read, { ...base, "settings.pin_tries": "5" });
  assert.ok(fine.ok);
  assert.deepEqual(fine.changed, ["PIN tries"]);
  assert.deepEqual(requestOf(channels, read, { ...base, "settings.pin_tries": "2.5" }), {
    ok: false,
    problem: "PIN tries must be a whole number.",
  });
  assert.deepEqual(requestOf(channels, read, { ...base, "settings.second_officer": "NEVER" }), {
    ok: false,
    problem: "Second officer is not one of the choices.",
  });
  assert.deepEqual(requestOf(channels, read, { ...base, "settings.ussd_code": "*".repeat(21) }), {
    ok: false,
    problem: "USSD code can hold 20 characters at most.",
  });
});

test("the address, the record line and the request key", () => {
  const item = form("savings-products");
  assert.equal(fixPath(item, "SV 1"), "/v1/savings/products/SV%201");
  assert.equal(fixPath(form("cheques")), "/v1/cheques/settings");
  assert.equal(fixTitle(item, "SV1", ["Annual interest rate"]), "Savings product SV1: Annual interest rate");
  assert.equal(
    fixTitle(form("cheques"), undefined, ["A", "B", "C", "D", "E", "F"]),
    "Cheques settings: A, B, C, D and 2 more",
  );
  assert.match(requestKey(new Uint8Array(16)), /^issuedesk-0{32}$/);
  assert.notEqual(requestKey(), requestKey());
});

test("a form's type is what the page relies on", () => {
  const item: FixForm = form("deposit-products");
  assert.equal(item.send, "whole");
  assert.equal(item.key, "code");
});
