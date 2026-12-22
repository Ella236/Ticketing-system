import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { byId, clean, fail, isoNow, publicFields, requireUser, ticketAccess } from "./access";

type Kind = "mention" | "assignment" | "comment" | "status";
export async function notify(
  ctx: MutationCtx,
  userIds: Iterable<string>,
  kind: Kind,
  title: string,
  body: string,
  ticketId?: string,
) {
  for (const userId of new Set(userIds)) {
    const user = await byId(ctx, "profiles", userId);
    if (!user || user.status !== "Active") continue;
    if (ticketId) {
      const ticket = await byId(ctx, "tickets", ticketId);
      if (!ticket || (user.role === "Reporter" && ticket.reporterId !== userId)) continue;
    }
    await ctx.db.insert("notifications", {
      id: crypto.randomUUID(),
      userId,
      ticketId,
      kind,
      title,
      body,
      time: isoNow(),
      unread: true,
      replies: [],
    });
  }
}
export const mine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const result = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", user.id))
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(publicFields) };
  },
});
export const markRead = mutation({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, { ids }) => {
    const user = await requireUser(ctx);
    for (const id of ids.slice(0, 250)) {
      const item = await byId(ctx, "notifications", id);
      if (item?.userId === user.id && item.unread) await ctx.db.patch(item._id, { unread: false });
    }
  },
});
export const reply = mutation({
  args: { id: v.string(), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const user = await requireUser(ctx);
    const item = await byId(ctx, "notifications", id);
    if (!item || item.userId !== user.id) return fail("Notification unavailable.");
    text = clean(text, 12000);
    const time = isoNow();
    await ctx.db.patch(item._id, {
      unread: false,
      replies: [
        ...item.replies.slice(-99),
        { id: crypto.randomUUID(), authorId: user.id, text, time },
      ],
    });
    if (!item.ticketId) return;
    const ticket = await ticketAccess(ctx, user, item.ticketId);
    await ctx.db.insert("ticketEvents", {
      id: crypto.randomUUID(),
      ticketId: ticket.id,
      authorId: user.id,
      text: `commented: ${text}`,
      at: time,
      kind: "comment",
    });
    if (user.role !== "Reporter" && !ticket.firstReplyAt)
      await ctx.db.patch(ticket._id, { firstReplyAt: Date.now() });
    await notify(
      ctx,
      [ticket.reporterId, ticket.assigneeId ?? "", ...ticket.watchers].filter(
        (id) => id !== user.id,
      ),
      "comment",
      `New comment on ${ticket.id}`,
      text,
      ticket.id,
    );
  },
});
