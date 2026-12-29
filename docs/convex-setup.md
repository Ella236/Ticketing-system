# Convex setup for IssuDesk

Follow the repository’s [local development instructions](../README.md#local-development) to create a deployment and grant the first account Owner access.

## Hosted deployment

Run `pnpm exec convex deploy` against the selected Convex project. Run `pnpm exec auth --prod --skip-git-check --web-server-url <frontend-url>` to set up the deployed auth provider. Set `VITE_CONVEX_URL` to the deployment’s Convex client URL and `VITE_CONVEX_SITE_URL` to its HTTP actions URL in the frontend build environment.

Configure these variables on the Convex deployment. Keep server secrets out of the Vite environment.

| Variable | Used for |
| --- | --- |
| `AUTH_INVITE_ONLY=true` | Restricts account creation to pending workspace invitations and the email in `AUTH_BOOTSTRAP_EMAIL`. |
| `AUTH_BOOTSTRAP_EMAIL` | Allows the first account to sign up in invitation-only workspaces. Run `users:bootstrapOwner` as the deployment administrator once that account has signed in. |
| `TWO_STEP_SECRET` | What everyone's authenticator key and recovery codes are worked out from. Use 32 random characters or more, and set it **before** deploying: without it nobody can sign in. Changing it makes everyone set up their phone again, with an administrator's help. |
| `AUTH_VERIFY_EMAIL=true` | Verifies mailbox ownership before opening a session. Configure email delivery first. |
| `RESEND_API_KEY`, `AUTH_FROM_EMAIL` | Deliver invitations, verification codes, password recovery codes, and incident email. Use a verified sending domain. |
| `ESCALATION_WEBHOOK_URL`, `ESCALATION_WEBHOOK_SECRET` | Deliver SMS and phone escalation requests to an external service. The webhook receives the incident ID, channel, recipients, title, and body. Map recipients to phone numbers in that service. |
| `METRICS_INGEST_SECRET` | Authenticates metrics from server agents. |
| `HEALTHCHECK_INGEST_SECRET` | Authenticates healthcheck pings. Each check also has an individual URL token. |
| `BANKING_INGEST_SECRET` | Authenticates banking detection events. |
| `DEPLOYMENT_INGEST_SECRET` | Authenticates CI deployment events. |
| `CORE_BANKING_MASTER_SECRET` | Derives the secret of every credit union that sends tickets from core banking. Use 32 random characters or more. Without it every request to `/integrations/core-banking/tickets` is refused. |
| `SITE_URL` | The frontend address. Also used for the ticket link sent back to core banking, which is left out unless the address starts with `https://`. |

Use a different random secret for each route. Each integration sends `Authorization: Bearer <route-secret>` to the HTTP actions URL. The app records mail and escalation delivery failures in the audit or incident history.

## Two-step sign-in

Everyone signs in with a password and then a six-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and so on). There is no way to switch it off for one person.

- **The first time**, IssuDesk shows a picture to scan and then ten recovery codes. Each recovery code replaces the app once.
- **It is enforced on the server.** A session that has only the password reaches nothing: `viewer` in `convex/access.ts` treats it as nobody, and every function goes through it. A test fails if a new public function does not.
- **Staying signed in.** A browser that entered a code is not asked again until it signs out or its session ends after 30 days.
- **Wrong codes.** Five in a row stop every code for that person for 15 minutes. A code works once.
- **A new phone or new recovery codes:** My profile. Both ask for a code first. A new phone signs every other browser out of the second step.
- **A member who lost the phone and the codes:** an administrator opens Members, the member's menu, **Reset two-step sign-in**. The next person to sign in with that password sets it up, so speak to the member first.
- **The owner who lost both**, from the deployment administrator's terminal:

  ```sh
  pnpm exec convex run --prod twoStep:resetByEmail '{"email":"owner@example.com"}'
  ```

The database holds only random seeds. The keys and recovery codes are worked out from them and `TWO_STEP_SECRET` when needed, so a copy of the database gives nobody a code.

**When this is first deployed**, everyone already signed in is asked to set it up on their next request. An older copy of the website cannot show that page, so publish the new website right after the Convex functions.

## HTTP integrations

