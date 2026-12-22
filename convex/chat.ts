import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { byId, clean, fail, membership, publicFields, requireMember, requireUser } from "./access";
import { notify } from "./notifications";

export const channels = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const joined = await ctx.db
      .query("channelMembers")
      .withIndex("by_user", (q) => q.eq("userId", user.id))
      .collect();
    return (
      await Promise.all(
        joined.map(async (item) => {
          const channel = await byId(ctx, "channels", item.channelId);
          if (!channel) return null;
          const [members, recent] = await Promise.all([
            ctx.db
              .query("channelMembers")
              .withIndex("by_channel_user", (q) => q.eq("channelId", item.channelId))
              .collect(),
            ctx.db
              .query("messages")
              .withIndex("by_channel", (q) => q.eq("channelId", item.channelId))
              .order("desc")
              .take(200),
          ]);
          const unread = recent.filter(
            (message) =>
              !message.parentId && message.authorId !== user.id && message.at > item.lastReadAt,
          ).length;
          return {
            ...publicFields(channel),
            members: members.map((member) => member.userId),
            unread,
          };
        }),
      )
    ).filter((item) => item !== null);
  },
});

export const messages = query({
  args: { channelId: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { channelId, paginationOpts }) => {
    const user = await requireUser(ctx);
    await requireMember(ctx, channelId, user.id);
    const result = await ctx.db
      .query("messages")
      .withIndex("by_channel", (q) => q.eq("channelId", channelId))
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(publicFields) };
  },
});

export const markRead = mutation({
  args: { channelId: v.string(), through: v.number() },
  handler: async (ctx, { channelId, through }) => {
    const user = await requireUser(ctx);
    const member = await membership(ctx, channelId, user.id);
    if (member && through > member.lastReadAt)
      await ctx.db.patch(member._id, { lastReadAt: Math.min(Date.now(), through) });
  },
});

async function addMember(ctx: MutationCtx, channelId: string, userId: string) {
  if (!(await membership(ctx, channelId, userId)))
    await ctx.db.insert("channelMembers", { channelId, userId, lastReadAt: Date.now() });
}

export const create = mutation({
  args: { name: v.string(), topic: v.string(), isPrivate: v.boolean() },
  handler: async (ctx, { name, topic, isPrivate }) => {
    const user = await requireUser(ctx);
    name = clean(name, 50).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name))
      return fail("Use lowercase letters, numbers, and hyphens.");
    if (
      await ctx.db
        .query("channels")
        .withIndex("by_name", (q) => q.eq("name", name))
        .first()
    )
      return fail("That channel already exists.");
    if (topic.length > 300) return fail("The channel topic is too long.");
    const id = crypto.randomUUID();
    await ctx.db.insert("channels", {
      id,
      name,
      topic,
      kind: "channel",
      isPrivate,
      publicDefault: !isPrivate,
      createdBy: user.id,
    });
    const users = isPrivate
      ? [user]
      : (await ctx.db.query("profiles").collect()).filter((person) => person.status === "Active");
    for (const person of users) await addMember(ctx, id, person.id);
    return id;
  },
});

export const openDm = mutation({
  args: { otherId: v.string() },
  handler: async (ctx, { otherId }) => {
    const user = await requireUser(ctx);
    const other = await byId(ctx, "profiles", otherId);
    if (other?.status !== "Active") return fail("That member is unavailable.");
    const id = `dm:${[user.id, otherId].sort().join(":")}`;
    if (!(await byId(ctx, "channels", id))) {
      await ctx.db.insert("channels", {
        id,
        name: id,
        topic: "Direct message",
        kind: "dm",
        isPrivate: true,
        createdBy: user.id,
      });
      for (const person of new Set([user.id, otherId])) await addMember(ctx, id, person);
    }
    return id;
  },
});

