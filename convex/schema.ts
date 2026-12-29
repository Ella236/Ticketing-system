import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(v.literal("Admin"), v.literal("Agent"), v.literal("Reporter"));
export const team = v.union(
  v.literal("Product"),
  v.literal("Design"),
  v.literal("Engineering"),
  v.literal("Operations"),
);
export const priority = v.union(
  v.literal("Low"),
  v.literal("Medium"),
  v.literal("High"),
  v.literal("Critical"),
);
export const ticketStatus = v.union(
  v.literal("New"),
  v.literal("Assigned"),
  v.literal("In Progress"),
  v.literal("On Hold"),
  v.literal("In Review"),
  v.literal("Resolved"),
  v.literal("Closed"),
);
export const viewStatus = v.union(v.literal("All"), ticketStatus);
export const environment = v.union(v.literal("Production"), v.literal("Staging"), v.literal("UAT"));
export const deploymentStatus = v.union(
  v.literal("In progress"),
  v.literal("Succeeded"),
  v.literal("Failed"),
  v.literal("Rolled back"),
);
export const source = v.union(
  v.literal("Web form"),
  v.literal("Chat"),
  v.literal("Incident"),
  v.literal("Banking monitor"),
  v.literal("Release"),
  v.literal("Core banking"),
);
export const browser = {
  browser: v.string(),
  os: v.string(),
  screen: v.string(),
  timezone: v.string(),
  locale: v.string(),
};
const s = v.string();
const n = v.number();
const b = v.boolean();
const strings = v.array(s);
const opt = v.optional;
const eventKind = v.union(
  v.literal("status"),
  v.literal("comment"),
  v.literal("assignment"),
  v.literal("created"),
  v.literal("file"),
);
const notificationKind = v.union(
  v.literal("mention"),
  v.literal("assignment"),
  v.literal("comment"),
  v.literal("status"),
);
const metric = v.union(v.literal("cpu"), v.literal("memory"), v.literal("disk"));
export const sample = v.object({
  cpu: n,
  cpuUser: n,
  cpuSys: n,
  memory: n,
  memGb: n,
  disk: n,
  load1: n,
  load5: n,
  load15: n,
  read: n,
  write: n,
  down: n,
  up: n,
});
const level = v.union(v.literal("View"), v.literal("Edit"), v.literal("Modify"));
export const rule = v.object({
  id: s,
  field: v.union(v.literal("module"), v.literal("category"), v.literal("priority")),
  value: s,
  action: v.union(v.literal("assign"), v.literal("priority"), v.literal("tag")),
  target: s,
  enabled: b,
});
const keyed = <T extends Record<string, import("convex/values").GenericValidator>>(fields: T) =>
  defineTable({ id: s, ...fields }).index("by_key_id", ["id"]);

