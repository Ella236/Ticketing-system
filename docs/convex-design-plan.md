# IssuDesk on Convex: backend design plan

Written 22 December 2026 as the original proposal. See [Convex setup](convex-setup.md) for the implemented deployment workflow and HTTP contracts.

## 1. Where we are and what changes

IssuDesk today is a browser-only React app. Every screen works, but all data lives in `localStorage`, sign-in is a local check, and the monitoring pages (servers, healthchecks, banking anomalies, deployments) generate their own data. Nobody else sees what one person does.

Convex replaces that with a shared database, server functions and live updates. The screens stay as they are. What changes is where each screen reads and writes.

| Today | With Convex |
|---|---|
| `useState` + `localStorage` per feature | `useQuery` / `useMutation` against Convex tables |
| Local password hash in the browser | Real accounts and sessions on the server |
| Role checks in the UI only | Role checks inside every server function |
| Chat messages stay in one browser | Messages delivered live to every member |
| Simulated metrics, anomalies, deployments | Real events posted to HTTP endpoints by agents, the core banking system and the CI pipeline |
| Timers running while a tab is open | Cron jobs and scheduled functions on the server |

## 2. Decisions this plan assumes

These are the defaults I have designed around. Each one is cheap to change now and expensive later, so please confirm or correct them before the diagrams.

1. **One workspace.** One institution, one set of data. No `workspaceId` on tables. If IssuDesk will ever serve several institutions from one deployment, say so now: it adds a field and an index to every table.
2. **Auth with Convex Auth, email and password.** Accounts live in the same database as everything else. Alternative: Clerk or the bank's own identity provider (SSO), which is the better choice if staff already have corporate logins.
3. **Convex Cloud.** For a bank, data residency and regulator rules may require a specific region or self-hosting. Convex can be self-hosted, at the cost of running it yourselves. This needs an answer from whoever owns compliance.
4. **Detection runs next to the core banking system, not inside Convex.** Rules such as "trial balance does not net to zero" need the ledger itself. Convex receives the resulting anomaly events, stores them, alerts and tracks them. A few rules that only need the event stream (duplicate attempts, failure rate over a window) can run in Convex.
5. **No raw account numbers or member identities in IssuDesk.** Anomalies carry a transaction reference, branch and amount. Staff follow the reference into the core system. This keeps IssuDesk out of scope for most customer-data controls.

## 3. Architecture

```
Browser (React + Vite)
  └─ ConvexProvider ── live queries, mutations ──┐
                                                 ▼
                                        ┌──────────────────┐
Server agents ── POST /ingest/metrics ─▶│                  │
Batch jobs ───── POST /ping/:token ────▶│      Convex      │── actions ──▶ Email / SMS provider
Core banking ─── POST /ingest/anomaly ─▶│  queries         │
CI pipeline ──── POST /ingest/deploy ──▶│  mutations       │
                                        │  actions         │
                                        │  crons           │
                                        │  file storage    │
                                        └──────────────────┘
```

Four kinds of server function, and what each is for here:

- **Queries** read data and re-run automatically when it changes. Every list, board, chart and badge is a query.
- **Mutations** write data in a transaction. Creating a ticket, posting a message, resolving an anomaly.
- **Actions** call the outside world. Sending email and SMS, nothing else in the first release.
- **HTTP actions** are the public endpoints that outside systems post to. Each checks an API key, then calls an internal mutation.

## 4. Data model

Convex documents get `_id` and `_creationTime` for free. The current `TKT-0013`-style ids stay as a separate human-readable `key` field.

### 4.1 People and access

| Table | Key fields | Indexes |
|---|---|---|
| `users` | name, email, role (`Admin`, `Agent`, `Reporter`), team, color, status (`Active`, `Pending`, `Deactivated`), lastActiveAt | `by_email`, `by_role` |
| auth tables | Provided by Convex Auth (accounts, sessions, verification codes) | library-defined |
| `invites` | email, role, invitedBy, tokenHash, expiresAt, acceptedAt | `by_token`, `by_email` |
| `permissions` | area, role, level (`View`, `Edit`, `Modify`) | `by_area` |
| `apiKeys` | name, scope (`metrics`, `ping`, `anomaly`, `deploy`), keyHash, createdBy, lastUsedAt, revokedAt | `by_hash` |
| `auditLog` | actorId or apiKeyId, action, table, docId, summary, at | `by_doc`, `by_actor` |

