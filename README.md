# IssuDesk — Support Ticketing System

A modern support ticketing and operations workspace built with **React 19**, **TypeScript**, **Vite 8**, **Tailwind CSS v4**, **Hugeicons**, and **Convex**. Designed for managing internal support requests across core banking and enterprise modules from intake to resolution.

## Features

- **Home Dashboard**: Personal daily workspace with **My tasks** (`Upcoming`, `Overdue`, `Completed`), **Upcoming deadlines**, **Tickets progress**, **Recent activity**, and quick actions for **Invite member**, **New ticket**, and **New task**.
- **Workspace Overview**: Operational analytics view with time-range filtering, SLA compliance and resolution KPIs, **Tickets by stage**, **Team workload**, **Top areas / modules**, and **Needs attention** triage table.
- **All Tickets, My Tickets & Favorites**: Searchable, filterable ticket views with both **List** and drag-and-drop **Board (Kanban)** layouts across 7 workflow stages (`New`, `Assigned`, `In Progress`, `On Hold`, `In Review`, `Resolved`, `Closed`).
- **22 Core Area / Module Categories**: Includes `Member`, `Member Approval`, `SMS Management`, `Mobile Banking`, `General Ledger`, `Transaction`, `Approval Center`, `Till Management`, `Vault Management`, `Loan`, `Protection Scheme`, `Time Deposit`, `Shares`, `Savings`, `Fees and Commission`, `Deductions`, `Limit Management`, `Audit Trail`, `User Management`, `Settings`, and `Assets and Depreciation`.
- **Ticket Detail Drawer**: Full workflow stepper, status/priority/assignee/due-date controls, hold reasons, resolution summaries, public comments & internal notes, activity timeline, and viewable file attachments.
- **Notifications & Connected Inbox**: Unread badge sync between the header, sidebar, **Notifications**, and **Inbox** with category tabs (`All`, `Mentions`, `Assignments`, `Comments`), inline conversation replies synced to ticket history, and direct ticket links.
- **Files & Attachment Previewer**: Filterable attachment library (`All`, `Images`, `Documents`, `Spreadsheets`) with a built-in preview modal for images, CSV tables, PDFs, and text documents, plus file downloads.
- **Formal Operations & Individual Reports**: Printable/exportable (PDF & CSV) **Support Operations & SLA Performance Report** with an **Executive Summary** (including pending, open, overdue, and resolved counts), status/priority distributions, module breakdowns, and drill-down **Individual Performance Reports** showing each member's resolved issues, progress, and logged actions.
- **Users, Roles & Permissions**: Member management (`Owner`, `Admin`, `User`, `Reporter`), invite modal, account deactivation/reactivation, and an interactive **Access & Permissions Matrix** (`View`, `Edit`, `Modify`).
- **Calendar, Timeline & Activity**: Monthly/weekly ticket deadline calendar, interactive drag-to-reschedule timeline, and workspace-wide activity feed.
- **Theme & Appearance**: `Light`, `Dark`, and `System` modes with selectable accent colors (`Blue`, `Indigo`, `Emerald`, `Violet`, `Rose`).

## Tech Stack

- **Frontend**: React 19, TypeScript 5.7
- **Build & Tooling**: Vite 8, `@tailwindcss/vite` (Tailwind CSS v4), `oxfmt`
- **Backend**: Convex database, functions, storage, scheduled jobs, and Convex Auth
- **Icons**: Hugeicons

## Getting Started

### Prerequisites

- **Node.js** 22+
- **npm** or **pnpm** 10+

### Local development

1. Run `pnpm install`.
2. Run `pnpm dev:backend`. Choose a local deployment for local development or connect your Convex project. The CLI populates `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL` in `.env.local`.
3. With Convex running, run `pnpm exec auth --skip-git-check --web-server-url http://localhost:8443` to configure the auth signing keys and site URL.
4. Set the secret of the second sign-in step: `openssl rand -hex 32 | pnpm exec convex env set TWO_STEP_SECRET`. Nobody can sign in without it.
5. Open the Vite preview. Run `pnpm dev` if Vite is stopped. Create an account, set up two-step sign-in with an authenticator app, and the workspace profile is made.
6. From the deployment administrator’s terminal, run the command below to grant the first account the Owner role.

```sh
pnpm exec convex run users:bootstrapOwner '{"email":"your-work-email@example.com"}'
```

The workspace opens with an empty database and two default chat channels. Newly created accounts start as Reporters. The Owner can grant Admin or Agent access from Members. Existing demo data in browser storage requires a separate import.

See [Convex deployment and integrations](docs/convex-setup.md) for deployment settings, email configuration, and webhook payloads.

### Build & Preview

```bash
# Build for production
npm run build

# Preview production build
npm run preview

# Type-check the browser and backend
pnpm typecheck

# Format code
pnpm format
```

## Project Structure

```text
├── index.html          # HTML shell
├── package.json        # Dependencies and scripts
├── vite.config.ts      # Vite + Tailwind v4 configuration
├── tsconfig.json       # TypeScript configuration
├── public/             # Static public assets
├── convex/             # Schema, authentication, workflows, HTTP routes, and jobs
├── shared/             # Ticket defaults, permissions, and on-call schedules
└── src/
    ├── main.tsx        # React entrypoint
    ├── App.tsx         # Application views, state, and components
    └── index.css       # Global styles, theme variables, and responsive rules
```