All routes use POST. JSON routes expect `Content-Type: application/json`.

### Server metrics at `/ingest/metrics`

Register the server in **Servers** and copy its **Server ID** from the detail page. Configure the agent to send a sample every 30–60 seconds.

```json
{
  "serverId": "<server-id>",
  "metrics": {
    "cpu": 34,
    "cpuUser": 24,
    "cpuSys": 10,
    "memory": 50,
    "memGb": 4,
    "disk": 36,
    "load1": 0.9,
    "load5": 0.8,
    "load15": 0.7,
    "read": 12,
    "write": 3,
    "down": 6,
    "up": 1
  },
  "host": {
    "arch": "linux/amd64",
    "agent": "1.0",
    "cores": 4,
    "memGb": 8,
    "diskGb": 100
  }
}
```

CPU, memory, and disk usage are percentages. Disk throughput uses MB/s and network throughput uses Mb/s. Load averages use the host agent’s load units. Host metadata is optional. Set `bootAt` in Unix milliseconds when available.

### Job check-ins at `/ping/<token>`

Copy the URL from **Healthchecks**. Send an empty POST after the scheduled job succeeds. A valid ping returns HTTP 204. Missing pings create incidents after the configured interval and grace period.

### Banking events at `/ingest/anomaly`

Run the detection rules alongside the core banking system. Send transaction references and branch labels in the event payload.

```json
{
  "ruleCode": "journal",
  "externalId": "ledger-check-1098",
  "reference": "TXN-1098",
  "branch": "Head Office",
  "amountMinor": 125000,
  "currency": "GHS",
  "detail": "Journal posting was rejected"
}
```

The catalogue of rule codes is in `shared/operationsCatalog.ts`. Amounts are optional and use integer minor units. An optional `detectedAt` uses Unix milliseconds. Repeated `externalId` values return the original record. Critical detections open an incident. When one exists, the first configured escalation policy is used for critical banking incidents and production deployment failures.

### CI events at `/ingest/deployment`

Send an event when the pipeline starts and again when it completes. Reuse the external ID for updates to the same deployment. Use a separate ID when a rollback pipeline deploys the previous version.

```json
{
  "application": "core",
  "version": "1.4.2",
  "environment": "Production",
  "status": "Succeeded",
  "externalId": "release-pipeline-2093",
  "actor": "github-actions",
  "note": "Smoke tests passed"
}
```

The application catalogue is in `shared/operationsCatalog.ts`. Environments are `Production`, `Staging`, and `UAT`. Statuses are `In progress`, `Succeeded`, `Failed`, and `Rolled back`. The environment matrix shows the latest successful deployment per application and environment. Pipeline execution and promotion stay in CI.

### Tickets from core banking at `/integrations/core-banking/tickets`

Each credit union runs its own core banking deployment. That deployment sends the application errors it captures as tickets and is told when a ticket changes status. This route does not use a bearer secret: every request is signed with the secret of the credit union that sends it.

Set `AUTH_INVITE_ONLY=true` before the first credit union is added. Error traces can carry member names, account numbers and amounts, and without that setting anybody can create an account. IssuDesk was designed to hold no member identities, so treat these tickets as sensitive and keep the member list short.

