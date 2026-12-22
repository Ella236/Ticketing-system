# Convex setup for IssuDesk

Follow the repository’s [local development instructions](../README.md#local-development) to create a deployment and grant the first account Owner access.

## Hosted deployment

Run `pnpm exec convex deploy` against the selected Convex project. Run `pnpm exec auth --prod --skip-git-check --web-server-url <frontend-url>` to set up the deployed auth provider. Set `VITE_CONVEX_URL` to the deployment’s Convex client URL and `VITE_CONVEX_SITE_URL` to its HTTP actions URL in the frontend build environment.

Configure these variables on the Convex deployment. Keep server secrets out of the Vite environment.

| Variable | Used for |
| --- | --- |
| `AUTH_INVITE_ONLY=true` | Restricts account creation to pending workspace invitations and the email in `AUTH_BOOTSTRAP_EMAIL`. |
| `AUTH_BOOTSTRAP_EMAIL` | Allows the first account to sign up in invitation-only workspaces. Run `users:bootstrapOwner` as the deployment administrator once that account has signed in. |
| `AUTH_VERIFY_EMAIL=true` | Verifies mailbox ownership before opening a session. Configure email delivery first. |
| `RESEND_API_KEY`, `AUTH_FROM_EMAIL` | Deliver invitations, verification codes, password recovery codes, and incident email. Use a verified sending domain. |
| `ESCALATION_WEBHOOK_URL`, `ESCALATION_WEBHOOK_SECRET` | Deliver SMS and phone escalation requests to an external service. The webhook receives the incident ID, channel, recipients, title, and body. Map recipients to phone numbers in that service. |
| `METRICS_INGEST_SECRET` | Authenticates metrics from server agents. |
| `HEALTHCHECK_INGEST_SECRET` | Authenticates healthcheck pings. Each check also has an individual URL token. |
| `BANKING_INGEST_SECRET` | Authenticates banking detection events. |
| `DEPLOYMENT_INGEST_SECRET` | Authenticates CI deployment events. |

Use a different random secret for each route. Each integration sends `Authorization: Bearer <route-secret>` to the HTTP actions URL. The app records mail and escalation delivery failures in the audit or incident history.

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

## Scheduled jobs

Convex checks missed pings and stale servers each minute, then checks SLA targets and running deployments every five minutes. Incident escalation follows the assigned policy and stops on acknowledgement or resolution. Metrics roll up hourly for the seven-day chart. Retention jobs remove raw samples after two days, rollups after eight days, and pings after 30 days.

## Verification

Run `pnpm typecheck` and `pnpm build`. For a local integration check, use one Reporter and one Agent to verify ticket visibility and internal notes. Create a private channel and check that access changes as membership changes. Upload a file and verify it is available from a second authorized session. Replay an anomaly event and update a CI event with its original external ID to confirm the expected record counts.
