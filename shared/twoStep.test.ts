import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  afterWrong,
  authenticatorKey,
  authenticatorUri,
  base32,
  codeAt,
  LOCK_MS,
  lockedText,
  matchRecovery,
  matchStep,
  recoveryCodes,
  sameText,
  serverSecretReady,
  STEP_MS,
} from "./twoStep.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const SECRET = "s".repeat(32);

test("base32 is the one authenticator apps read (RFC 4648)", () => {
  assert.deepEqual(
    ["", "f", "fo", "foo", "foob", "fooba", "foobar"].map((text) => base32(bytes(text))),
    ["", "MY", "MZXQ", "MZXW6", "MZXW6YQ", "MZXW6YTB", "MZXW6YTBOI"],
  );
});

test("codes are the published ones (RFC 6238, last six digits)", async () => {
  const key = bytes("12345678901234567890");
  for (const [seconds, code] of [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ] as const)
    assert.equal(await codeAt(key, Math.floor(seconds / 30)), code);
});

test("a code is good one step either side, and once", async () => {
  const key = await authenticatorKey(SECRET, "u1", "seed");
  const step = 60_000_000;
  const now = step * STEP_MS + 5_000;
  for (const near of [step - 1, step, step + 1])
    assert.equal(await matchStep(key, await codeAt(key, near), now, 0), near);
  for (const far of [step - 2, step + 2])
    assert.equal(await matchStep(key, await codeAt(key, far), now, 0), null);
  const code = await codeAt(key, step);
  assert.equal(await matchStep(key, `${code.slice(0, 3)} ${code.slice(3)}`, now, step - 1), step);
  assert.equal(await matchStep(key, code, now, step), null);
  for (const typed of ["", "12345", "1234567", "abcdef"])
    assert.equal(await matchStep(key, typed, now, 0), null);
});

test("keys and recovery codes belong to one person, one seed and one server", async () => {
  const key = async (...args: Parameters<typeof authenticatorKey>) =>
    base32(await authenticatorKey(...args));
  const mine = await key(SECRET, "u1", "a");
  assert.equal(mine.length, 32);
  assert.equal(await key(SECRET, "u1", "a"), mine);
  for (const other of [
    await key(SECRET, "u2", "a"),
    await key(SECRET, "u1", "b"),
    await key("t".repeat(32), "u1", "a"),
  ])
    assert.notEqual(other, mine);
  const codes = await recoveryCodes(SECRET, "u1", "a");
  assert.equal(new Set(codes).size, 10);
  for (const code of codes) assert.match(code, /^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
  assert.notDeepEqual(await recoveryCodes(SECRET, "u1", "b"), codes);
});

test("a recovery code works once, however it is typed", () => {
  const codes = ["ABCD-EFGH-2345", "ZZZZ-YYYY-7777"];
  assert.equal(matchRecovery(codes, [], "zzzz yyyy 7777"), 1);
  assert.equal(matchRecovery(codes, [1], "ZZZZ-YYYY-7777"), null);
  assert.equal(matchRecovery(codes, [], "ABCD-EFGH-2346"), null);
  assert.equal(matchRecovery(codes, [], ""), null);
  assert.equal(matchRecovery([], [], ""), null);
});

test("five wrong codes in a row stop every code for a quarter of an hour", () => {
  let wrong = 0;
  for (let index = 0; index < 4; index++) {
    const next = afterWrong(wrong, 1_000);
    assert.equal(next.lockedUntil, undefined);
    wrong = next.wrong;
  }
  assert.deepEqual(afterWrong(wrong, 1_000), { wrong: 0, lockedUntil: 1_000 + LOCK_MS });
  assert.equal(lockedText(1_000 + LOCK_MS, 1_000), "Too many wrong codes. Try again in 15 minutes.");
  assert.equal(lockedText(2_000, 1_000), "Too many wrong codes. Try again in 1 minute.");
});

test("the picture holds what an authenticator app expects", async () => {
  const uri = new URL(authenticatorUri(bytes("12345678901234567890"), "ada+x@example.org"));
  assert.equal(uri.protocol, "otpauth:");
  assert.match(uri.href, /^otpauth:\/\/totp\/IssuDesk:ada%2Bx%40example\.org\?/);
  assert.equal(uri.searchParams.get("secret"), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(uri.searchParams.get("issuer"), "IssuDesk");
});

test("small rules", () => {
  assert.equal(serverSecretReady(undefined), false);
  assert.equal(serverSecretReady("short"), false);
  assert.equal(serverSecretReady(SECRET), true);
  assert.equal(sameText("abc", "abc"), true);
  for (const other of ["", "ab", "abd", "abcabc"]) assert.equal(sameText("abc", other), false);
});

// A function that forgets to ask who is calling would be open to a session that
// has only the password. The ones named here are the way in, and say why.
test("every public function is behind the second step", () => {
  const before = new Set([
    "twoStep.status", // says which step comes next
    "twoStep.begin", // refused once it is set up, unless the step was passed
    "twoStep.confirm", // the same
    "twoStep.enter", // the step itself
    "users.me", // empty until then: it reads `viewer`
    "users.initialize", // asks `passedSecondStep`
    "users.changePassword", // reads users.me
  ]);
  const folder = new URL("../convex/", import.meta.url);
  const open: string[] = [];
  let count = 0;
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".ts"))) {
    const parts = readFileSync(new URL(file, folder), "utf8").split(/^export const /m).slice(1);
    for (const part of parts) {
      const name = /^(\w+)\s*=\s*(?:query|mutation|action)\(/.exec(part)?.[1];
      if (!name) continue;
      count += 1;
      const known = `${file.slice(0, -3)}.${name}`;
      if (!before.has(known) && !/requireUser\(|cuAccess\.gate|authorizeReveal/.test(part))
        open.push(known);
    }
  }
  assert.ok(count > 60, `only ${count} public functions were found`);
  assert.deepEqual(open, []);
});