`auditLog` is append-only: no function edits or deletes it. A banking product will be asked who changed what.

### 4.2 Tickets

| Table | Key fields | Indexes |
|---|---|---|
| `counters` | name (`ticket`, `anomaly`, `incident`, `deployment`), value | `by_name` |
| `tickets` | key, title, description, category, priority, module, status, reporterId, assigneeId, dueAt, firstResponseDueAt, resolution, holdReason, tags[], watchers[], subtasks[], links[], timeLoggedMin, rating, meta (source, origin, contact, browser, os, screen, timezone, locale, autoFilled[]) | `by_key`, `by_status`, `by_assignee_status`, `by_reporter`, `by_module`, `by_due`; search index on title + description |
| `ticketEvents` | ticketId, authorId, kind (`created`, `status`, `assignment`, `comment`, `note`, `file`), text, internal | `by_ticket` |
| `attachments` | ticketId, storageId, name, size, contentType, uploadedBy | `by_ticket` |
| `favorites` | userId, ticketId | `by_user`, `by_user_ticket` |
| `savedViews` | userId, name, filters | `by_user` |
| `settings` | single document: SLA hours per priority, tags, module list, category list | none |
| `cannedReplies` | title, body | none |
| `rules` | field, value, action, target, enabled, order | `by_order` |
| `articles` | title, body, category, authorId, updatedAt, helpful counts | search index on title + body |
| `notifications` | userId, kind, title, body, ticketId, readAt | `by_user`, `by_user_unread` |

Design notes:

- **History moves out of the ticket.** Today each ticket holds its full history array. A busy ticket would grow without limit and every comment would rewrite the whole document. `ticketEvents` is one row per event, and the conversation view in the drawer reads it by `ticketId`.
- **Subtasks, links, tags and watchers stay inside the ticket.** They are small and always read with it.
- **Ticket numbers come from `counters`.** The create mutation reads and increments the counter in the same transaction, so two people cannot get the same number.
- **Auto-fill moves to the server.** `enrichTicket` (module and category inference, automation rules, least-loaded assignee, starter checklist, SLA dates) becomes part of the `tickets.create` mutation. The browser only supplies what the browser knows: browser, OS, screen, timezone, locale.

### 4.3 Messaging

| Table | Key fields | Indexes |
|---|---|---|
| `channels` | name, topic, kind (`channel`, `dm`), isPrivate, dmKey, createdBy | `by_name`, `by_dmKey` |
| `channelMembers` | channelId, userId, lastReadAt, addedBy | `by_user`, `by_channel`, `by_channel_user` |
| `messages` | channelId, authorId, text, parentId, editedAt, pinned, ticketId, system, mentions[] | `by_channel`, `by_parent`, `by_channel_pinned`; search index on text filtered by channelId |
| `reactions` | messageId, userId, emoji | `by_message`, `by_message_user_emoji` |

Design notes:

- **Membership is its own table.** It answers "which channels am I in" and "who is in this channel" with an index each, it carries the per-person read marker for unread counts, and it is what every message query checks first. A private channel is simply one where the server refuses anyone without a membership row.
- **Inviting to a private channel** is `channels.addMembers`: caller must already be a member, it inserts membership rows and a system message in one transaction.
- **Message lists are paginated**, newest first, so a channel with years of history opens instantly.

### 4.4 Monitoring and incidents

| Table | Key fields | Indexes |
|---|---|---|
| `servers` | name, host, os, specs, agentKeyId, lastSeenAt, state | `by_name` |
| `serverSamples` | serverId, at, cpu, memory, disk, load, net | `by_server_at` |
| `serverRollups` | serverId, bucket (hour), min / avg / max per metric | `by_server_bucket` |
| `alertRules` | serverId or all, metric, threshold, forMin, policyId | `by_server` |
| `healthchecks` | name, token, periodMin, graceMin, policyId, paused, lastPingAt, status | `by_token`, `by_status` |
| `pings` | checkId, at, source | `by_check_at` |
| `incidents` | key, title, detail, severity, source (server, check, anomaly, deployment), sourceId, status, acknowledgedBy, resolvedAt, ticketId, policyId, nextStep, nextStepAt | `by_status`, `by_source` |
| `incidentEvents` | incidentId, at, kind, text, actorId | `by_incident` |
| `policies` | name, steps[] (afterMin, channel, target) | none |
| `rotations` | name, cadence, handoff time, participants[], startAt, timezone | none |
| `overrides` | rotationId, userId, from, to | `by_rotation_from` |

