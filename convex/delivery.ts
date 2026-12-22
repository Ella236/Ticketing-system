import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { byId } from "./access";
import { internal } from "./_generated/api";

export const active = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => (await byId(ctx, "incidents", id))?.status === "open",
});

export const log = internalMutation({
  args: { id: v.string(), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const row = await byId(ctx, "incidents", id);
    if (row) await ctx.db.patch(row._id, { events: [...row.events, { at: Date.now(), text }] });
  },
});

export const send = internalAction({
  args: {
    id: v.string(),
    channel: v.string(),
    recipients: v.array(v.object({ id: v.string(), email: v.string() })),
    title: v.string(),
    body: v.string(),
  },
  handler: async (ctx, { id, channel, recipients, title, body }) => {
    if (!(await ctx.runQuery(internal.delivery.active, { id }))) return;
    const email = channel === "Email";
    const url = email ? "https://api.resend.com/emails" : process.env.ESCALATION_WEBHOOK_URL;
    const key = email ? process.env.RESEND_API_KEY : process.env.ESCALATION_WEBHOOK_SECRET;
    const from = process.env.AUTH_FROM_EMAIL;
    const report = (text: string) => ctx.runMutation(internal.delivery.log, { id, text });
    if (!url || !key || (email && !from)) {
      await report(`${channel} delivery unavailable: provider is not configured`);
      return;
    }
    let accepted = false;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(
          email
            ? { from, to: recipients.map((item) => item.email), subject: title, text: body }
            : { incidentId: id, channel, recipients, title, body },
        ),
        signal: AbortSignal.timeout(10000),
      });
      accepted = response.ok;
    } catch {
      // Provider failure is recorded in incident history.
    }
    await report(accepted ? `${channel} accepted by provider` : `${channel} delivery failed`);
  },
});