**Adding a credit union.** Set `CORE_BANKING_MASTER_SECRET` on the Convex deployment. As an admin open **Settings → Integrations** and add the credit union with its CU code (the Credit Union Association's code, stored in capitals and fixed once added), its name, optionally the tenant name its deployment sends, and optionally the `https://` address of its API. Use **Show secret** and enter three things on the credit union's side: `ISSUEDESK_URL` (the intake address shown on that screen) and `ISSUEDESK_SECRET` (the secret) in the server settings, and the CU code in core banking's own settings screen.

The secret is never stored. It is `hex(HMAC-SHA256(key = CORE_BANKING_MASTER_SECRET, message = "<CODE>:<key version>"))`. **Rotate** raises the key version, so the old secret stops working at once. Changing `CORE_BANKING_MASTER_SECRET` replaces every credit union's secret. Each time a secret is shown or replaced is written to the audit log.

**Request.** POST the JSON body with these headers.

| Header | Value |
| --- | --- |
| `X-QSS-Credit-Union` | The CU code. |
| `X-QSS-Timestamp` | Unix time in seconds. Refused when more than 300 seconds from the server's clock. |
| `X-QSS-Signature` | `v1=` followed by the hex HMAC-SHA256 of `<timestamp>.<raw body>` under the credit union's secret. |
| `Idempotency-Key` | Any string of 1 to 200 characters. |
| `X-QSS-Event` | `monitoring.issue` |

```json
{
  "event": "monitoring.issue",
  "version": 1,
  "tenant": "example-cu",
  "project": "QSS",
  "credit_union": { "code": "CU0123", "name": "Example Credit Union" },
  "issue": {
    "id": 40,
    "title": "TypeError: x is not a function",
    "source": "APP",
    "kind": "TypeError",
    "message": "x is not a function",
    "culprit": "openLoan (src/pages/LoansPage.js)",
    "stack": "...",
    "handled": false,
    "status": "OPEN",
    "occurrences": 4,
    "first_seen_at": "2026-12-23T10:30:00+00:00",
    "last_seen_at": "2026-12-23T10:41:00+00:00",
    "first_release": "1.4.0",
    "last_release": "1.4.1",
    "screen": "/loans"
  },
  "requested_by": "kofi",
  "callback_path": "/v1/monitoring/issuedesk/callback"
}
```

`event`, `version`, `tenant`, `issue.id` and `issue.title` are required. The body may hold up to 64,000 characters. `credit_union.code`, when sent, must equal the header. `callback_path` must be a plain path that starts with `/`.

The ticket is a High priority Bug when `handled` is false and Medium otherwise. Its module comes from the first part of `screen`, its tags are `core-banking` and the CU code, and it is assigned and given targets like any other ticket. With no agent to assign, every admin is notified.

**Answers.**

| Status | Meaning |
| --- | --- |
| 201 | A ticket was created. |
| 200 | A ticket for this `issue.id` already exists. Its occurrence count is updated and the same reference is returned. |
| 401 | `{"error":"Not signed as agreed."}` for an unknown or switched-off credit union, an old timestamp, a wrong signature, or a server with no master secret. The reason is in the Convex logs only. |
| 413 | The body is too large. |
| 422 | The body or a header is not as described. The error names the field. |
| 500 | The ticket could not be recorded. Send the request again. |

```json
{ "reference": "TKT-0012", "url": "https://desk.example.org/?ticket=TKT-0012", "status": "New" }
```

`url` is left out when `SITE_URL` is not an `https://` address.

**Status changes sent back.** When the status of such a ticket changes, IssuDesk POSTs to the credit union's API address followed by the `callback_path` it sent. The request carries `X-QSS-Credit-Union`, `X-QSS-Timestamp` and `X-QSS-Signature`, signed the same way with the same secret.

```json
{
  "tenant": "example-cu",
  "issue_id": 40,
  "reference": "TKT-0012",
  "url": "https://desk.example.org/?ticket=TKT-0012",
  "status": "In Progress",
  "resolved": false,
  "release": null
}
```

`resolved` is true for Resolved and Closed. `release` is always null for now. Redirects are not followed. No answer, or HTTP 408, 429 or 5xx, is tried again after 30 seconds, 2 minutes, 10 minutes, 30 minutes and 2 hours (six attempts). Any other answer is final. Nothing is sent when the credit union is switched off or has no API address. Skipped, refused and abandoned callbacks are written to the audit log against the ticket.

## Scheduled jobs

Convex checks missed pings and stale servers each minute, then checks SLA targets and running deployments every five minutes. Incident escalation follows the assigned policy and stops on acknowledgement or resolution. Metrics roll up hourly for the seven-day chart. Retention jobs remove raw samples after two days, rollups after eight days, and pings after 30 days.

## Verification

Run `pnpm typecheck` and `pnpm build`. For a local integration check, use one Reporter and one Agent to verify ticket visibility and internal notes. Create a private channel and check that access changes as membership changes. Upload a file and verify it is available from a second authorized session. Replay an anomaly event and update a CI event with its original external ID to confirm the expected record counts. Run `node --test shared/coreBanking.test.ts` to check the core banking signature, body and module rules.