Design notes:

- **Samples are the one high-volume table.** Ten servers reporting every 30 seconds is about 29,000 rows a day. Plan: keep raw samples for 48 hours, roll up to hourly rows for the 7-day chart, and delete old raw rows in a nightly cron. Charts for 1h, 6h and 24h read raw samples; 7d reads rollups.
- **"Who is on call now" stays a pure function** (`onCallAt` already exists) shared between browser and server, so the timeline and the escalation engine can never disagree.

### 4.5 Banking operations

| Table | Key fields | Indexes |
|---|---|---|
| `detectionRules` | code (`dep_fail`, `journal`, ...), name, area, severity, module, description, paused, policyId | `by_code` |
| `anomalies` | key (`ANM-1051`), ruleCode, detectedAt, reference, branch, amount, currency, detail, status (`Open`, `Investigating`, `Resolved`), ownerId, ticketId, resolvedAt, note, externalId | `by_status`, `by_rule_detected`, `by_detected`, `by_external` |
| `anomalyHourly` | bucket (hour), ruleCode, count, criticalCount | `by_bucket` |

Design notes:

- **`externalId` makes ingestion safe to retry.** If the core system posts the same event twice, the second is ignored. For a product whose job includes spotting duplicates, creating duplicates of its own would be embarrassing.
- **`anomalyHourly` feeds the chart and the stat strip** without scanning every anomaly. It is updated in the same mutation that inserts the anomaly.
- **A Critical anomaly opens an incident automatically** and follows the rule's escalation policy. High and Medium only notify.
- **`amount` is stored in minor units as an integer with a `currency` code.** No floating-point money.

### 4.6 Releases

| Table | Key fields | Indexes |
|---|---|---|
| `applications` | slug, name, kind, team | `by_slug` |
| `environments` | name (`Production`, `Staging`, `UAT`), order | none |
| `releases` | applicationId, version, kind, title, notes[], ticketKeys[], authorId, commit | `by_app_version` |
| `deployments` | key (`DEP-343`), applicationId, version, environment, status (`In progress`, `Succeeded`, `Failed`, `Rolled back`), startedAt, finishedAt, byUserId or pipeline name, note, ticketId, rollbackOf, externalId | `by_app_env_started`, `by_status`, `by_external` |
| `liveVersions` | applicationId, environment, deploymentId, version | `by_app_env` |

Design notes:

- **IssuDesk records deployments; it does not perform them.** The Deploy, Promote and Roll back buttons in the current UI are simulations. Two honest options: (a) make the page read-only apart from "Create ticket", fed entirely by the pipeline; (b) have the buttons call the pipeline's API through an action. Option (a) is the first release. Option (b) needs the pipeline's API and a security review, since it puts a production deploy button in a ticketing tool.
- **`liveVersions` is the environment matrix**, one row per application and environment, updated when a deployment succeeds.

## 5. Server functions

One file per area under `convex/`. Names are what the browser calls.

