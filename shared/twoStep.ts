// Rules of the second sign-in step: a six-digit code from an authenticator app
// (RFC 6238), or one of ten recovery codes. Nothing here touches the database,
// so the file runs unchanged under `node --test` and inside Convex.

export const STEP_MS = 30_000;
export const CODE_DIGITS = 6;
export const MAX_WRONG = 5;
export const LOCK_MS = 15 * 60_000;
export const RECOVERY_CODES = 10;
export const MIN_SERVER_SECRET = 32;
const KEY_BYTES = 20;
const RECOVERY_LENGTH = 12;
const ISSUER = "IssuDesk";
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const encoder = new TextEncoder();

export const serverSecretReady = (secret: string | undefined): secret is string =>
  typeof secret === "string" && secret.length >= MIN_SERVER_SECRET;

async function hmac(hash: "SHA-1" | "SHA-256", key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, data));
}

export function base32(bytes: Uint8Array) {
  let bits = 0;
  let held = 0;
  let text = "";
  for (const byte of bytes) {
    held = (held << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      text += BASE32[(held >>> bits) & 31];
    }
    held &= (1 << bits) - 1;
  }
  return bits ? text + BASE32[(held << (5 - bits)) & 31] : text;
}

// Keys and recovery codes are worked out on demand from the server's secret and
// a seed. Only the seed is stored, so a copy of the database gives neither.
const derive = (secret: string, purpose: string, userId: string, seed: string) =>
  hmac("SHA-256", encoder.encode(secret), encoder.encode(`${purpose}:${userId}:${seed}`));

export const authenticatorKey = async (secret: string, userId: string, seed: string) =>
  (await derive(secret, "authenticator", userId, seed)).slice(0, KEY_BYTES);

export const recoveryCodes = (secret: string, userId: string, seed: string) =>
  Promise.all(
    Array.from({ length: RECOVERY_CODES }, async (_, index) => {
      const text = base32(await derive(secret, "recovery", userId, `${seed}:${index}`));
      return text.slice(0, RECOVERY_LENGTH).replace(/(.{4})(?=.)/g, "$1-");
    }),
  );

// What the authenticator app reads from the QR picture. The parts left out
// (SHA-1, six digits, thirty seconds) are what every app assumes.
export const authenticatorUri = (key: Uint8Array, email: string) =>
  `otpauth://totp/${ISSUER}:${encodeURIComponent(email)}?secret=${base32(key)}&issuer=${ISSUER}`;

export async function codeAt(key: Uint8Array<ArrayBuffer>, step: number) {
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const digest = await hmac("SHA-1", key, counter);
  const offset = digest[digest.length - 1] & 15;
  const number = new DataView(digest.buffer).getUint32(offset) & 0x7fffffff;
  return String(number % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, "0");
}

// Spaces and dashes are how people copy codes; the letters are never case sensitive.
export const tidyCode = (typed: string) => typed.replace(/[\s-]/g, "").toUpperCase();

export function sameText(left: string, right: string) {
  let difference = left.length ^ right.length;
  for (let index = 0; index < left.length; index++)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index % (right.length || 1));
  return difference === 0;
}

// The thirty-second step a code belongs to, or null. One step either side is
// accepted for clocks that differ, and never a step already used: a code read
// over someone's shoulder opens nothing.
export async function matchStep(
  key: Uint8Array<ArrayBuffer>,
  typed: string,
  now: number,
  lastStep: number,
) {
  const code = tidyCode(typed);
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / STEP_MS);
  let found: number | null = null;
  for (const step of [current - 1, current, current + 1])
    if (sameText(await codeAt(key, step), code) && step > lastStep) found = step;
  return found;
}

// Which unused recovery code this is, or null.
export function matchRecovery(codes: string[], used: number[], typed: string) {
  const code = tidyCode(typed);
  let found: number | null = null;
  codes.forEach((item, index) => {
    if (sameText(tidyCode(item), code) && !used.includes(index)) found = index;
  });
  return found as number | null;
}

// The count after one more wrong code. Five in a row stop every code for a while.
export const afterWrong = (wrong: number, now: number) =>
  wrong + 1 >= MAX_WRONG
    ? { wrong: 0, lockedUntil: now + LOCK_MS }
    : { wrong: wrong + 1, lockedUntil: undefined };

export function lockedText(lockedUntil: number, now: number) {
  const minutes = Math.max(1, Math.ceil((lockedUntil - now) / 60_000));
  return `Too many wrong codes. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
