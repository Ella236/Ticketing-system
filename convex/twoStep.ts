import { getAuthSessionId, getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import {
  afterWrong,
  authenticatorKey,
  authenticatorUri,
  base32,
  lockedText,
  matchRecovery,
  matchStep,
  recoveryCodes,
  RECOVERY_CODES,
  serverSecretReady,
} from "../shared/twoStep";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import {
  audit,
  byId,
  type DataContext,
  fail,
  passedSecondStep,
  requirePermission,
  requireUser,
} from "./access";

// The second sign-in step. Convex Auth opens a session on the password; that
// session reaches nothing (see `viewer` in access.ts) until a code is entered
// here. These are the only functions a session can use before that.

const AREA = "two-step sign-in";
type Row = Doc<"twoStep">;
type Refused = { ok: false; message: string };

function serverSecret() {
  const secret = process.env.TWO_STEP_SECRET;
  return serverSecretReady(secret)
    ? secret
    : fail("Two-step sign-in is not set up on the server. Contact your workspace administrator.");
}

const rowOf = (ctx: DataContext, userId: string) =>
  ctx.db
    .query("twoStep")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();

async function signedIn(ctx: DataContext) {
  const userId = await getAuthUserId(ctx);
  const sessionId = await getAuthSessionId(ctx);
  if (!userId || !sessionId || !(await ctx.db.get(sessionId))) return fail("Sign in to continue.");
  return { userId, sessionId };
}

// Lets this session in. With `only`, every other session has to enter a code again.
async function pass(
  ctx: MutationCtx,
  { userId, sessionId }: Awaited<ReturnType<typeof signedIn>>,
  only: boolean,
) {
  const passes = await ctx.db
    .query("twoStepPasses")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const row of passes)
    if (only || row.sessionId === sessionId || !(await ctx.db.get(row.sessionId)))
      await ctx.db.delete(row._id);
  await ctx.db.insert("twoStepPasses", { userId, sessionId, at: Date.now() });
}

// Checks a code against the authenticator, then the recovery codes, and keeps
// count. A wrong code is answered, not thrown: throwing would undo the count.
async function check(
  ctx: MutationCtx,
  row: Row,
  typed: string,
): Promise<{ ok: true; recovery: boolean } | Refused> {
  const now = Date.now();
  if (!row.seed) return { ok: false, message: "Set up your authenticator app first." };
  if (row.lockedUntil && row.lockedUntil > now)
    return { ok: false, message: lockedText(row.lockedUntil, now) };
  const secret = serverSecret();
  const settled = { wrong: 0, lockedUntil: undefined };
  const step = await matchStep(
    await authenticatorKey(secret, row.userId, row.seed),
    typed,
    now,
    row.lastStep,
  );
  if (step !== null) {
    await ctx.db.patch(row._id, { ...settled, lastStep: step });
    return { ok: true, recovery: false };
  }
  const codes = row.recoverySeed ? await recoveryCodes(secret, row.userId, row.recoverySeed) : [];
  const index = matchRecovery(codes, row.recoveryUsed, typed);
  if (index !== null) {
    await ctx.db.patch(row._id, { ...settled, recoveryUsed: [...row.recoveryUsed, index] });
    await audit(ctx, row.userId, "use a recovery code", AREA, row.userId);
    return { ok: true, recovery: true };
  }
  const next = afterWrong(row.wrong, now);
  await ctx.db.patch(row._id, next);
  if (!next.lockedUntil)
    return {
      ok: false,
      message: "That code is not right, or it was already used. Wait for the next one and try again.",
    };
  await audit(ctx, row.userId, "locked after wrong codes", AREA, row.userId);
  return { ok: false, message: lockedText(next.lockedUntil, now) };
}

export const status = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const row = await rowOf(ctx, userId);
    const on = !!row?.seed;
    const passed = on && (await passedSecondStep(ctx));
    return {
      state: passed ? ("passed" as const) : on ? ("code" as const) : ("setup" as const),
      ready: serverSecretReady(process.env.TWO_STEP_SECRET),
      // Nothing about the account is told to someone who has only the password.
      since: passed ? row!.since : undefined,
      recoveryLeft: passed ? RECOVERY_CODES - row!.recoveryUsed.length : undefined,
    };
  },
});