| File | Queries | Mutations | Internal / actions |
|---|---|---|---|
| `users.ts` | `me`, `list` | `updateProfile`, `setRole`, `deactivate`, `invite`, `acceptInvite` | |
| `tickets.ts` | `list` (filters, paginated), `get`, `byKey`, `search`, `stats`, `mine` | `create`, `update`, `setStatus`, `assign`, `comment`, `toggleSubtask`, `link`, `logTime`, `rate`, `bulkUpdate`, `remove` | `enrich`, `applyRules` |
| `files.ts` | `forTicket`, `all` | `generateUploadUrl`, `attach`, `remove` | |
| `chat.ts` | `myChannels`, `messages` (paginated), `thread`, `pins`, `members`, `unreadCounts` | `send`, `edit`, `remove`, `react`, `pin`, `createChannel`, `addMembers`, `removeMember`, `leave`, `markRead`, `openDm`, `messageToTicket` | |
| `notifications.ts` | `mine`, `unreadCount` | `markRead`, `markAllRead` | `push`, `sendEmail` (action), `sendSms` (action) |
| `monitoring.ts` | `servers`, `server`, `samples`, `healthchecks`, `check` | `addServer`, `saveAlertRule`, `saveCheck`, `pauseCheck`, `removeCheck` | `recordSample`, `recordPing`, `evaluateAlerts`, `sweepChecks`, `rollupSamples`, `pruneSamples` |
| `incidents.ts` | `list`, `get` | `acknowledge`, `resolve`, `createTicket` | `open`, `escalate` |
| `oncall.ts` | `rotations`, `schedule`, `onCallNow`, `policies` | `saveRotation`, `removeRotation`, `addOverride`, `removeOverride`, `savePolicy` | |
| `banking.ts` | `overview`, `anomalies` (filters, paginated), `anomaly`, `rules`, `hourly` | `investigate`, `resolve`, `reopen`, `createTicket`, `pauseRule` | `ingest`, `detectDuplicates` |
| `releases.ts` | `matrix`, `deployments` (paginated), `versions`, `stats` | `recordVersion`, `createTicket` | `ingestDeployment` |
| `settings.ts` | `get`, `permissions`, `cannedReplies`, `rules` | `saveSla`, `saveTags`, `saveRule`, `saveReply`, `savePermission` | |
| `knowledge.ts` | `list`, `get`, `search` | `save`, `remove`, `vote` | |
| `http.ts` | | | routes in section 7 |
| `crons.ts` | | | jobs in section 8 |

## 6. Authentication and authorization

- Sign in, sign up, password reset and sessions come from Convex Auth. The existing sign-in screen keeps its design and calls the library instead of the local check. The demo-account list is removed outside development.
- **Every public function starts with one of three helpers:** `requireUser(ctx)`, `requireRole(ctx, "Agent")`, `requireMember(ctx, channelId)`. The UI hiding a button is a convenience; the helper is the control.
- Role rules, matching what the UI already does:

| Capability | Reporter | Agent | Admin |
|---|---|---|---|
| Create tickets, comment on own, read knowledge base | yes | yes | yes |
| See all tickets, assign, change status, internal notes | own tickets only | yes | yes |
| Messaging in channels they belong to | yes | yes | yes |
| Monitoring, incidents, anomalies, releases: view | no | yes | yes |
| Acknowledge and resolve incidents and anomalies | no | yes | yes |
| Settings, rules, permissions, members, API keys | no | no | yes |

- Reporters never receive internal notes: the query filters them out on the server.
- Sensitive actions write to `auditLog` in the same transaction: role changes, permission changes, API key creation, anomaly resolution, ticket deletion.

## 7. Inbound endpoints

All are HTTP actions. Each requires `Authorization: Bearer <key>`, looks up the key's hash in `apiKeys`, checks the scope, then calls one internal mutation.

| Route | Sender | Body | Effect |
|---|---|---|---|
| `POST /ingest/metrics` | Server agent, every 30 to 60 seconds | cpu, memory, disk, load, network | Insert sample, update `lastSeenAt`, evaluate alert rules |
| `POST /ping/:token` | Cron and batch jobs, including end of day | none | Record ping, mark check Up, resolve its incident if one is open |
| `POST /ingest/anomaly` | Core banking detection job | ruleCode, reference, branch, amount, currency, detail, detectedAt, externalId | Insert anomaly, update hourly counts, notify, open incident if Critical |
| `POST /ingest/deployment` | CI pipeline, at start and finish | application, version, environment, status, externalId, commit, actor | Upsert deployment, update live version, open incident if a Production deployment fails |

What must exist outside IssuDesk for these to carry real data: a small agent on each server, one line added to each batch job, a detection job with read access to the core banking database, and two webhook steps in the pipeline. None of that exists yet, and the last two need people from the core banking and DevOps teams.