export const members = mutation({
  args: { channelId: v.string(), ids: v.array(v.string()), remove: v.boolean() },
  handler: async (ctx, { channelId, ids, remove }) => {
    const user = await requireUser(ctx);
    await requireMember(ctx, channelId, user.id);
    const channel = await byId(ctx, "channels", channelId);
    if (!channel || channel.kind !== "channel") return fail("Channel unavailable.");
    if (ids.length > 50) return fail("Select at most 50 members.");
    const names = [];
    for (const id of new Set(ids)) {
      const person = await byId(ctx, "profiles", id);
      if (!person) continue;
      const existing = await membership(ctx, channelId, id);
      if (remove && existing) {
        if (id !== user.id && user.role !== "Admin" && channel.createdBy !== user.id)
          return fail("Only the channel creator or an administrator can remove another member.");
        await ctx.db.delete(existing._id);
        names.push(person.name);
      } else if (!remove && !existing && person.status === "Active") {
        await addMember(ctx, channelId, id);
        names.push(person.name);
      }
    }
    if (names.length)
      await ctx.db.insert("messages", {
        id: crypto.randomUUID(),
        channelId,
        authorId: user.id,
        at: Date.now(),
        system: true,
        reactions: {},
        text: `${user.name} ${remove ? "removed" : "added"} ${names.join(", ")} ${remove ? "from" : "to"} #${channel.name}.`,
      });
  },
});

export const send = mutation({
  args: { channelId: v.string(), text: v.string(), parentId: v.optional(v.string()) },
  handler: async (ctx, { channelId, text, parentId }) => {
    const user = await requireUser(ctx);
    await requireMember(ctx, channelId, user.id);
    text = clean(text, 10000);
    if (parentId) {
      const parent = await byId(ctx, "messages", parentId);
      if (!parent || parent.channelId !== channelId || parent.parentId)
        return fail("Thread unavailable.");
    }
    await ctx.db.insert("messages", {
      id: crypto.randomUUID(),
      channelId,
      text,
      authorId: user.id,
      at: Date.now(),
      parentId,
      reactions: {},
    });
    const members = await ctx.db
      .query("channelMembers")
      .withIndex("by_channel_user", (q) => q.eq("channelId", channelId))
      .collect();
    for (const member of members) {
      if (member.userId === user.id) continue;
      const recipient = await byId(ctx, "profiles", member.userId);
      if (recipient && text.includes(`@${recipient.name}`))
        await notify(
          ctx,
          [recipient.id],
          "mention",
          `${user.name} mentioned you in messages`,
          "Open Messages to read the conversation.",
        );
    }
  },
});

export const change = mutation({
  args: {
    id: v.string(),
    operation: v.union(
      v.literal("edit"),
      v.literal("pin"),
      v.literal("react"),
      v.literal("delete"),
    ),
    value: v.optional(v.string()),
  },
  handler: async (ctx, { id, operation, value }) => {
    const user = await requireUser(ctx);
    const row = await byId(ctx, "messages", id);
    if (!row) return fail("Message unavailable.");
    await requireMember(ctx, row.channelId, user.id);
    if (row.system) return fail("System messages cannot be edited.");
    if (operation === "pin") await ctx.db.patch(row._id, { pinned: !row.pinned });
    else if (operation === "react") {
      if (!value || !["👍", "✅", "🎉", "👀", "❤️", "🙏", "😄", "🚀"].includes(value))
        return fail("Invalid reaction.");
      const key = [...value].map((symbol) => symbol.codePointAt(0)!.toString(16)).join("-");
      const who = row.reactions[key] ?? [];
      const next = who.includes(user.id) ? who.filter((id) => id !== user.id) : [...who, user.id];
      const reactions = { ...row.reactions, [key]: next };
      if (!next.length) delete reactions[key];
      await ctx.db.patch(row._id, { reactions });
    } else {
      if (row.authorId !== user.id) return fail("Only the author can change a message.");
      if (operation === "edit")
        await ctx.db.patch(row._id, { text: clean(value ?? "", 10000), edited: true });
      else {
        for (const reply of await ctx.db
          .query("messages")
          .withIndex("by_parent", (q) => q.eq("parentId", id))
          .collect())
          await ctx.db.delete(reply._id);
        await ctx.db.delete(row._id);
      }
    }
  },
});
