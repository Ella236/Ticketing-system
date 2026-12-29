import { DEFAULT_PERMISSIONS, type PermissionArea } from "../shared/permissions";
import { getAuthSessionId, getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export type DataContext = QueryCtx | MutationCtx;
export type Profile = Doc<"profiles">;
export const fail = (message: string): never => {
  throw new ConvexError(message);
};
export const byId = <
  T extends import("./_generated/dataModel").TableNames &
    Exclude<
      import("./_generated/dataModel").TableNames,
      | "users"
      | "authSessions"
      | "authAccounts"
      | "authRefreshTokens"
      | "authVerificationCodes"
      | "authVerifiers"
      | "authRateLimits"
      | "favorites"
      | "votes"
      | "channelMembers"
      | "serverSamples"
      | "serverRollups"
      | "pings"
      | "auditLog"
      | "creditUnions"
      | "twoStep"
      | "twoStepPasses"
    >,
>(
  ctx: DataContext,
  table: T,
  id: string,
) => {
  // All tables accepted by this helper share a string lookup key.
  const indexed = ctx.db.query(table as "profiles").withIndex("by_key_id", (q) => q.eq("id", id));
  return indexed.unique() as unknown as Promise<Doc<T> | null>;
};

// True once the session has entered its code (convex/twoStep.ts). A session that
// was ended is refused at once, though its token is good for a little longer.
export async function passedSecondStep(ctx: DataContext) {
  const sessionId = await getAuthSessionId(ctx);
  if (!sessionId || !(await ctx.db.get(sessionId))) return false;
  const pass = await ctx.db
    .query("twoStepPasses")
    .withIndex("by_session", (q) => q.eq("sessionId", sessionId))
    .unique();
  return !!pass;
}
// Everything a person reads or changes comes through here. A password alone is nobody.
export async function viewer(ctx: DataContext) {
  const id = await getAuthUserId(ctx);
  return id && (await passedSecondStep(ctx)) ? byId(ctx, "profiles", id) : null;
}
export async function requireUser(ctx: DataContext, role?: "Agent" | "Admin") {
  const user = await viewer(ctx);
  if (!user || user.status !== "Active") return fail("An active account is required.");
  if ((role === "Agent" && user.role === "Reporter") || (role === "Admin" && user.role !== "Admin"))
    return fail("You do not have permission for this action.");
  return user;
}
export async function ticketAccess(ctx: DataContext, user: Profile, key: string) {
  const ticket = await byId(ctx, "tickets", key);
  if (!ticket || (user.role === "Reporter" && ticket.reporterId !== user.id))
    return fail("Ticket unavailable.");
  return ticket;
}
export const isoNow = () => new Date(Date.now()).toISOString();
export async function nextNumber(ctx: MutationCtx, id: string, initial = 0) {
  const counter = await byId(ctx, "counters", id);
  const value = (counter?.value ?? initial) + 1;
  if (counter) await ctx.db.patch(counter._id, { value });
  else await ctx.db.insert("counters", { id, value });
  return value;
}
export async function audit(
  ctx: MutationCtx,
  actor: string,
  action: string,
  area: string,
  target: string,
) {
  await ctx.db.insert("auditLog", { actor, action, area, target, at: Date.now() });
}
export function clean(text: string, max: number) {
  const value = text.trim();
  if (!value || value.length > max) return fail(`Enter between 1 and ${max} characters.`);
  return value;
}
export function publicFields<T extends { _id: unknown; _creationTime: number }>(row: T) {
  const { _id, _creationTime, ...fields } = row;
  return fields;
}
export const membership = (ctx: DataContext, channelId: string, userId: string) =>
  ctx.db
    .query("channelMembers")
    .withIndex("by_channel_user", (q) => q.eq("channelId", channelId).eq("userId", userId))
    .unique();
export async function requireMember(ctx: DataContext, channelId: string, userId: string) {
  return (await membership(ctx, channelId, userId)) ?? fail("Conversation unavailable.");
}

export async function requirePermission(
  ctx: DataContext,
  user: Profile,
  area: PermissionArea,
  minimum: "Edit" | "Modify",
) {
  if (user.owner) return;
  const role = user.role === "Agent" ? "User" : user.role;
  const settings = await byId(ctx, "permissions", "workspace");
  const current = settings?.grants[area]?.[role] ?? DEFAULT_PERMISSIONS[area][role];
  if (current === "View" || (minimum === "Modify" && current !== "Modify"))
    return fail("Your workspace permission does not allow this change.");
}
