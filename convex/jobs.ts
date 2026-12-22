import { internalMutation } from "./_generated/server";
import { notify } from "./notifications";

export const sla = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const threshold = new Date(now + 60 * 60000).toISOString();
    for (const status of ["New", "Assigned", "In Progress", "On Hold", "In Review"] as const) {
      const rows = await ctx.db
        .query("tickets")
        .withIndex("by_status_due", (q) => q.eq("status", status))
        .collect();
      for (const row of rows) {
        const recipients = [row.assigneeId ?? "", ...row.watchers];
        if (
          !row.firstReplyAt &&
          !row.responseBreached &&
          Date.parse(row.meta.firstResponseDue) <= now
        ) {
          await ctx.db.patch(row._id, { responseBreached: true });
          await notify(
            ctx,
            recipients,
            "status",
            `First response overdue · ${row.id}`,
            row.title,
            row.id,
          );
        }
        const overdue = Date.parse(row.dueDate) <= now;
        if (overdue ? !row.slaBreached : row.dueDate <= threshold && !row.slaWarning) {
          await ctx.db.patch(row._id, overdue ? { slaBreached: true } : { slaWarning: true });
          await notify(
            ctx,
            recipients,
            "status",
            `${overdue ? "Overdue" : "Due within an hour"} · ${row.id}`,
            row.title,
            row.id,
          );
        }
      }
    }
  },
});
