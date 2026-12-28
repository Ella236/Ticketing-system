import { sameValue } from "../shared/equality";
import { DEFAULT_PERMISSIONS, type PermissionArea } from "../shared/permissions";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { audit, byId, clean, fail, isoNow, publicFields, requireUser } from "./access";
import { DEFAULT_SETTINGS } from "../shared/ticketDefaults";

import { viewStatus } from "./schema";
const values = v.record(v.string(), v.any());
export const settings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const row = await byId(ctx, "settings", "workspace");
    const views = await ctx.db
      .query("views")
      .withIndex("by_user", (q) => q.eq("userId", user.id))
      .collect();
    const { sla, replies, tags, rules } = row ?? DEFAULT_SETTINGS;
    return {
      sla,
      replies: user.role === "Reporter" ? [] : [...replies],
      tags: [...tags],
      rules: user.role === "Admin" ? [...rules] : [],
      views: views.map(publicFields),
    };
  },
});

export const saveSettings = mutation({
  args: { before: values, after: values },
  handler: async (ctx, { before, after }) => {
    const user = await requireUser(ctx, "Admin");
    const row = await byId(ctx, "settings", "workspace");
    const current = row ?? DEFAULT_SETTINGS;
    const patch: Record<string, unknown> = {};
    for (const key of Object.keys(after)) {
      if (key !== "sla" && key !== "replies" && key !== "tags" && key !== "rules")
        return fail("Unknown setting.");
      if (!sameValue(before[key], current[key])) return fail("Settings changed. Try again.");
      patch[key] = after[key];
    }
    const next = {
      sla: current.sla,
      replies: [...current.replies],
      tags: [...current.tags],
      rules: [...current.rules],
      ...patch,
    };
    if (
      Object.values(next.sla).some((days) => !Number.isFinite(days) || days <= 0 || days > 365) ||
      next.replies.length > 100 ||
      next.tags.length > 100 ||
      next.rules.length > 100
    )
      return fail("Invalid workspace settings.");
    for (const tag of next.tags) clean(tag, 50);
    for (const reply of next.replies) {
      clean(reply.title, 120);
      clean(reply.body, 4000);
    }
    for (const rule of next.rules) {
      clean(rule.value, 120);
      clean(rule.target, 120);
    }
    if (row) await ctx.db.patch(row._id, next);
    else await ctx.db.insert("settings", { id: "workspace", ...next });
    await audit(ctx, user.id, "update", "settings", "workspace");
  },
});

export const view = mutation({
  args: {
    id: v.string(),
    remove: v.boolean(),
    details: v.optional(
      v.object({
        name: v.string(),
        status: viewStatus,
        priority: v.string(),
        assignee: v.string(),
        module: v.string(),
        tag: v.string(),
      }),
    ),
  },
  handler: async (ctx, { id, remove, details }) => {
    const user = await requireUser(ctx);
    const found = await byId(ctx, "views", id);
    if (found && found.userId !== user.id) return fail("Saved view unavailable.");
    if (remove) {
      if (found) await ctx.db.delete(found._id);
      return;
    }
    if (!details) return fail("Specify the view filters.");
    const fields = { ...details, name: clean(details.name, 100) };
    if (found) await ctx.db.patch(found._id, fields);
    else await ctx.db.insert("views", { id, userId: user.id, ...fields });
  },
});

export const permissions = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx, "Admin");
    return (await byId(ctx, "permissions", "workspace"))?.grants ?? null;
  },
});

const level = v.union(v.literal("View"), v.literal("Edit"), v.literal("Modify"));
export const savePermission = mutation({
  args: {
    area: v.string(),
    role: v.union(v.literal("Admin"), v.literal("User"), v.literal("Reporter")),
    level,
  },
  handler: async (ctx, args) => {
    const actor = await requireUser(ctx, "Admin");
    if (
      !["tickets", "modules", "notes", "reports", "members", "files", "coreBanking"].includes(
        args.area,
      )
    )
      return fail("Unknown permission area.");
    const row = await byId(ctx, "permissions", "workspace");
    const defaults = DEFAULT_PERMISSIONS[args.area as PermissionArea];
    const grants = {
      ...row?.grants,
      [args.area]: { ...(row?.grants[args.area] ?? defaults), [args.role]: args.level },
    };
    if (row) await ctx.db.patch(row._id, { grants });
    else await ctx.db.insert("permissions", { id: "workspace", grants });
    await audit(ctx, actor.id, "set permission", "permissions", args.area);
  },
});

export const articles = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const articles = await ctx.db.query("articles").order("desc").collect();
    return Promise.all(
      articles.map(async (row) => {
        const vote = await ctx.db
          .query("votes")
          .withIndex("by_article_user", (q) => q.eq("articleId", row.id).eq("userId", user.id))
          .unique();
        const direction = vote?.direction;
        const myVote: "up" | "down" | undefined =
          direction === "up" || direction === "down" ? direction : undefined;
        return { ...publicFields(row), myVote };
      }),
    );
  },
});

export const article = mutation({
  args: {
    id: v.string(),
    remove: v.boolean(),
    details: v.optional(v.object({ title: v.string(), category: v.string(), body: v.string() })),
  },
  handler: async (ctx, { id, remove, details }) => {
    const user = await requireUser(ctx, "Agent");
    const row = await byId(ctx, "articles", id);
    if (remove) {
      if (row) await ctx.db.delete(row._id);
      return;
    }
    if (!details) return fail("Enter the article content.");
    const fields = {
      title: clean(details.title, 200),
      category: clean(details.category, 80),
      body: clean(details.body, 40000),
      updatedAt: isoNow(),
    };
    if (row) await ctx.db.patch(row._id, fields);
    else
      await ctx.db.insert("articles", {
        id,
        ...fields,
        authorId: user.id,
        helpful: 0,
        unhelpful: 0,
      });
  },
});

export const vote = mutation({
  args: { id: v.string(), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, { id, direction }) => {
    const user = await requireUser(ctx);
    const row = await byId(ctx, "articles", id);
    if (!row) return fail("Article unavailable.");
    const vote = await ctx.db
      .query("votes")
      .withIndex("by_article_user", (q) => q.eq("articleId", id).eq("userId", user.id))
      .unique();
    if (vote) return;
    const field = direction === "up" ? "helpful" : "unhelpful";
    await ctx.db.insert("votes", { articleId: id, userId: user.id, direction });
    await ctx.db.patch(row._id, { [field]: row[field] + 1 });
  },
});

export const resetPermissions = mutation({
  args: {},
  handler: async (ctx) => {
    const actor = await requireUser(ctx, "Admin");
    const row = await byId(ctx, "permissions", "workspace");
    if (row) await ctx.db.delete(row._id);
    await audit(ctx, actor.id, "reset", "permissions", "workspace");
  },
});
