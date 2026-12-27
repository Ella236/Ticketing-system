import { sameValue } from "../shared/equality";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import {
  audit,
  byId,
  clean,
  fail,
  isoNow,
  nextNumber,
  publicFields,
  requireMember,
  requirePermission,
  requireUser,
  ticketAccess,
  type Profile,
} from "./access";
import { browser, priority, source } from "./schema";
import {
  DEFAULT_SETTINGS,
  RESPONSE_HOURS,
  STARTER_STEPS,
  inferFromText,
} from "../shared/ticketDefaults";
import { notify } from "./notifications";

async function display(ctx: QueryCtx, row: Doc<"tickets">, user: Profile) {
  const [events, files, favorite] = await Promise.all([
    ctx.db
      .query("ticketEvents")
      .withIndex("by_ticket", (q) => q.eq("ticketId", row.id))
      .order("desc")
      .take(100),
    ctx.db
      .query("attachments")
      .withIndex("by_ticket", (q) => q.eq("ticketId", row.id))
      .collect(),
    ctx.db
      .query("favorites")
      .withIndex("by_user_ticket", (q) => q.eq("userId", user.id).eq("ticketId", row.id))
      .unique(),
  ]);
  return {
    ...publicFields(row),
    favorite: !!favorite,
    attachments: files.map((file) => file.name),
    files: files.map(({ id, name, size, type }) => ({ id, name, size, type })),
    history: events
      .reverse()
      .filter((event) => user.role !== "Reporter" || !event.internal)
      .map(({ id, text, authorId, at, kind, internal }) => ({
        id,
        text,
        authorId,
        at,
        kind,
        internal,
      })),
  };
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireUser(ctx);
    const tickets =
      user.role === "Reporter"
        ? ctx.db.query("tickets").withIndex("by_reporter", (q) => q.eq("reporterId", user.id))
        : ctx.db.query("tickets");
    const result = await tickets.order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(result.page.map((row) => display(ctx, row, user))),
    };
  },
});

export const history = query({
  args: { id: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { id, paginationOpts }) => {
    const user = await requireUser(ctx);
    await ticketAccess(ctx, user, id);
    const events = ctx.db.query("ticketEvents").withIndex("by_ticket", (q) => q.eq("ticketId", id));
    const visible =
      user.role === "Reporter" ? events.filter((q) => q.neq(q.field("internal"), true)) : events;
    const result = await visible.order("desc").paginate(paginationOpts);
    return { ...result, page: result.page.map(publicFields) };
  },
});

type TicketSettings = Pick<Doc<"settings">, "sla" | "rules"> | typeof DEFAULT_SETTINGS;
type TicketMeta = Doc<"tickets">["meta"];

// Everything a new ticket shares, whoever raises it: automation rules, the
// least-loaded agent, the number, the targets, the checklist and the first event.
export async function insertTicket(
  ctx: MutationCtx,
  input: {
    reporter: Pick<Profile, "id" | "email" | "team">;
    title: string;
    description: string;
    category: string;
    module: string;
    priority: Doc<"tickets">["priority"];
    tags: Set<string>;
    assigneeId?: string;
    defaults: TicketSettings;
    steps?: string[];
    watchers: string[];
    context: Pick<TicketMeta, "browser" | "os" | "screen" | "timezone" | "locale">;
    source: TicketMeta["source"];
    origin: string;
    autoFilled: string[];
    event: string;
    extra?: Pick<Doc<"tickets">, "creditUnion" | "externalId" | "external">;
  },
) {
  const { reporter, title, description, category, module, tags, defaults } = input;
  let severity = input.priority;
  let assigneeId = input.assigneeId;
  const people = (await ctx.db.query("profiles").collect()).filter(
    (person) => person.status === "Active" && person.role !== "Reporter",
  );
  if (assigneeId && !people.some((person) => person.id === assigneeId))
    return fail("Select an active staff member.");
  for (const rule of defaults.rules) {
    if (!rule.enabled || rule.value !== { category, module, priority: severity }[rule.field])
      continue;
    if (rule.action === "tag") tags.add(rule.target);
    else if (
      rule.action === "assign" &&
      !assigneeId &&
      people.some((person) => person.id === rule.target)
    )
      assigneeId = rule.target;
    else if (
      rule.action === "priority" &&
      ["Low", "Medium", "High", "Critical"].includes(rule.target)
    ) {
      severity = rule.target as typeof severity;
    }
  }
  if (!assigneeId) {
    const loads = new Map<string, number>();
    for (const status of ["New", "Assigned", "In Progress", "On Hold", "In Review"] as const) {
      for (const row of await ctx.db
        .query("tickets")
        .withIndex("by_status_due", (q) => q.eq("status", status))
        .collect())
        if (row.assigneeId) loads.set(row.assigneeId, (loads.get(row.assigneeId) ?? 0) + 1);
    }
    assigneeId = people
      .filter((person) => person.role === "Agent" && person.id !== reporter.id)
      .sort((a, b) => (loads.get(a.id) ?? 0) - (loads.get(b.id) ?? 0))[0]?.id;
  }
  const at = Date.now();
  const id = `TKT-${String(await nextNumber(ctx, "ticket")).padStart(4, "0")}`;
  const subtasks = (input.steps ?? STARTER_STEPS[category] ?? STARTER_STEPS.Other).map((text) => ({
    id: crypto.randomUUID(),
    text,
    done: false,
  }));
  const status: Doc<"tickets">["status"] = assigneeId ? "Assigned" : "New";
  await ctx.db.insert("tickets", {
    id,
    title,
    description,
    category,
    priority: severity,
    module,
    reporterId: reporter.id,
    assigneeId,
    createdAt: isoNow(),
    dueDate: new Date(at + defaults.sla[severity] * 86400000).toISOString(),
    status,
    tags: [...tags].slice(0, 50),
    watchers: input.watchers,
    subtasks,
    links: [],
    timeLogged: 0,
    meta: {
      ...input.context,
      source: input.source,
      origin: input.origin,
      contactEmail: reporter.email,
      team: reporter.team,
      firstResponseDue: new Date(at + RESPONSE_HOURS[severity] * 3600000).toISOString(),
      autoFilled: [...input.autoFilled, ...(assigneeId ? ["Assignee"] : [])],
    },
    ...input.extra,
  });
  await addEvent(ctx, id, reporter.id, "created", input.event);
  return { id, assigneeId, at, status, priority: severity, people };
}