export default defineSchema({
  ...authTables,
  profiles: keyed({
    name: s,
    email: s,
    role,
    team,
    color: s,
    status: v.union(v.literal("Active"), v.literal("Pending"), v.literal("Deactivated")),
    lastActive: s,
    owner: opt(b),
  }).index("by_email", ["email"]),
  counters: keyed({ value: n }),
  tickets: keyed({
    title: s,
    description: s,
    category: s,
    priority,
    module: s,
    reporterId: s,
    assigneeId: opt(s),
    createdAt: s,
    dueDate: s,
    status: ticketStatus,
    resolution: opt(s),
    holdReason: opt(s),
    tags: strings,
    subtasks: v.array(v.object({ id: s, text: s, done: b })),
    watchers: strings,
    links: v.array(
      v.object({
        id: s,
        kind: v.union(v.literal("Related to"), v.literal("Blocks"), v.literal("Duplicate of")),
      }),
    ),
    timeLogged: n,
    rating: opt(n),
    meta: v.object({
      ...browser,
      source,
      origin: s,
      contactEmail: s,
      team: s,
      firstResponseDue: s,
      autoFilled: strings,
    }),
    firstReplyAt: opt(n),
    slaWarning: opt(b),
    slaBreached: opt(b),
    responseBreached: opt(b),
    creditUnion: opt(s),
    externalId: opt(s),
    external: opt(
      v.object({
        tenant: s,
        issueId: n,
        callbackPath: opt(s),
        idempotencyKey: s,
        occurrences: opt(n),
      }),
    ),
    updatedAt: opt(s),
  })
    .index("by_reporter", ["reporterId"])
    .index("by_status_due", ["status", "dueDate"])
    .index("by_external", ["externalId"])
    .index("by_credit_union", ["creditUnion"]),
  creditUnions: defineTable({
    code: s,
    name: s,
    tenant: opt(s),
    apiUrl: opt(s),
    active: b,
    keyVersion: n,
    createdAt: n,
    lastSeenAt: opt(n),
    // Where the credit union's own application is opened from here.
    appUrl: opt(s),
  }).index("by_code", ["code"]),
  // A session one of us holds at a credit union. The access token is kept here
  // for the server's own calls and is never part of anything a browser reads.
  cuSessions: defineTable({
    code: s,
    userId: s,
    sessionId: s,
    kind: v.union(v.literal("API"), v.literal("APP")),
    lookOnly: b,
    ticket: opt(s),
    reason: opt(s),
    workingAs: opt(s),
    openedAt: n,
    expiresAt: n,
    endedAt: opt(n),
    token: opt(s),
    tokenExpiresAt: opt(n),
  })
    .index("by_user_code", ["userId", "code"])
    .index("by_code", ["code", "openedAt"]),
  // Every change sent to a credit union from here, with how it was answered.
  cuChanges: defineTable({
    code: s,
    userId: s,
    sessionId: s,
    ticket: s,
    method: s,
    path: s,
    title: opt(s),
    status: n,
    at: n,
  })
    .index("by_code", ["code", "at"])
    .index("by_ticket", ["ticket", "at"]),
  ticketEvents: keyed({
    ticketId: s,
    authorId: s,
    at: s,
    text: s,
    kind: eventKind,
    internal: opt(b),
  }).index("by_ticket", ["ticketId"]),
  attachments: keyed({
    ticketId: s,
    uploadedBy: s,
    storageId: v.id("_storage"),
    name: s,
    size: n,
    type: s,
  })
    .index("by_ticket", ["ticketId"])
    .index("by_storage", ["storageId"]),
  favorites: defineTable({ userId: s, ticketId: s }).index("by_user_ticket", [
    "userId",
    "ticketId",
  ]),
  views: keyed({
    userId: s,
    name: s,
    status: viewStatus,
    priority: s,
    assignee: s,
    module: s,
    tag: s,
  }).index("by_user", ["userId"]),
  settings: keyed({
    sla: v.object({ Low: n, Medium: n, High: n, Critical: n }),
    replies: v.array(v.object({ id: s, title: s, body: s })),
    tags: strings,
    rules: v.array(rule),
  }),
  permissions: keyed({
    grants: v.record(s, v.object({ Owner: level, Admin: level, User: level, Reporter: level })),
  }),
  articles: keyed({
    title: s,
    category: s,
    body: s,
    updatedAt: s,
    authorId: s,
    helpful: n,
    unhelpful: n,
  }),
  votes: defineTable({ articleId: s, userId: s, direction: s }).index("by_article_user", [
    "articleId",
    "userId",
  ]),
  notifications: keyed({
    userId: s,
    ticketId: opt(s),
    kind: notificationKind,
    title: s,
    body: s,
    time: s,
    unread: b,
    replies: v.array(v.object({ id: s, authorId: s, text: s, time: s })),
  }).index("by_user", ["userId"]),
  channels: keyed({
    name: s,
    topic: s,
    kind: v.union(v.literal("channel"), v.literal("dm")),
    isPrivate: b,
    createdBy: s,
    publicDefault: opt(b),
  }).index("by_name", ["name"]),
  channelMembers: defineTable({ channelId: s, userId: s, lastReadAt: n })
    .index("by_channel_user", ["channelId", "userId"])
    .index("by_user", ["userId"]),
  messages: keyed({
    channelId: s,
    authorId: s,
    text: s,
    at: n,
    parentId: opt(s),
    edited: opt(b),
    pinned: opt(b),
    ticketId: opt(s),
    system: opt(b),
    reactions: v.record(s, strings),
  })
    .index("by_channel", ["channelId"])
    .index("by_parent", ["parentId"]),
  servers: keyed({
    name: s,
    os: s,
    arch: s,
    agent: s,
    group: s,
    cores: n,
    memGb: n,
    diskGb: n,
    policyId: s,
    state: v.union(v.literal("stale"), v.literal("offline"), v.literal("online")),
    lastSeenAt: opt(n),
    downSince: opt(n),
    bootAt: opt(n),
    metrics: opt(sample),
    registeredAt: opt(n),
  }),
  serverSamples: defineTable({ serverId: s, at: n, metrics: sample })
    .index("by_server_at", ["serverId", "at"])
    .index("by_at", ["at"]),
  serverRollups: defineTable({ serverId: s, at: n, metrics: sample })
    .index("by_server_at", ["serverId", "at"])
    .index("by_at", ["at"]),
  rules: keyed({ serverId: s, metric, threshold: n, minutes: n, enabled: b }),
  policies: keyed({
    name: s,
    steps: v.array(
      v.object({
        id: s,
        afterMin: n,
        channel: v.union(
          v.literal("In-app"),
          v.literal("Email"),
          v.literal("SMS"),
          v.literal("Phone call"),
          v.literal("Chat"),
        ),
        target: s,
      }),
    ),
  }),
  rotations: keyed({
    name: s,
    timezone: s,
    participants: strings,
    cadence: v.union(
      v.literal("daily"),
      v.literal("weekly"),
      v.literal("monthly"),
      v.literal("custom"),
    ),
    customDays: n,
    startsAt: n,
    atOnce: n,
    restrict: v.union(v.null(), v.object({ from: s, to: s })),
  }),
  overrides: keyed({ userId: s, from: n, to: n }),
  checks: keyed({
    name: s,
    periodMin: n,
    graceMin: n,
    token: s,
    createdAt: n,
    lastPingAt: opt(n),
    paused: b,
    policyId: s,
  }).index("by_token", ["token"]),
  pings: defineTable({
    checkId: s,
    at: n,
    source: v.union(v.literal("Manual"), v.literal("External")),
  })
    .index("by_check", ["checkId"])
    .index("by_at", ["at"]),
  incidents: keyed({
    key: s,
    serverId: s,
    policyId: opt(s),
    kind: v.union(
      v.literal("offline"),
      v.literal("threshold"),
      v.literal("healthcheck"),
      v.literal("anomaly"),
      v.literal("deployment"),
    ),
    title: s,
    detail: s,
    openedAt: n,
    status: v.union(v.literal("open"), v.literal("acknowledged"), v.literal("resolved")),
    acknowledgedAt: opt(n),
    resolvedAt: opt(n),
    conditionClearedAt: opt(n),
    ticketId: opt(s),
    events: v.array(v.object({ at: n, text: s })),
  }).index("by_key", ["key"]),
  pausedRules: keyed({}),
  anomalyHourly: defineTable({ bucket: n, count: n, critical: n }).index("by_bucket", ["bucket"]),
  anomalies: keyed({
    checkId: s,
    at: n,
    reference: s,
    branch: s,
    amountMinor: opt(n),
    currency: opt(s),
    detail: s,
    status: v.union(v.literal("Open"), v.literal("Investigating"), v.literal("Resolved")),
    ownerId: opt(s),
    ticketId: opt(s),
    resolvedAt: opt(n),
    note: opt(s),
    externalId: s,
  })
    .index("by_external", ["externalId"])
    .index("by_detected", ["at"]),
  releases: keyed({
    appId: s,
    version: s,
    kind: v.union(v.literal("Major"), v.literal("Minor"), v.literal("Patch"), v.literal("Hotfix")),
    title: s,
    notes: strings,
    tickets: strings,
    createdAt: n,
    authorId: s,
  }).index("by_app_version", ["appId", "version"]),
  deployments: keyed({
    appId: s,
    version: s,
    env: environment,
    status: deploymentStatus,
    by: s,
    startedAt: n,
    durationSec: opt(n),
    note: opt(s),
    ticketId: opt(s),
    externalId: s,
  })
    .index("by_external", ["externalId"])
    .index("by_status_started", ["status", "startedAt"])
    .index("by_environment", ["appId", "env", "status", "startedAt"])
    .index("by_started", ["startedAt"]),
  // The second sign-in step of one person: the seeds their authenticator key and
  // recovery codes are worked out from (shared/twoStep.ts), never those themselves.
  // No `seed` means it is not set up yet.
  twoStep: defineTable({
    userId: s,
    seed: opt(s),
    since: opt(n),
    lastStep: n,
    recoverySeed: opt(s),
    recoveryUsed: v.array(n),
    wrong: n,
    lockedUntil: opt(n),
    pending: opt(v.object({ seed: s, sessionId: v.id("authSessions") })),
  }).index("by_user", ["userId"]),
  // The sessions that entered a code.
  twoStepPasses: defineTable({ sessionId: v.id("authSessions"), userId: s, at: n })
    .index("by_session", ["sessionId"])
    .index("by_user", ["userId"]),
  auditLog: defineTable({ actor: s, action: s, area: s, target: s, at: n }).index("by_target", [
    "area",
    "target",
  ]),
});
