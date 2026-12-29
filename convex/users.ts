import { sendEmail } from "./email";
import { api, internal } from "./_generated/api";
import {
  getAuthSessionId,
  getAuthUserId,
  invalidateSessions,
  modifyAccountCredentials,
  retrieveAccount,
} from "@convex-dev/auth/server";
import { v } from "convex/values";
import { action, internalAction, internalMutation, mutation, query } from "./_generated/server";
import {
  audit,
  byId,
  clean,
  fail,
  isoNow,
  passedSecondStep,
  publicFields,
  requirePermission,
  requireUser,
  viewer,
} from "./access";
import { role, team } from "./schema";

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await viewer(ctx);
    return user ? { ...publicFields(user), initials: initials(user.name) } : null;
  },
});

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export const initialize = mutation({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    if (!id || !(await passedSecondStep(ctx))) return fail("Sign in to continue.");
    const existing = await byId(ctx, "profiles", id);
    if (existing) return;
    const account = await ctx.db.get(id);
    if (!account?.email) return fail("Email is required.");
    const pending = await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", account.email!))
      .unique();
    const name = account.name || pending?.name || account.email.split("@")[0];
    if (pending?.status === "Pending") await ctx.db.delete(pending._id);
    await ctx.db.insert("profiles", {
      id,
      name,
      email: account.email,
      role: "Reporter",
      color: "#e5edff",
      team: "Operations",
      status: pending?.status === "Deactivated" ? "Deactivated" : "Active",
      lastActive: isoNow(),
    });
    for (const [key, topic] of [
      ["general", "Announcements and everyday chatter"],
      ["support", "Questions about open tickets"],
    ]) {
      if (!(await byId(ctx, "channels", key)))
        await ctx.db.insert("channels", {
          id: key,
          name: key,
          topic,
          kind: "channel",
          isPrivate: false,
          createdBy: "",
          publicDefault: true,
        });
      await ctx.db.insert("channelMembers", { channelId: key, userId: id, lastReadAt: Date.now() });
    }
    for (const channel of await ctx.db.query("channels").collect()) {
      if (!channel.publicDefault || channel.id === "general" || channel.id === "support") continue;
      await ctx.db.insert("channelMembers", {
        channelId: channel.id,
        userId: id,
        lastReadAt: Date.now(),
      });
    }
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const secured =
      user.role === "Admin"
        ? new Set(
            (await ctx.db.query("twoStep").collect()).filter((row) => row.seed).map((row) => row.userId),
          )
        : null;
    return (await ctx.db.query("profiles").collect())
      .filter((item) => user.role === "Admin" || item.status === "Active")
      .map((item) => ({
        ...publicFields(item),
        initials: initials(item.name),
        // Told to administrators only.
        ...(secured ? { twoStep: secured.has(item.id) } : {}),
        lastActive:
          item.status === "Active"
            ? Date.now() - Date.parse(item.lastActive) < 120000
              ? "Online"
              : new Date(item.lastActive).toLocaleDateString("en")
            : item.lastActive,
      }));
  },
});

export const saveProfile = mutation({
  args: { name: v.string(), team },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, {
      name: clean(args.name, 100),
      team: args.team,
      lastActive: isoNow(),
    });
  },
});

export const invite = mutation({
  args: { name: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, "Admin");
    await requirePermission(ctx, user, "members", "Modify");
    const email = clean(args.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email.");
    const existing = await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (existing) return fail("That email already belongs to a workspace member or invitation.");
    const id = `invite-${crypto.randomUUID()}`;
    await ctx.db.insert("profiles", {
      id,
      email,
      name: clean(args.name, 100),
      role: "Reporter",
      team: "Operations",
      color: "#e5edff",
      status: "Pending",
      lastActive: "Invited",
    });
    await audit(ctx, user.id, "invite", "profiles", id);
    const queued = !!(
      process.env.RESEND_API_KEY &&
      process.env.AUTH_FROM_EMAIL &&
      process.env.SITE_URL
    );
    if (queued)
      await ctx.scheduler.runAfter(0, internal.users.sendInvite, { id, email, inviter: user.name });
    return { queued };
  },
});

export const changeMember = mutation({
  args: {
    id: v.string(),
    role: v.optional(role),
    status: v.optional(v.union(v.literal("Active"), v.literal("Deactivated"))),
  },
  handler: async (ctx, { id, ...changes }) => {
    const actor = await requireUser(ctx, "Admin");
    await requirePermission(ctx, actor, "members", "Modify");
    const target = await byId(ctx, "profiles", id);
    if (
      !target ||
      id === actor.id ||
      target.owner ||
      target.status === "Pending" ||
      id.startsWith("system:")
    )
      return fail("This member cannot be changed.");
    await ctx.db.patch(target._id, changes);
    await audit(ctx, actor.id, "change member", "profiles", id);
  },
});

export const bootstrapOwner = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const owner = (await ctx.db.query("profiles").collect()).find((user) => user.owner);
    if (owner) return fail("The workspace already has an owner.");
    const user = await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", email.trim().toLowerCase()))
      .unique();
    if (user?.status !== "Active")
      return fail("Create and sign into this account before bootstrapping.");
    await ctx.db.patch(user._id, { role: "Admin", owner: true });
    await audit(ctx, "deployment-admin", "bootstrap owner", "profiles", user.id);
  },
});

export const changePassword = action({
  args: { current: v.string(), next: v.string() },
  handler: async (ctx, { current, next }) => {
    const user = await ctx.runQuery(api.users.me, {});
    const authId = await getAuthUserId(ctx);
    if (!user || user.status !== "Active" || user.id !== authId)
      return fail("An active account is required.");
    if (next.length < 8 || next.length > 128) return fail("Use between 8 and 128 characters.");
    let account;
    try {
      account = await retrieveAccount(ctx, {
        provider: "password",
        account: { id: user.email, secret: current },
      });
    } catch {
      return fail("The current password is incorrect.");
    }
    if (account.user._id !== authId) return fail("Invalid account.");
    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: user.email, secret: next },
    });
    const session = await getAuthSessionId(ctx);
    await invalidateSessions(ctx, { userId: authId, except: session ? [session] : [] });
  },
});

export const heartbeat = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (Date.now() - Date.parse(user.lastActive) >= 60000)
      await ctx.db.patch(user._id, { lastActive: isoNow() });
  },
});

export const sendInvite = internalAction({
  args: { id: v.string(), email: v.string(), inviter: v.string() },
  handler: async (ctx, { id, email, inviter }) => {
    const url = new URL(process.env.SITE_URL!);
    url.searchParams.set("invite", email);
    const result = await sendEmail(
      email,
      "Your invitation to IssuDesk",
      `${inviter} invited you to IssuDesk. Open ${url} and create an account with this email address.`,
    );
    await ctx.runMutation(internal.users.inviteResult, { id, result });
  },
});

export const inviteResult = internalMutation({
  args: { id: v.string(), result: v.string() },
  handler: async (ctx, { id, result }) => {
    await audit(ctx, "mail-provider", `invitation ${result}`, "profiles", id);
  },
});