export const create = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    category: v.string(),
    priority,
    module: v.string(),
    assigneeId: v.optional(v.string()),
    tags: v.array(v.string()),
    source,
    origin: v.string(),
    context: v.object(browser),
    infer: v.boolean(),
    duplicateFrom: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await requirePermission(ctx, user, "tickets", "Edit");
    const title = clean(args.title, 200);
    const description = clean(args.description, 16000);
    const origin = clean(args.origin, 200);
    const duplicate = args.duplicateFrom ? await ticketAccess(ctx, user, args.duplicateFrom) : null;
    if (duplicate && user.role !== "Admin") return fail("Only an admin can duplicate a ticket.");
    const incident = args.source === "Incident" ? await byId(ctx, "incidents", origin) : null;
    const anomaly = args.source === "Banking monitor" ? await byId(ctx, "anomalies", origin) : null;
    const deployment = args.source === "Release" ? await byId(ctx, "deployments", origin) : null;
    const message = args.source === "Chat" ? await byId(ctx, "messages", origin) : null;
    if (args.source === "Chat") {
      if (!message || message.system) return fail("Message unavailable.");
      await requireMember(ctx, message.channelId, user.id);
    } else if (
      args.source !== "Web form" &&
      (user.role === "Reporter" || !(incident || anomaly || deployment))
    ) {
      return fail("The source of this ticket is unavailable.");
    }
    const originRow = incident ?? anomaly ?? deployment ?? message;
    if (originRow?.ticketId && (await byId(ctx, "tickets", originRow.ticketId))) {
      await ticketAccess(ctx, user, originRow.ticketId);
      return originRow.ticketId;
    }
    const defaults = (await byId(ctx, "settings", "workspace")) ?? DEFAULT_SETTINGS;
    const guess = inferFromText(`${title} ${description}`, defaults.tags);
    const category = clean((args.infer && guess.category) || args.category, 80);
    const module = clean((args.infer && guess.module) || args.module, 80);
    const severity = (args.infer && guess.priority) || args.priority;
    const tags = new Set([...args.tags.map((tag) => clean(tag, 50)), ...guess.tags]);
    const { id, assigneeId, at } = await insertTicket(ctx, {
      reporter: user,
      title,
      description,
      category,
      module,
      priority: severity,
      tags,
      assigneeId: user.role === "Reporter" ? undefined : args.assigneeId,
      defaults,
      steps: duplicate?.subtasks.map((item) => item.text),
      watchers: [user.id],
      context: args.context,
      source: args.source,
      origin,
      autoFilled: [
        "Contact",
        "Environment",
        "Response target",
        "Due date",
        "Checklist",
        "Watchers",
      ],
      event: duplicate ? `duplicated this ticket from ${duplicate.id}` : "created this ticket",
    });
    if (duplicate) {
      const files = await ctx.db
        .query("attachments")
        .withIndex("by_ticket", (q) => q.eq("ticketId", duplicate.id))
        .collect();
      for (const { storageId, name, size, type } of files) {
        await ctx.db.insert("attachments", {
          id: crypto.randomUUID(),
          ticketId: id,
          uploadedBy: user.id,
          storageId,
          name,
          size,
          type,
        });
      }
    }
    if (incident)
      await ctx.db.patch(incident._id, {
        ticketId: id,
        events: [...incident.events, { at, text: `Ticket ${id} created` }],
      });
    if (anomaly)
      await ctx.db.patch(anomaly._id, {
        ticketId: id,
        ...(anomaly.status === "Open"
          ? { status: "Investigating", ownerId: anomaly.ownerId ?? user.id }
          : {}),
      });
    if (deployment) await ctx.db.patch(deployment._id, { ticketId: id });
    if (message) {
      await ctx.db.patch(message._id, { ticketId: id });
      await ctx.db.insert("messages", {
        id: crypto.randomUUID(),
        authorId: user.id,
        channelId: message.channelId,
        at,
        parentId: message.parentId ?? message.id,
        text: `Opened ${id} from this message.`,
        system: true,
        reactions: {},
      });
    }
    await notify(
      ctx,
      [user.id, ...(assigneeId ? [assigneeId] : [])],
      "assignment",
      `New ticket ${id}`,
      title,
      id,
    );
    return id;
  },
});

