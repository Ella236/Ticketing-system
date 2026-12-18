# IssuDesk — Support Ticketing System

A modern support ticketing and operations workspace built with **React 19**, **TypeScript**, **Vite 8**, **Tailwind CSS v4**, and **Lucide Icons**. Designed for managing internal support requests across core banking and enterprise modules from intake to resolution.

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
- **Icons**: `lucide-react`

## Getting Started

### Prerequisites

- **Node.js** 22+
- **npm** or **pnpm** 10+

### Installation & Local Development

```bash
# Install dependencies
npm install

# Start the development server (runs on http://localhost:8443)
npm run dev
```

### Build & Preview

```bash
# Build for production
npm run build

# Preview production build
npm run preview

# Format code
npm run format
```

## Project Structure

```text
├── index.html          # HTML shell
├── package.json        # Dependencies and scripts
├── vite.config.ts      # Vite + Tailwind v4 configuration
├── tsconfig.json       # TypeScript configuration
├── public/             # Static public assets
└── src/
    ├── main.tsx        # React entrypoint
    ├── App.tsx         # Application views, state, and components
    └── index.css       # Global styles, theme variables, and responsive rules
```