## 8. Background jobs

| Job | Schedule | What it does |
|---|---|---|
| `sweepChecks` | every minute | Marks healthchecks Late or Down when a ping is overdue; opens an incident on Down |
| `sweepServers` | every minute | Marks servers Stale or Offline when samples stop |
| `sweepSla` | every 5 minutes | Notifies assignee and watchers before a ticket's due time and when it is breached |
| `rollupSamples` | hourly | Writes hourly min, avg, max per server |
| `pruneSamples` | nightly | Deletes raw samples older than 48 hours and pings older than 30 days |
| `stuckDeployments` | every 5 minutes | Flags a deployment still In progress after 30 minutes |

**Escalation is scheduled, not polled.** When an incident opens, the mutation schedules `incidents.escalate` for the first step's delay. That function checks the incident is still unacknowledged, finds who is on call, sends through the step's channel, and schedules the next step. Acknowledging the incident makes the remaining steps do nothing.

## 9. Changes in the browser

1. Add `convex` and wrap the app in the Convex provider with auth.
2. Replace each `useState` + `localStorage` pair with queries and mutations, one feature at a time. `useChat`, `useMonitoring` and `useOperations` already isolate their state behind a hook, so those are swapped inside the hook and the pages do not change.
3. `App.tsx` is about 8,000 lines and holds ticket state at the top. It should be split by feature before or during this work, otherwise every migration step touches the same file.
4. Optimistic updates for the three actions where a delay is felt: sending a message, adding a reaction, changing ticket status.
5. Remove the simulation code and the "Simulated" labels as each page gets a real feed. Until a feed exists, the page should show an empty state that says what needs connecting, not sample data.
6. Seed script (`convex/seed.ts`) for development, so the sample tickets, channels and anomalies still exist locally.

## 10. Build order

Each phase leaves the app working.

| Phase | Scope | Depends on |
|---|---|---|
| 1 | Convex project, schema, auth, users, roles, invites, audit log | Decisions 1 to 3 |
| 2 | Tickets, events, attachments, settings, rules, notifications, saved views, knowledge base | Phase 1 |
| 3 | Messaging: channels, membership, messages, threads, reactions, unread counts | Phase 1 |
| 4 | Healthchecks, incidents, policies, on-call, escalation, email and SMS | Phase 1; a provider for email and SMS |
| 5 | Servers: agent, ingestion, alert rules, rollups | Phase 4; an agent to write |
| 6 | Banking operations: ingestion endpoint, anomalies, rules, incidents on Critical | Phase 4; the detection job from the core banking team |
| 7 | Releases: pipeline webhooks, matrix, versions | Phase 1; pipeline access |

Phases 2 and 3 can run in parallel. Phases 6 and 7 are small on the Convex side; their schedule is set by the outside teams.

## 11. Risks

- **Compliance.** Hosting region, retention periods and audit requirements for an institution's operational data are not decided. This can block launch regardless of the code.
- **Detection ownership.** The value of the banking page depends entirely on a detection job that does not exist and that this team cannot write alone.
- **Metrics volume.** Fine at tens of servers with the rollup plan. At hundreds, a time-series store would be the better home and Convex would keep only state and alerts.
- **Limits.** Convex caps document size (about 1 MB) and how much one transaction reads and writes. The model above avoids unbounded arrays and paginates long lists for that reason. Exact numbers should be checked against the current Convex documentation when the schema is written.
- **Notification delivery.** SMS and phone escalation need a paid provider and a fallback when it fails.

## 12. Open questions

1. One institution or several in one deployment?
2. Email and password, or the bank's single sign-on?
3. Convex Cloud (which region) or self-hosted?
4. Which currency or currencies do amounts use?
5. Should the Releases page stay read-only, or trigger real deployments?
6. Who owns the core banking detection job and the server agent?
7. Which email and SMS provider?
8. How long must tickets, messages, anomalies and audit entries be kept?

## 13. Next

Once the questions in section 12 have answers, the diagrams follow from this document: an entity-relationship diagram from section 4, a system diagram from section 3, and user flows for raising a ticket, the anomaly-to-ticket path, incident escalation, inviting to a private channel, and a deployment failure.