async function addEvent(
  ctx: MutationCtx,
  ticketId: string,
  authorId: string,
  kind: Doc<"ticketEvents">["kind"],
  text: string,
  internal?: boolean,
  id: string = crypto.randomUUID(),
) {
  await ctx.db.insert("ticketEvents", {
    id,
    ticketId,
    authorId,
    kind,
    text,
    at: isoNow(),
    internal,
  });
}

const values = v.record(v.string(), v.any());
const entry = v.object({
  id: v.string(),
  before: values,
  after: values,
  events: v.array(
    v.object({
      id: v.string(),
      text: v.string(),
      kind: v.string(),
      internal: v.optional(v.boolean()),
    }),
  ),
  remove: v.boolean(),
});
const staffFields = new Set([
  "title",
  "description",
  "category",
  "priority",
  "module",
  "assigneeId",
  "dueDate",
  "status",
  "resolution",
  "holdReason",
  "tags",
  "subtasks",
  "links",
  "timeLogged",
]);
export const change = mutation({
  args: { changes: v.array(entry) },
  handler: async (ctx, { changes }) => {
    const user = await requireUser(ctx);
    if (changes.length > 100) return fail("Select at most 100 tickets.");
    for (const edit of changes) {
      const row = await ticketAccess(ctx, user, edit.id);
      if (edit.remove) {
        if (user.role !== "Admin") return fail("Only an admin can delete tickets.");
        await requirePermission(ctx, user, "tickets", "Modify");
        for (const file of await ctx.db
          .query("attachments")
          .withIndex("by_ticket", (q) => q.eq("ticketId", row.id))
          .collect()) {
          await ctx.db.delete(file._id);
          const reference = await ctx.db
            .query("attachments")
            .withIndex("by_storage", (q) => q.eq("storageId", file.storageId))
            .first();
          if (!reference) await ctx.storage.delete(file.storageId);
        }
        for (const event of await ctx.db
          .query("ticketEvents")
          .withIndex("by_ticket", (q) => q.eq("ticketId", row.id))
          .collect())
          await ctx.db.delete(event._id);
        await ctx.db.delete(row._id);
        await audit(ctx, user.id, "delete", "tickets", row.id);
        continue;
      }
      const patch: Partial<Doc<"tickets">> = {};
      for (const key of Object.keys(edit.after)) {
        const value = edit.after[key];
        if (key === "favorite") {
          const existing = await ctx.db
            .query("favorites")
            .withIndex("by_user_ticket", (q) => q.eq("userId", user.id).eq("ticketId", row.id))
            .unique();
          if (value === true && !existing)
            await ctx.db.insert("favorites", { userId: user.id, ticketId: row.id });
          if (value === false && existing) await ctx.db.delete(existing._id);
        } else if (key === "watchers") {
          if (!Array.isArray(value)) return fail("Invalid watcher list.");
          patch.watchers = [
            ...new Set([
              ...row.watchers.filter((id) => id !== user.id),
              ...(value.includes(user.id) ? [user.id] : []),
            ]),
          ];
        } else if (key === "rating") {
          if (
            row.reporterId !== user.id ||
            !["Resolved", "Closed"].includes(row.status) ||
            !Number.isInteger(value) ||
            value < 1 ||
            value > 5
          )
            return fail("Only the reporter can rate a completed ticket.");
          patch.rating = value;
        } else {
          if (user.role === "Reporter" || !staffFields.has(key))
            return fail("You cannot change this ticket field.");
          await requirePermission(ctx, user, key === "module" ? "modules" : "tickets", "Edit");
          if (!sameValue(row[key as keyof typeof row] ?? null, edit.before[key] ?? null))
            return fail("This ticket changed. Refresh your selection and try again.");
          Object.assign(patch, { [key]: value ?? undefined });
        }
      }
      const next = { ...row, ...patch };
      clean(next.title, 200);
      clean(next.description, 16000);
      if (
        !Number.isFinite(Date.parse(next.dueDate)) ||
        next.timeLogged < 0 ||
        next.tags.length > 50 ||
        next.subtasks.length > 100 ||
        next.links.length > 100
      )
        return fail("Invalid ticket details.");
      if (next.status === "On Hold" && !next.holdReason?.trim())
        return fail("Add a reason before placing a ticket on hold.");
      if ((next.status === "Resolved" || next.status === "Closed") && !next.resolution?.trim())
        return fail("Add a resolution summary.");
      if (patch.assigneeId) {
        const target = await byId(ctx, "profiles", patch.assigneeId);
        if (!target || target.status !== "Active" || target.role === "Reporter")
          return fail("Select an active staff member.");
      }
      if (patch.links)
        for (const link of patch.links) {
          if (link.id === row.id) return fail("A ticket cannot link to itself.");
          await ticketAccess(ctx, user, link.id);
        }
      if (Object.hasOwn(patch, "dueDate"))
        Object.assign(patch, { slaWarning: undefined, slaBreached: undefined });
      const recipients = [next.reporterId, next.assigneeId ?? "", ...next.watchers].filter(
        (id) => id !== user.id,
      );
      for (const event of edit.events.slice(0, 10)) {
        if (await byId(ctx, "ticketEvents", event.id)) continue;
        const text = clean(event.text, 12000);
        const kind = event.kind;
        if (kind === "comment")
          await requirePermission(ctx, user, event.internal ? "notes" : "tickets", "Edit");
        if (user.role === "Reporter" && (event.internal || kind !== "comment")) continue;
        if (kind !== "comment" && kind !== "assignment" && kind !== "status") continue;
        await addEvent(ctx, row.id, user.id, kind, text, !!event.internal, event.id);
        if (kind === "comment" && !event.internal) {
          if (!row.firstReplyAt && user.role !== "Reporter") patch.firstReplyAt = Date.now();
          await notify(ctx, recipients, "comment", `New comment on ${row.id}`, text, row.id);
        }
      }
      const moved = !!patch.status && patch.status !== row.status;
      if (moved) patch.updatedAt = isoNow();
      if (Object.keys(patch).length) await ctx.db.patch(row._id, patch);
      if (patch.status && moved) {
        await audit(ctx, user.id, `status: ${patch.status}`, "tickets", row.id);
        if (row.external && row.creditUnion)
          await ctx.scheduler.runAfter(0, internal.coreBanking.sendStatus, {
            ticketId: row.id,
            status: patch.status,
            attempt: 1,
          });
        await notify(
          ctx,
          recipients,
          "status",
          `${row.id} moved to ${patch.status}`,
          next.title,
          row.id,
        );
      }
      if (patch.assigneeId && patch.assigneeId !== row.assigneeId)
        await notify(
          ctx,
          [patch.assigneeId],
          "assignment",
          `Assigned ${row.id}`,
          next.title,
          row.id,
        );
    }
  },
});