// Starts setting up an authenticator app: the first one, or a new phone, which
// needs a code from the old one or a recovery code. Nothing changes until
// `confirm` proves the new app works.
export const begin = mutation({
  args: { code: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ ok: true; key: string; uri: string } | Refused> => {
    const who = await signedIn(ctx);
    const secret = serverSecret();
    const account = await ctx.db.get(who.userId);
    if (!account?.email) return fail("Email is required.");
    const row = await rowOf(ctx, who.userId);
    if (row?.seed) {
      if (!(await passedSecondStep(ctx))) return fail("Enter your code to continue.");
      const answer = await check(ctx, row, args.code ?? "");
      if (!answer.ok) return answer;
    }
    // A page that is drawn twice gets the same key. Another session never does:
    // whoever holds it could read the codes of the app being set up.
    const seed =
      !row?.seed && row?.pending?.sessionId === who.sessionId
        ? row.pending.seed
        : crypto.randomUUID();
    const pending = { seed, sessionId: who.sessionId };
    if (row) await ctx.db.patch(row._id, { pending });
    else
      await ctx.db.insert("twoStep", {
        userId: who.userId,
        lastStep: 0,
        recoveryUsed: [],
        wrong: 0,
        pending,
      });
    const key = await authenticatorKey(secret, who.userId, seed);
    return { ok: true, key: base32(key), uri: authenticatorUri(key, account.email) };
  },
});

export const confirm = mutation({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<{ ok: true; recovery: string[] } | Refused> => {
    const who = await signedIn(ctx);
    const secret = serverSecret();
    const row = await rowOf(ctx, who.userId);
    if (row?.seed && !(await passedSecondStep(ctx))) return fail("Enter your code to continue.");
    if (!row?.pending || row.pending.sessionId !== who.sessionId)
      return fail("Start the setup again.");
    const { seed } = row.pending;
    const key = await authenticatorKey(secret, who.userId, seed);
    const step = await matchStep(key, args.code, Date.now(), 0);
    if (step === null)
      return {
        ok: false,
        message: "That code is not right. Check that your phone sets its time by itself, then try the next code.",
      };
    const recoverySeed = crypto.randomUUID();
    await ctx.db.patch(row._id, {
      seed,
      since: Date.now(),
      lastStep: step,
      recoverySeed,
      recoveryUsed: [],
      wrong: 0,
      lockedUntil: undefined,
      pending: undefined,
    });
    await pass(ctx, who, true);
    await audit(ctx, who.userId, row.seed ? "change authenticator" : "set up", AREA, who.userId);
    return { ok: true, recovery: await recoveryCodes(secret, who.userId, recoverySeed) };
  },
});

export const enter = mutation({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<{ ok: true; recovery: boolean } | Refused> => {
    const who = await signedIn(ctx);
    const row = await rowOf(ctx, who.userId);
    if (!row?.seed) return fail("Set up your authenticator app first.");
    const answer = await check(ctx, row, args.code);
    if (answer.ok) await pass(ctx, who, false);
    return answer;
  },
});

export const renewRecovery = mutation({
  args: { code: v.string() },
  handler: async (ctx, args): Promise<{ ok: true; recovery: string[] } | Refused> => {
    const user = await requireUser(ctx);
    const row = await rowOf(ctx, user.id);
    if (!row) return fail("Set up your authenticator app first.");
    const answer = await check(ctx, row, args.code);
    if (!answer.ok) return answer;
    const recoverySeed = crypto.randomUUID();
    await ctx.db.patch(row._id, { recoverySeed, recoveryUsed: [] });
    await audit(ctx, user.id, "make new recovery codes", AREA, user.id);
    return { ok: true, recovery: await recoveryCodes(serverSecret(), user.id, recoverySeed) };
  },
});

async function clear(ctx: MutationCtx, userId: string) {
  const row = await rowOf(ctx, userId);
  if (row) await ctx.db.delete(row._id);
  const passes = await ctx.db
    .query("twoStepPasses")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const item of passes) await ctx.db.delete(item._id);
}

// For a member who lost both the phone and the recovery codes. The next sign-in
// sets the step up again.
export const reset = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const actor = await requireUser(ctx, "Admin");
    await requirePermission(ctx, actor, "members", "Modify");
    const target = await byId(ctx, "profiles", id);
    if (!target || id === actor.id || target.owner) return fail("This member cannot be changed.");
    await clear(ctx, id);
    await audit(ctx, actor.id, "reset", AREA, id);
  },
});

// The same for the owner, from the deployment administrator's terminal.
export const resetByEmail = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", email.trim().toLowerCase()))
      .unique();
    if (!user) return fail("No member has that email.");
    await clear(ctx, user.id);
    await audit(ctx, "deployment-admin", "reset", AREA, user.id);
  },
});