export const attach = internalMutation({
  args: { ticketId: v.string(), storageId: v.id("_storage"), name: v.string() },
  handler: async (ctx, { ticketId, storageId, name }) => {
    const user = await requireUser(ctx);
    await requirePermission(ctx, user, "files", "Edit");
    await ticketAccess(ctx, user, ticketId);
    const file = await ctx.db.system.get("_storage", storageId);
    if (!file || file.size > 10 * 1024 * 1024) return fail("Files must be 10 MB or smaller.");
    const used = await ctx.db
      .query("attachments")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
    if (used) return fail("This upload has already been attached.");
    const existing = await ctx.db
      .query("attachments")
      .withIndex("by_ticket", (q) => q.eq("ticketId", ticketId))
      .collect();
    if (existing.length >= 30) return fail("A ticket supports up to 30 attachments.");
    const id = crypto.randomUUID();
    name = clean(name, 255);
    if (existing.some((item) => item.name === name))
      return fail("A file with this name is already attached.");
    await ctx.db.insert("attachments", {
      id,
      ticketId,
      uploadedBy: user.id,
      storageId,
      name,
      size: file.size,
      type: file.contentType ?? "application/octet-stream",
    });
    await addEvent(ctx, ticketId, user.id, "file", `attached ${name}`);
  },
});

export const fileAccess = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const file = await byId(ctx, "attachments", id);
    if (!file) return fail("Attachment unavailable.");
    await ticketAccess(ctx, user, file.ticketId);
    return { storageId: file.storageId as Id<"_storage">, name: file.name, type: file.type };
  },
});
