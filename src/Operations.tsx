// Release management and banking operations monitoring.
// There is no deployment pipeline or core-banking feed behind this app, so
// deployments and anomalies are generated in the browser. Both pages say so.
import { type LucideIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpenCheck,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  CircleX,
  FlaskConical,
  GitBranch,
  HandCoins,
  Landmark,
  Layers,
  LoaderCircle,
  MoonStar,
  OctagonAlert,
  Package,
  Pause,
  Play,
  Plus,
  Rocket,
  Scale,
  ScrollText,
  Search,
  ShieldCheck,
  Smartphone,
  Table2,
  Ticket as TicketIcon,
  TriangleAlert,
  Undo2,
  X,
  Zap,
} from "lucide-react";
import { Avatar, EmptyState, StatStrip, Tabs, type User } from "./App";
import { Select, confetti, shake, toast } from "./ui";

// ───────────────────────── Shared ─────────────────────────
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const STORE_KEY = "issudesk-operations";

export type OpsTicketRequest = {
  source: "Banking monitor" | "Release";
  origin: string;
  title: string;
  description: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  module: string;
  category: string;
  tags: string[];
};
type TicketRef = { id: string; title: string; status: string };

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
const dateTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const money = (value: number) =>
  value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const duration = (sec: number) => (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`);

// Small seeded generator so the starting data is the same on every first load.
function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function SimNote({ text, title }: { text: string; title: string }) {
  return (
    <span className="demo-note" title={title}>
      <FlaskConical size={13} /> {text}
    </span>
  );
}

function useEscape(onClose: () => void) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && latest.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function TicketLink({
  id,
  tickets,
  onOpen,
}: {
  id: string;
  tickets: TicketRef[];
  onOpen: (id: string) => void;
}) {
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket) return <span className="ops-ticket missing" title="This ticket is not in the workspace">{id}</span>;
  return (
    <button
      type="button"
      className="ops-ticket"
      title={`${ticket.title} · ${ticket.status}`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(id);
      }}
    >
      <TicketIcon size={12} /> {id}
    </button>
  );
}

// ───────────────────────── Banking model ─────────────────────────
type Severity = "Critical" | "High" | "Medium";
type Area = "Transactions" | "Loans and interest" | "Ledger" | "End of day" | "Channels" | "Audit" | "Reconciliation";
type CheckDef = {
  id: string;
  name: string;
  area: Area;
  severity: Severity;
  module: string;
  rule: string;
  prefix: string;
  hasAmount: boolean;
  details: string[];
  weight: number;
};
type AnomalyStatus = "Open" | "Investigating" | "Resolved";
type Anomaly = {
  id: string;
  checkId: string;
  at: number;
  reference: string;
  branch: string;
  amount?: number;
  detail: string;
  status: AnomalyStatus;
  ownerId?: string;
  ticketId?: string;
  resolvedAt?: number;
  note?: string;
};

const AREAS: { id: Area; icon: LucideIcon; steps: string[] }[] = [
  {
    id: "Transactions",
    icon: ArrowLeftRight,
    steps: [
      "Confirm the member's account balance against the transaction log",
      "Check whether the channel retried and a second posting exists",
      "Repost or reverse the entry, then tell the branch",
    ],
  },
  {
    id: "Loans and interest",
    icon: HandCoins,
    steps: [
      "Compare the loan schedule with what was posted to the loan account",
      "Check the disbursement or repayment batch for the failing record",
      "Rerun the posting for the affected accounts only",
    ],
  },
  {
    id: "Ledger",
    icon: BookOpenCheck,
    steps: [
      "Open the journal and total debits and credits by account",
      "Find the missing or one-sided leg and its source module",
      "Post a correcting journal with a second approver",
    ],
  },
  {
    id: "End of day",
    icon: MoonStar,
    steps: [
      "Find the step that stopped and read its error",
      "Fix the blocking record, then resume from that step",
      "Confirm the business date rolled over on every branch",
    ],
  },
  {
    id: "Channels",
    icon: Smartphone,
    steps: [
      "Check that the channel can reach the core banking service",
      "Compare the channel queue with what the core has posted",
      "Replay the queued items once the connection is back",
    ],
  },
  {
    id: "Audit",
    icon: ScrollText,
    steps: [
      "Check the audit store has space and accepts writes",
      "List the actions taken while the log was not written",
      "Backfill the missing entries and record why they are late",
    ],
  },
  {
    id: "Reconciliation",
    icon: Scale,
    steps: [
      "Recount the physical cash with a second officer",
      "Compare the count with the ledger balance for the till or vault",
      "Post the difference to the over and short account and investigate",
    ],
  },
];

const CHECKS: CheckDef[] = [
  {
    id: "dep_fail",
    name: "Failed deposits",
    area: "Transactions",
    severity: "High",
    module: "Transaction",
    rule: "A deposit returns an error, or stays unposted for more than 2 minutes after the teller or channel submits it.",
    prefix: "DEP",
    hasAmount: true,
    details: [
      "Deposit accepted at the counter but not posted to the savings account",
      "Posting timed out after the cash was received",
      "Account was locked by another session while the deposit was posting",
    ],
    weight: 5,
  },
  {
    id: "wd_fail",
    name: "Failed withdrawals",
    area: "Transactions",
    severity: "High",
    module: "Transaction",
    rule: "A withdrawal is debited from the account without a matching cash-out record, or fails after approval.",
    prefix: "WDL",
    hasAmount: true,
    details: [
      "Account debited but the cash-out record was not written",
      "Withdrawal failed after the supervisor approved it",
      "Limit check passed, then the posting was rejected",
    ],
    weight: 4,
  },
  {
    id: "dup_txn",
    name: "Duplicate transaction attempts",
    area: "Transactions",
    severity: "Medium",
    module: "Transaction",
    rule: "The same account, amount and channel are submitted more than once within 60 seconds.",
    prefix: "DUP",
    hasAmount: true,
    details: [
      "Same deposit submitted twice within 12 seconds from one teller session",
      "Mobile transfer retried three times with the same request",
      "Identical withdrawal request received twice from the same device",
    ],
    weight: 5,
  },
  {
    id: "reversal_fail",
    name: "Failed transaction reversals",
    area: "Transactions",
    severity: "High",
    module: "Transaction",
    rule: "A reversal is requested and the original entry is still in place 5 minutes later.",
    prefix: "REV",
    hasAmount: true,
    details: [
      "Reversal approved but the original entry is still posted",
      "Reversal rejected because the business date had closed",
      "Only one leg of the reversal was posted",
    ],
    weight: 2,
  },
  {
    id: "transfer_fail",
    name: "Failed fund transfers",
    area: "Transactions",
    severity: "High",
    module: "Transaction",
    rule: "A transfer debits the sending account without crediting the receiving account.",
    prefix: "TRF",
    hasAmount: true,
    details: [
      "Sender debited, receiving account not credited",
      "Transfer between members stopped at the approval step",
    ],
    weight: 2,
  },
  {
    id: "loan_disb",
    name: "Failed loan disbursements",
    area: "Loans and interest",
    severity: "High",
    module: "Loan",
    rule: "An approved loan is not paid out to the member's account within 10 minutes of the disbursement request.",
    prefix: "LDB",
    hasAmount: true,
    details: [
      "Loan marked as disbursed but the member's account was not credited",
      "Disbursement stopped because the loan account could not be opened",
      "Fees were deducted and the principal was not released",
    ],
    weight: 2,
  },
  {
    id: "loan_repay",
    name: "Loan repayment posting failures",
    area: "Loans and interest",
    severity: "High",
    module: "Loan",
    rule: "A repayment is taken from the member and the loan balance or schedule is not updated.",
    prefix: "LRP",
    hasAmount: true,
    details: [
      "Repayment deducted from savings but not applied to the loan",
      "Instalment posted to principal only, interest portion missing",
      "Standing repayment skipped for a loan that is due",
    ],
    weight: 3,
  },
  {
    id: "interest",
    name: "Interest computation failures",
    area: "Loans and interest",
    severity: "Medium",
    module: "Savings",
    rule: "The interest run skips an account, or the computed interest differs from the product rate by more than 0.01.",
    prefix: "INT",
    hasAmount: true,
    details: [
      "Monthly interest run skipped accounts opened this month",
      "Computed interest does not match the product rate",
      "Interest accrued on a closed account",
    ],
    weight: 2,
  },
  {
    id: "journal",
    name: "Unbalanced journal entries",
    area: "Ledger",
    severity: "Critical",
    module: "General Ledger",
    rule: "Total debits and total credits of a journal differ by any amount.",
    prefix: "JNL",
    hasAmount: true,
    details: [
      "Debits exceed credits on a manual journal",
      "One leg of a system journal is missing",
      "Journal posted with a rounding difference between legs",
    ],
    weight: 2,
  },
  {
    id: "gl_post",
    name: "General ledger posting failures",
    area: "Ledger",
    severity: "Critical",
    module: "General Ledger",
    rule: "A transaction is completed in its module and no ledger entry exists for it after 5 minutes.",
    prefix: "GLP",
    hasAmount: true,
    details: [
      "Transaction completed with no matching ledger entry",
      "Posting rejected because the ledger account is inactive",
      "Fee income not posted for a batch of transactions",
    ],
    weight: 2,
  },
  {
    id: "trial",
    name: "Trial balance discrepancies",
    area: "Ledger",
    severity: "Critical",
    module: "General Ledger",
    rule: "The trial balance does not net to zero, or a control account differs from its sub-ledger total.",
    prefix: "TBL",
    hasAmount: true,
    details: [
      "Trial balance is out by the amount shown",
      "Savings control account differs from the total of member balances",
      "Loan control account differs from the loan sub-ledger",
    ],
    weight: 1,
  },
  {
    id: "suspense",
    name: "Uncleared suspense account items",
    area: "Ledger",
    severity: "Medium",
    module: "General Ledger",
    rule: "An item stays in a suspense account for more than 3 business days.",
    prefix: "SUS",
    hasAmount: true,
    details: ["Item has been in suspense for 5 business days", "Unidentified deposit not yet matched to a member"],
    weight: 1,
  },
  {
    id: "eod",
    name: "End-of-day processing failures",
    area: "End of day",
    severity: "Critical",
    module: "Settings",
    rule: "An end-of-day step fails, or the run has not finished 60 minutes after it started.",
    prefix: "EOD",
    hasAmount: false,
    details: [
      "End of day stopped at the interest accrual step",
      "Business date did not roll over for one branch",
      "End of day blocked by a till that was not closed",
    ],
    weight: 1,
  },
  {
    id: "mobile_sync",
    name: "Mobile banking synchronisation failures",
    area: "Channels",
    severity: "Medium",
    module: "Mobile Banking",
    rule: "A mobile request is not confirmed by the core within 90 seconds, or balances shown in the app differ from the core.",
    prefix: "MOB",
    hasAmount: false,
    details: [
      "App balance differs from the core banking balance",
      "Queued mobile transactions were not sent to the core",
      "Member sees a transfer as pending after it completed",
    ],
    weight: 4,
  },
  {
    id: "sms",
    name: "SMS alert delivery failures",
    area: "Channels",
    severity: "Medium",
    module: "SMS Management",
    rule: "Transaction alerts are not delivered for more than 5% of messages in a 15 minute window.",
    prefix: "SMS",
    hasAmount: false,
    details: ["Transaction alerts not delivered for a batch of members", "One-time passcodes delayed by more than 2 minutes"],
    weight: 2,
  },
  {
    id: "audit",
    name: "Audit log insertion failures",
    area: "Audit",
    severity: "Critical",
    module: "Audit Trail",
    rule: "A change to a member, account or setting completes without an audit log entry.",
    prefix: "AUD",
    hasAmount: false,
    details: [
      "Account limit changed with no audit entry written",
      "Audit entries rejected for a period of 4 minutes",
      "User role changed and the audit record is missing",
    ],
    weight: 1,
  },
  {
    id: "vault",
    name: "Cash and vault reconciliation discrepancies",
    area: "Reconciliation",
    severity: "High",
    module: "Vault Management",
    rule: "The counted cash in a vault differs from its ledger balance at close of business.",
    prefix: "VLT",
    hasAmount: true,
    details: [
      "Vault count is short of the ledger balance",
      "Vault to till transfer recorded on one side only",
      "Vault count is over the ledger balance",
    ],
    weight: 2,
  },
  {
    id: "till",
    name: "Till over and short differences",
    area: "Reconciliation",
    severity: "Medium",
    module: "Till Management",
    rule: "A teller's closing count differs from the till balance by more than the allowed tolerance.",
    prefix: "TIL",
    hasAmount: true,
    details: ["Till closed short of its expected balance", "Till closed over its expected balance"],
    weight: 3,
  },
];
const checkById = (id: string) => CHECKS.find((check) => check.id === id) ?? CHECKS[0];
const areaOf = (id: Area) => AREAS.find((area) => area.id === id) ?? AREAS[0];
const BRANCHES = ["Head Office", "Central Branch", "Northside Branch", "Riverside Branch", "Market Branch", "Mobile channel"];
const SEVERITY_RANK: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2 };

function makeAnomaly(rand: () => number, number: number, at: number, checkId?: string): Anomaly {
  const pool = CHECKS.flatMap((check) => Array<CheckDef>(check.weight).fill(check));
  const check = checkId ? checkById(checkId) : pool[Math.floor(rand() * pool.length)];
  const big = check.area === "Ledger" || check.area === "Reconciliation";
  return {
    id: `ANM-${number}`,
    checkId: check.id,
    at,
    reference: `${check.prefix}-${String(Math.floor(100000 + rand() * 899999))}`,
    branch: check.area === "Channels" ? "Mobile channel" : BRANCHES[Math.floor(rand() * (BRANCHES.length - 1))],
    amount: check.hasAmount ? Math.round((big ? 40 + rand() * 9000 : 20 + rand() * 4200) * 100) / 100 : undefined,
    detail: check.details[Math.floor(rand() * check.details.length)],
    status: "Open",
  };
}

function seedAnomalies(now: number, owners: string[]): Anomaly[] {
  const rand = mulberry(20261222);
  const list: Anomaly[] = [];
  for (let i = 0; i < 58; i += 1) {
    // Roughly half fall in the last 24 hours, the rest across the week before.
    const age = i < 30 ? rand() * DAY : DAY + rand() * 6 * DAY;
    const anomaly = makeAnomaly(rand, 1000 + i, now - age);
    const roll = rand();
    if (age > DAY ? roll < 0.92 : roll < 0.45) {
      anomaly.status = "Resolved";
      anomaly.resolvedAt = Math.min(now - 5 * MIN, anomaly.at + (15 + rand() * 200) * MIN);
      anomaly.ownerId = owners[Math.floor(rand() * owners.length)];
      anomaly.note = "Corrected and confirmed with the branch.";
    } else if (roll < 0.65) {
      anomaly.status = "Investigating";
      anomaly.ownerId = owners[Math.floor(rand() * owners.length)];
    }
    list.push(anomaly);
  }
  return list.sort((a, b) => b.at - a.at).map((item, index, all) => ({ ...item, id: `ANM-${1000 + all.length - index}` }));
}

// ───────────────────────── Release model ─────────────────────────
const ENVS = ["Production", "Staging", "UAT"] as const;
type Env = (typeof ENVS)[number];
type ReleaseKind = "Major" | "Minor" | "Patch" | "Hotfix";
type AppDef = { id: string; name: string; kind: string; team: string };
type Release = {
  id: string;
  appId: string;
  version: string;
  kind: ReleaseKind;
  title: string;
  notes: string[];
  tickets: string[];
  createdAt: number;
  authorId: string;
};
type DeployStatus = "Succeeded" | "Failed" | "In progress" | "Rolled back";
type Deployment = {
  id: string;
  appId: string;
  version: string;
  env: Env;
  status: DeployStatus;
  by: string;
  startedAt: number;
  durationSec?: number;
  finishAt?: number;
  willFail?: boolean;
  note?: string;
  ticketId?: string;
};

const APPS: AppDef[] = [
  { id: "core", name: "Core Banking API", kind: "Service", team: "Platform" },
  { id: "portal", name: "Member Portal", kind: "Web app", team: "Digital" },
  { id: "mobile", name: "Mobile Banking App", kind: "Android and iOS", team: "Digital" },
  { id: "teller", name: "Teller Desktop", kind: "Web app", team: "Branch systems" },
  { id: "reports", name: "Reporting Service", kind: "Service", team: "Data" },
  { id: "sms", name: "SMS Gateway", kind: "Service", team: "Platform" },
];
const appById = (id: string) => APPS.find((app) => app.id === id) ?? APPS[0];
const FAIL_REASONS = [
  "Database migration failed and the release was not started",
  "Health check did not pass within 5 minutes of the new version starting",
  "Smoke tests failed on the login flow",
];

function seedReleases(now: number, users: string[]): { releases: Release[]; deployments: Deployment[] } {
  const rand = mulberry(77);
  const pick = () => users[Math.floor(rand() * users.length)];
  const plan: [string, string, ReleaseKind, string, string[], number][] = [
    ["core", "4.11.0", "Minor", "Loan schedule rework", ["New reducing-balance schedule for loans", "Faster member search"], 34],
    ["core", "4.12.0", "Minor", "Standing orders", ["Standing orders between member accounts", "Fixes TKT-0004 posting delay"], 16],
    ["core", "4.12.1", "Patch", "Ledger posting fix", ["Fix one-sided journals on reversed deposits", "Related to TKT-0002"], 6],
    ["core", "4.13.0", "Minor", "End-of-day resume", ["End of day can resume from the failed step", "Audit entries for limit changes"], 1.2],
    ["portal", "2.7.0", "Minor", "Statements", ["Downloadable account statements"], 22],
    ["portal", "2.8.0", "Minor", "Loan applications", ["Members can apply for a loan online", "Accessibility fixes on forms"], 4],
    ["mobile", "3.4.0", "Minor", "Biometric sign in", ["Fingerprint and face sign in"], 27],
    ["mobile", "3.4.2", "Hotfix", "Balance sync fix", ["Fix balances not refreshing after a transfer"], 9],
    ["mobile", "3.5.0", "Minor", "Transfers redesign", ["New transfer flow", "Saved recipients"], 2],
    ["teller", "5.2.0", "Minor", "Till close checks", ["Blocks till close when counts differ"], 19],
    ["teller", "5.2.1", "Patch", "Receipt printing", ["Fix receipt margins on thermal printers"], 5],
    ["reports", "1.9.0", "Minor", "Trial balance export", ["Trial balance export to spreadsheet"], 12],
    ["reports", "1.10.0", "Minor", "Scheduled reports", ["Reports can be scheduled and emailed"], 3],
    ["sms", "1.3.0", "Minor", "Delivery receipts", ["Delivery receipts stored per message"], 40],
    ["sms", "1.3.1", "Patch", "Retry fix", ["Stop retrying messages to invalid numbers"], 8],
  ];
  const releases: Release[] = plan.map(([appId, version, kind, title, notes, days], index) => ({
    id: `rel-${index}`,
    appId,
    version,
    kind,
    title,
    notes,
    tickets: [...new Set(notes.join(" ").match(/TKT-\d+/g) ?? [])],
    createdAt: now - days * DAY,
    authorId: pick(),
  }));
  const deployments: Omit<Deployment, "id">[] = [];
  const done = (appId: string, version: string, env: Env, daysAgo: number, status: DeployStatus = "Succeeded", note?: string) =>
    deployments.push({
      appId,
      version,
      env,
      status,
      by: pick(),
      startedAt: now - daysAgo * DAY,
      durationSec: Math.round(70 + rand() * 260),
      note,
    });
  // Every release goes UAT → Staging → Production unless noted below.
  const held: Record<string, Env[]> = {
    "core@4.13.0": ["UAT", "Staging"],
    "portal@2.8.0": ["UAT", "Staging"],
    "mobile@3.5.0": ["UAT"],
    "reports@1.10.0": ["UAT", "Staging"],
  };
  releases.forEach((release) => {
    const days = (now - release.createdAt) / DAY;
    const envs = held[`${release.appId}@${release.version}`] ?? ["UAT", "Staging", "Production"];
    envs.forEach((env, step) => done(release.appId, release.version, env, Math.max(0.05, days - 0.3 - step * 0.35)));
  });
  done("reports", "1.10.0", "Production", 0.9, "Failed", FAIL_REASONS[0]);
  done("teller", "5.2.1", "Production", 4.6, "Failed", FAIL_REASONS[1]);
  done("mobile", "3.4.0", "Production", 26.2, "Rolled back", "Rolled back after sign in errors rose");
  return {
    releases: releases.sort((a, b) => b.createdAt - a.createdAt),
    deployments: deployments
      .sort((a, b) => a.startedAt - b.startedAt)
      .map((item, index) => ({ ...item, id: `DEP-${300 + index}` }))
      .reverse(),
  };
}

const cmpVersion = (a: string, b: string) => {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
};

// ───────────────────────── Store ─────────────────────────
type OpsState = {
  anomalies: Anomaly[];
  paused: string[];
  releases: Release[];
  deployments: Deployment[];
};

export function useOperations(memberIds: string[], notify: (title: string, body: string) => void) {
  const [state, setState] = useState<OpsState>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as OpsState | null;
      if (stored?.anomalies && stored.deployments) return stored;
    } catch {
      // Unreadable data is replaced by the starting data below.
    }
    const now = Date.now();
    return { anomalies: seedAnomalies(now, memberIds), paused: [], ...seedReleases(now, memberIds) };
  });
  useEffect(() => localStorage.setItem(STORE_KEY, JSON.stringify(state)), [state]);

  // Deployments in progress finish on their own a few seconds after starting.
  const running = state.deployments.some((item) => item.status === "In progress");
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setState((current) => {
        const due = current.deployments.filter((item) => item.status === "In progress" && (item.finishAt ?? 0) <= now);
        if (!due.length) return current;
        due.forEach((item) => {
          const label = `${appById(item.appId).name} ${item.version} to ${item.env}`;
          if (item.willFail) {
            toast(`Deployment failed: ${label}`, "error");
            notifyRef.current("Deployment failed", `${item.id} · ${label}`);
          } else {
            toast(`Deployed ${label}`);
            if (item.env === "Production") confetti();
          }
        });
        return {
          ...current,
          deployments: current.deployments.map((item) =>
            due.includes(item)
              ? {
                  ...item,
                  status: item.willFail ? "Failed" : "Succeeded",
                  durationSec: Math.round((now - item.startedAt) / 1000),
                  note: item.willFail ? FAIL_REASONS[2] : item.note,
                  finishAt: undefined,
                  willFail: undefined,
                }
              : item,
          ),
        };
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [running]);

  const openAnomalies = state.anomalies.filter((item) => item.status !== "Resolved").length;
  return { state, setState, openAnomalies, notify };
}
export type Operations = ReturnType<typeof useOperations>;

// ───────────────────────── Banking UI ─────────────────────────
const SEVERITY_ICON: Record<Severity, LucideIcon> = { Critical: OctagonAlert, High: TriangleAlert, Medium: CircleAlert };
function SeverityBadge({ severity }: { severity: Severity }) {
  const Icon = SEVERITY_ICON[severity];
  return (
    <span className={`sev sev-${severity.toLowerCase()}`}>
      <Icon size={14} /> {severity}
    </span>
  );
}
function AnomalyState({ status }: { status: AnomalyStatus }) {
  const Icon = status === "Resolved" ? CircleCheck : status === "Investigating" ? Search : CircleAlert;
  return (
    <span className={`mon-state ${status === "Resolved" ? "mon-online" : status === "Investigating" ? "mon-stale" : "mon-offline"}`}>
      <Icon size={14} /> {status}
    </span>
  );
}

type BankTab = "overview" | "anomalies" | "rules";

export function BankingPage({
  ops,
  currentUser,
  members,
  tickets,
  canEdit,
  query,
  onOpenTicket,
  onCreateTicket,
}: {
  ops: Operations;
  currentUser: User;
  members: User[];
  tickets: TicketRef[];
  canEdit: boolean;
  query: string;
  onOpenTicket: (id: string) => void;
  onCreateTicket: (request: OpsTicketRequest) => string;
}) {
  const { state, setState, notify } = ops;
  const [tab, setTab] = useState<BankTab>("overview");
  const [status, setStatus] = useState<AnomalyStatus | "All" | "Active">("Active");
  const [area, setArea] = useState<Area | "">("");
  const [checkId, setCheckId] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const { anomalies } = state;
  const active = anomalies.filter((item) => item.status !== "Resolved");
  const last24 = anomalies.filter((item) => now - item.at < DAY);
  const prev24 = anomalies.filter((item) => now - item.at >= DAY && now - item.at < 2 * DAY);
  const criticalOpen = active.filter((item) => checkById(item.checkId).severity === "Critical");
  const atRisk = active.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const resolved = anomalies.filter((item) => item.resolvedAt);
  const mttr = resolved.length
    ? resolved.reduce((sum, item) => sum + (item.resolvedAt! - item.at), 0) / resolved.length / MIN
    : 0;
  const nameOf = (id?: string) => members.find((user) => user.id === id)?.name ?? "Unassigned";

  const edit = (id: string, change: Partial<Anomaly>) =>
    setState((current) => ({
      ...current,
      anomalies: current.anomalies.map((item) => (item.id === id ? { ...item, ...change } : item)),
    }));
  const simulate = () => {
    const live = CHECKS.filter((check) => !state.paused.includes(check.id));
    if (!live.length) return toast("Every detection rule is paused", "error");
    const rand = Math.random;
    const number = Math.max(1000, ...anomalies.map((item) => Number(item.id.slice(4)))) + 1;
    const pool = live.flatMap((check) => Array<CheckDef>(check.weight).fill(check));
    const anomaly = makeAnomaly(rand, number, Date.now(), pool[Math.floor(rand() * pool.length)].id);
    const check = checkById(anomaly.checkId);
    setState((current) => ({ ...current, anomalies: [anomaly, ...current.anomalies] }));
    setNow(Date.now());
    toast(`${anomaly.id} detected: ${check.name}`, check.severity === "Critical" ? "error" : undefined);
    if (check.severity === "Critical") notify(`Critical anomaly: ${check.name}`, `${anomaly.id} · ${anomaly.branch} · ${anomaly.detail}`);
  };
  const raiseTicket = (anomaly: Anomaly) => {
    const check = checkById(anomaly.checkId);
    const ticketId = onCreateTicket({
      source: "Banking monitor",
      origin: anomaly.id,
      title: `${check.name}: ${anomaly.reference} at ${anomaly.branch}`,
      description: [
        `${anomaly.detail}.`,
        "",
        `Anomaly: ${anomaly.id}`,
        `Reference: ${anomaly.reference}`,
        `Branch or channel: ${anomaly.branch}`,
        ...(anomaly.amount !== undefined ? [`Amount: ${money(anomaly.amount)}`] : []),
        `Detected: ${dateTime(anomaly.at)}`,
        `Rule: ${check.rule}`,
        "",
        "Suggested steps:",
        ...areaOf(check.area).steps.map((step, index) => `${index + 1}. ${step}`),
      ].join("\n"),
      priority: check.severity,
      module: check.module,
      category: "Bug",
      tags: ["banking-ops", check.area.toLowerCase().replace(/ /g, "-")],
    });
    edit(anomaly.id, {
      ticketId,
      status: anomaly.status === "Open" ? "Investigating" : anomaly.status,
      ownerId: anomaly.ownerId ?? currentUser.id,
    });
    toast(`${ticketId} created for ${anomaly.id}`);
  };

  const needle = query.trim().toLowerCase();
  const rows = anomalies
    .filter((item) => (status === "All" ? true : status === "Active" ? item.status !== "Resolved" : item.status === status))
    .filter((item) => !area || checkById(item.checkId).area === area)
    .filter((item) => !checkId || item.checkId === checkId)
    .filter(
      (item) =>
        !needle ||
        `${item.id} ${item.reference} ${item.branch} ${item.detail} ${checkById(item.checkId).name} ${item.ticketId ?? ""}`
          .toLowerCase()
          .includes(needle),
    );
  const open = anomalies.find((item) => item.id === openId);

  // One summary row per detection rule.
  const summary = useMemo(
    () =>
      CHECKS.map((check) => {
        const mine = anomalies.filter((item) => item.checkId === check.id);
        const days = Array.from({ length: 7 }, (_, index) => {
          const from = now - (7 - index) * DAY;
          return mine.filter((item) => item.at >= from && item.at < from + DAY).length;
        });
        return {
          check,
          open: mine.filter((item) => item.status !== "Resolved").length,
          day: mine.filter((item) => now - item.at < DAY).length,
          days,
          last: mine[0]?.at,
        };
      }),
    [anomalies, now],
  );
  const shownSummary = summary.filter(
    (row) => !needle || `${row.check.name} ${row.check.area} ${row.check.module}`.toLowerCase().includes(needle),
  );
  const drill = (id: string) => {
    setCheckId(id);
    setArea("");
    setStatus("All");
    setTab("anomalies");
  };

  return (
    <div className="page ops-page">
      <div className="tabbar">
        <Tabs<BankTab>
          value={tab}
          onChange={setTab}
          items={[
            { id: "overview", label: "Overview", icon: Landmark },
            { id: "anomalies", label: "Anomalies", icon: CircleAlert, count: active.length, danger: criticalOpen.length > 0 },
            { id: "rules", label: "Detection rules", icon: ShieldCheck, count: CHECKS.length },
          ]}
        />
        <div className="tabbar-actions">
          <SimNote
            text="Simulated detections"
            title="No core banking system is connected. These anomalies are generated in your browser."
          />
          {canEdit && (
            <button className="button button-primary" onClick={simulate}>
              <Zap size={15} /> Simulate anomaly
            </button>
          )}
        </div>
      </div>
      <StatStrip
        items={[
          {
            label: "Open anomalies",
            value: active.length,
            hint: `${active.filter((item) => item.status === "Investigating").length} being investigated`,
          },
          {
            label: "Critical open",
            value: criticalOpen.length,
            hint: criticalOpen.length ? "Ledger, end of day or audit" : "Nothing critical is open",
            tone: criticalOpen.length ? "tone-red" : "",
          },
          {
            label: "Detected in 24 hours",
            value: last24.length,
            hint: `${prev24.length} in the 24 hours before`,
          },
          {
            label: "Amount under review",
            value: money(atRisk),
            hint: "Sum of open anomalies with an amount",
          },
          {
            label: "Average time to resolve",
            value: mttr ? (mttr >= 60 ? `${(mttr / 60).toFixed(1)}h` : `${Math.round(mttr)}m`) : "No data",
            hint: `${resolved.length} resolved in the last 7 days`,
          },
        ]}
      />

      {tab === "overview" && (
        <div className="ops-body">
          <div className="ops-charts">
            <HourlyChart anomalies={last24} now={now} />
            <figure className="chart-card">
              <figcaption>
                <span className="chart-title">
                  Open anomalies by area <small>simulated</small>
                </span>
              </figcaption>
              <ul className="area-bars">
                {AREAS.map((item) => {
                  const count = active.filter((anomaly) => checkById(anomaly.checkId).area === item.id).length;
                  const max = Math.max(1, ...AREAS.map((entry) => active.filter((a) => checkById(a.checkId).area === entry.id).length));
                  return (
                    <li key={item.id}>
                      <button
                        onClick={() => {
                          setArea(item.id);
                          setCheckId("");
                          setStatus("Active");
                          setTab("anomalies");
                        }}
                        title={`Show open anomalies in ${item.id}`}
                      >
                        <span>
                          <item.icon size={14} strokeWidth={1.75} /> {item.id}
                        </span>
                        <i>
                          <b style={{ width: `${(count / max) * 100}%` }} />
                        </i>
                        <em>{count}</em>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </figure>
          </div>
          <div className="table-wrap">
            <table className="data-table ops-table">
              <thead>
                <tr>
                  <th>
                    <ShieldCheck size={15} /> Detection rule
                  </th>
                  <th>Area</th>
                  <th>Severity</th>
                  <th className="num">Open</th>
                  <th className="num">24 hours</th>
                  <th>Last 7 days</th>
                  <th>Last detected</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {shownSummary.map(({ check, open: openCount, day, days, last }) => {
                  const paused = state.paused.includes(check.id);
                  const peak = Math.max(1, ...days);
                  return (
                    <tr key={check.id} onClick={() => drill(check.id)}>
                      <td>{check.name}</td>
                      <td className="muted-cell">{check.area}</td>
                      <td>
                        <SeverityBadge severity={check.severity} />
                      </td>
                      <td className="num">{openCount || <span className="muted-cell">0</span>}</td>
                      <td className="num">{day || <span className="muted-cell">0</span>}</td>
                      <td>
                        <span className="spark" title={`${days.join(", ")} per day, oldest first`}>
                          {days.map((count, index) => (
                            <i key={index} style={{ height: `${Math.max(2, (count / peak) * 18)}px` }} className={count ? "" : "zero"} />
                          ))}
                        </span>
                      </td>
                      <td className="muted-cell">{last ? ago(now - last) : "Never"}</td>
                      <td>
                        {paused ? (
                          <span className="mon-state mon-paused">
                            <Pause size={14} /> Paused
                          </span>
                        ) : openCount ? (
                          <span className="mon-state mon-offline">
                            <CircleAlert size={14} /> {openCount} open
                          </span>
                        ) : (
                          <span className="mon-state mon-online">
                            <CircleCheck size={14} /> Clear
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "anomalies" && (
        <>
          <div className="filterbar">
            <div className="segmented-tabs">
              {(["Active", "Open", "Investigating", "Resolved", "All"] as const).map((item) => (
                <button key={item} className={status === item ? "active" : ""} onClick={() => setStatus(item)}>
                  {item}
                </button>
              ))}
            </div>
            <div className="select-control">
              <Select
                value={area}
                aria-label="Area"
                onChange={(event) => {
                  setArea(event.target.value as Area | "");
                  setCheckId("");
                }}
              >
                <option value="">All areas</option>
                {AREAS.map((item) => (
                  <option key={item.id}>{item.id}</option>
                ))}
              </Select>
            </div>
            <div className="select-control">
              <Select value={checkId} aria-label="Detection rule" onChange={(event) => setCheckId(event.target.value)}>
                <option value="">All detection rules</option>
                {CHECKS.filter((check) => !area || check.area === area).map((check) => (
                  <option key={check.id} value={check.id}>
                    {check.name}
                  </option>
                ))}
              </Select>
            </div>
            <span className="result-count">
              {rows.length} {rows.length === 1 ? "anomaly" : "anomalies"}
            </span>
          </div>
          {rows.length ? (
            <div className="table-wrap">
              <table className="data-table ops-table">
                <thead>
                  <tr>
                    <th>Anomaly</th>
                    <th>Detected</th>
                    <th>Reference</th>
                    <th>Branch or channel</th>
                    <th className="num">Amount</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Ticket</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const check = checkById(item.checkId);
                    return (
                      <tr key={item.id} onClick={() => setOpenId(item.id)}>
                        <td className="ops-main">
                          <span>
                            <code>{item.id}</code> {check.name}
                          </span>
                          <small>{item.detail}</small>
                        </td>
                        <td className="muted-cell" title={dateTime(item.at)}>
                          {ago(now - item.at)}
                        </td>
                        <td>
                          <code>{item.reference}</code>
                        </td>
                        <td>{item.branch}</td>
                        <td className="num">{item.amount !== undefined ? money(item.amount) : <span className="muted-cell">n/a</span>}</td>
                        <td>
                          <SeverityBadge severity={check.severity} />
                        </td>
                        <td>
                          <AnomalyState status={item.status} />
                        </td>
                        <td>
                          {item.ticketId ? (
                            <TicketLink id={item.ticketId} tickets={tickets} onOpen={onOpenTicket} />
                          ) : (
                            <span className="muted-cell">None</span>
                          )}
                        </td>
                        <td className="ops-actions">
                          {canEdit && !item.ticketId && item.status !== "Resolved" && (
                            <button
                              className="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                raiseTicket(item);
                              }}
                            >
                              <TicketIcon size={14} /> Create ticket
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title="No anomalies match"
              text={needle ? `Nothing matches “${query.trim()}” with these filters.` : "Nothing has been detected for these filters."}
            />
          )}
        </>
      )}

      {tab === "rules" && (
        <div className="ops-body">
          {AREAS.map((item) => {
            const list = CHECKS.filter(
              (check) => check.area === item.id && (!needle || `${check.name} ${check.rule}`.toLowerCase().includes(needle)),
            );
            if (!list.length) return null;
            return (
              <section className="rule-group" key={item.id}>
                <h3>
                  <item.icon size={15} strokeWidth={1.75} /> {item.id} <span className="count-chip">{list.length}</span>
                </h3>
                <ul>
                  {list.map((check) => {
                    const paused = state.paused.includes(check.id);
                    return (
                      <li key={check.id} className={paused ? "is-paused" : ""}>
                        <div>
                          <b>{check.name}</b>
                          <p>{check.rule}</p>
                        </div>
                        <SeverityBadge severity={check.severity} />
                        <span className="muted-cell">Tickets go to {check.module}</span>
                        {canEdit && (
                          <button
                            className="button"
                            aria-pressed={paused}
                            onClick={() =>
                              setState((current) => ({
                                ...current,
                                paused: paused ? current.paused.filter((id) => id !== check.id) : [...current.paused, check.id],
                              }))
                            }
                          >
                            {paused ? <Play size={14} /> : <Pause size={14} />} {paused ? "Resume" : "Pause"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          <p className="timeline-hint">
            <FlaskConical size={13} /> These rules describe what each detection looks for. Nothing is connected to a core banking
            system yet, so a paused rule is only left out of “Simulate anomaly”.
          </p>
        </div>
      )}

      {open && (
        <AnomalyModal
          anomaly={open}
          now={now}
          canEdit={canEdit}
          tickets={tickets}
          ownerName={nameOf(open.ownerId)}
          onClose={() => setOpenId(null)}
          onOpenTicket={(id) => {
            setOpenId(null);
            onOpenTicket(id);
          }}
          onInvestigate={() => {
            edit(open.id, { status: "Investigating", ownerId: currentUser.id });
            toast(`You are investigating ${open.id}`);
          }}
          onResolve={(note) => {
            edit(open.id, { status: "Resolved", resolvedAt: Date.now(), note, ownerId: open.ownerId ?? currentUser.id });
            setOpenId(null);
            toast(`${open.id} resolved`);
          }}
          onReopen={() => edit(open.id, { status: "Open", resolvedAt: undefined })}
          onTicket={() => raiseTicket(open)}
        />
      )}
    </div>
  );
}

function AnomalyModal({
  anomaly,
  now,
  canEdit,
  tickets,
  ownerName,
  onClose,
  onOpenTicket,
  onInvestigate,
  onResolve,
  onReopen,
  onTicket,
}: {
  anomaly: Anomaly;
  now: number;
  canEdit: boolean;
  tickets: TicketRef[];
  ownerName: string;
  onClose: () => void;
  onOpenTicket: (id: string) => void;
  onInvestigate: () => void;
  onResolve: (note: string) => void;
  onReopen: () => void;
  onTicket: () => void;
}) {
  const check = checkById(anomaly.checkId);
  const [note, setNote] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEscape(onClose);
  const facts: [string, ReactNode][] = [
    ["Reference", <code>{anomaly.reference}</code>],
    ["Branch or channel", anomaly.branch],
    ["Amount", anomaly.amount !== undefined ? money(anomaly.amount) : "Not applicable"],
    ["Detected", `${dateTime(anomaly.at)} (${ago(now - anomaly.at)})`],
    ["Area", check.area],
    ["Owner", ownerName],
    [
      "Ticket",
      anomaly.ticketId ? <TicketLink id={anomaly.ticketId} tickets={tickets} onOpen={onOpenTicket} /> : "None yet",
    ],
    ...(anomaly.resolvedAt
      ? ([["Resolved", `${dateTime(anomaly.resolvedAt)}${anomaly.note ? `. ${anomaly.note}` : ""}`]] as [string, ReactNode][])
      : []),
  ];
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="invite-modal ops-modal" role="dialog" aria-label={`Anomaly ${anomaly.id}`}>
        <header>
          <div>
            <span>
              {anomaly.id} · {check.area.toUpperCase()}
            </span>
            <h2>{check.name}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="ops-modal-body">
          <div className="ops-modal-lead">
            <SeverityBadge severity={check.severity} />
            <AnomalyState status={anomaly.status} />
          </div>
          <p className="ops-detail">{anomaly.detail}.</p>
          <dl className="ops-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>How this is detected</h3>
          <p className="ops-rule">{check.rule}</p>
          <h3>Suggested steps</h3>
          <ol className="ops-steps">
            {areaOf(check.area).steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {canEdit && anomaly.status !== "Resolved" && (
            <label className="ops-note">
              Resolution note
              <textarea
                ref={noteRef}
                value={note}
                rows={2}
                placeholder="What was wrong and how it was corrected"
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          )}
        </div>
        {canEdit && (
          <footer>
            {anomaly.status === "Resolved" ? (
              <button type="button" className="button" onClick={onReopen}>
                <Undo2 size={14} /> Reopen
              </button>
            ) : (
              <>
                {!anomaly.ticketId && (
                  <button type="button" className="button" onClick={onTicket}>
                    <TicketIcon size={14} /> Create ticket
                  </button>
                )}
                {anomaly.status === "Open" && (
                  <button type="button" className="button" onClick={onInvestigate}>
                    <Search size={14} /> Start investigating
                  </button>
                )}
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => (note.trim() ? onResolve(note.trim()) : (shake(noteRef.current), noteRef.current?.focus()))}
                >
                  <CircleCheck size={14} /> Resolve
                </button>
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

function HourlyChart({ anomalies, now }: { anomalies: Anomaly[]; now: number }) {
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const start = Math.floor(now / HOUR) * HOUR - 23 * HOUR;
  const buckets = Array.from({ length: 24 }, (_, index) => {
    const from = start + index * HOUR;
    const inHour = anomalies.filter((item) => item.at >= from && item.at < from + HOUR);
    return {
      from,
      count: inHour.length,
      critical: inHour.filter((item) => checkById(item.checkId).severity === "Critical").length,
    };
  });
  const hourLabel = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric" });
  const max = Math.max(4, ...buckets.map((bucket) => bucket.count));
  const top = Math.ceil(max / 2) * 2;
  const W = 720;
  const H = 190;
  const pad = { l: 26, r: 6, t: 8, b: 22 };
  const slot = (W - pad.l - pad.r) / 24;
  const y = (value: number) => pad.t + (H - pad.t - pad.b) * (1 - value / top);
  const active = hover === null ? null : buckets[hover];
  return (
    <figure className="chart-card">
      <figcaption>
        <span className="chart-title">
          Anomalies detected per hour, last 24 hours <small>simulated</small>
        </span>
        <span className="segmented-tabs small">
          <button className={asTable ? "" : "active"} onClick={() => setAsTable(false)} aria-label="Show chart" title="Chart">
            <ChartColumn size={14} />
          </button>
          <button className={asTable ? "active" : ""} onClick={() => setAsTable(true)} aria-label="Show table" title="Table">
            <Table2 size={14} />
          </button>
        </span>
      </figcaption>
      {asTable ? (
        <div className="chart-table">
          <table>
            <thead>
              <tr>
                <th>Hour starting</th>
                <th>Anomalies</th>
                <th>Of which critical</th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr key={bucket.from}>
                  <td>{dateTime(bucket.from)}</td>
                  <td>{bucket.count}</td>
                  <td>{bucket.critical}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-plot reveal" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bar chart of anomalies detected in each of the last 24 hours">
            {[0, top / 2, top].map((tick) => (
              <g key={tick}>
                <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} className="grid-line" />
                <text x={pad.l - 6} y={y(tick) + 4} textAnchor="end" className="axis-text">
                  {tick}
                </text>
              </g>
            ))}
            {buckets.map((bucket, index) => {
              const x = pad.l + index * slot;
              const height = y(0) - y(bucket.count);
              return (
                <g key={bucket.from} onMouseEnter={() => setHover(index)}>
                  <rect x={x} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
                  {bucket.count > 0 && (
                    <path
                      className={`ops-bar${hover === index ? " on" : ""}`}
                      d={`M${x + 4},${y(0)} v${-(height - 3)} q0,-3 3,-3 h${slot - 14} q3,0 3,3 v${height - 3} z`}
                    />
                  )}
                  {index % 4 === 3 && (
                    <text x={x + slot / 2} y={H - 6} textAnchor="middle" className="axis-text">
                      {hourLabel(bucket.from)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {active && hover !== null && (
            <div className="chart-tip" style={{ left: `${((pad.l + (hover + 0.5) * slot) / W) * 100}%`, top: 0 }}>
              {hourLabel(active.from)} to {hourLabel(active.from + HOUR)}
              <div>
                <span className="swatch series-1" /> Anomalies <b>{active.count}</b>
              </div>
              <div>
                Of which critical <b>{active.critical}</b>
              </div>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

// ───────────────────────── Releases UI ─────────────────────────
const DEPLOY_ICON: Record<DeployStatus, LucideIcon> = {
  Succeeded: CircleCheck,
  Failed: CircleX,
  "In progress": LoaderCircle,
  "Rolled back": Undo2,
};
function DeployState({ status }: { status: DeployStatus }) {
  const Icon = DEPLOY_ICON[status];
  const tone =
    status === "Succeeded" ? "mon-online" : status === "Failed" ? "mon-offline" : status === "Rolled back" ? "mon-stale" : "dep-running";
  return (
    <span className={`mon-state ${tone}`}>
      <Icon size={14} /> {status}
    </span>
  );
}

type ReleaseTab = "overview" | "deployments" | "releases";

export function ReleasesPage({
  ops,
  currentUser,
  members,
  tickets,
  canEdit,
  query,
  onOpenTicket,
  onCreateTicket,
}: {
  ops: Operations;
  currentUser: User;
  members: User[];
  tickets: TicketRef[];
  canEdit: boolean;
  query: string;
  onOpenTicket: (id: string) => void;
  onCreateTicket: (request: OpsTicketRequest) => string;
}) {
  const { state, setState } = ops;
  const { releases, deployments } = state;
  const [tab, setTab] = useState<ReleaseTab>("overview");
  const [appFilter, setAppFilter] = useState("");
  const [envFilter, setEnvFilter] = useState<Env | "">("");
  const [deploying, setDeploying] = useState<{ appId: string; version?: string; env?: Env } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const now = Date.now();
  const userOf = (id: string) => members.find((user) => user.id === id);
  const needle = query.trim().toLowerCase();

  // What is live in an environment is the newest deployment that succeeded there.
  const live = (appId: string, env: Env) =>
    deployments.find((item) => item.appId === appId && item.env === env && item.status === "Succeeded");
  const running = (appId: string, env: Env) =>
    deployments.find((item) => item.appId === appId && item.env === env && item.status === "In progress");
  const latestRelease = (appId: string) =>
    releases.filter((item) => item.appId === appId).sort((a, b) => cmpVersion(b.version, a.version))[0];
  const behind = (appId: string, version?: string) =>
    version ? releases.filter((item) => item.appId === appId && cmpVersion(item.version, version) > 0).length : 0;

  const nextId = () => `DEP-${Math.max(299, ...deployments.map((item) => Number(item.id.slice(4)))) + 1}`;
  const deploy = (appId: string, version: string, env: Env, willFail: boolean, note?: string) => {
    const startedAt = Date.now();
    setState((current) => ({
      ...current,
      deployments: [
        {
          id: nextId(),
          appId,
          version,
          env,
          status: "In progress",
          by: currentUser.id,
          startedAt,
          finishAt: startedAt + 6000,
          willFail,
          note,
        },
        ...current.deployments,
      ],
    }));
    toast(`Deploying ${appById(appId).name} ${version} to ${env}`);
  };
  const rollBack = (target: Deployment) => {
    const previous = deployments.find(
      (item) =>
        item.appId === target.appId &&
        item.env === target.env &&
        item.status === "Succeeded" &&
        item.id !== target.id &&
        item.version !== target.version,
    );
    if (!previous) return toast("There is no earlier version to roll back to", "error");
    if (!window.confirm(`Roll ${appById(target.appId).name} on ${target.env} back from ${target.version} to ${previous.version}?`)) return;
    setState((current) => ({
      ...current,
      deployments: current.deployments.map((item) => (item.id === target.id ? { ...item, status: "Rolled back" } : item)),
    }));
    deploy(target.appId, previous.version, target.env, false, `Rollback of ${target.id} (${target.version})`);
  };
  const raiseTicket = (item: Deployment) => {
    const app = appById(item.appId);
    const ticketId = onCreateTicket({
      source: "Release",
      origin: item.id,
      title: `Deployment failed: ${app.name} ${item.version} to ${item.env}`,
      description: [
        `${item.note ?? "The deployment did not complete"}.`,
        "",
        `Deployment: ${item.id}`,
        `Application: ${app.name} (${app.kind})`,
        `Version: ${item.version}`,
        `Environment: ${item.env}`,
        `Started: ${dateTime(item.startedAt)} by ${userOf(item.by)?.name ?? "a former member"}`,
        `Still live on ${item.env}: ${live(item.appId, item.env)?.version ?? "nothing"}`,
      ].join("\n"),
      priority: item.env === "Production" ? "High" : "Medium",
      module: "Settings",
      category: "Bug",
      tags: ["release", item.env.toLowerCase()],
    });
    setState((current) => ({
      ...current,
      deployments: current.deployments.map((entry) => (entry.id === item.id ? { ...entry, ticketId } : entry)),
    }));
    toast(`${ticketId} created for ${item.id}`);
  };

  const week = deployments.filter((item) => now - item.startedAt < 7 * DAY);
  const month = deployments.filter((item) => now - item.startedAt < 30 * DAY && item.status !== "In progress");
  const good = month.filter((item) => item.status === "Succeeded").length;
  const bad = month.filter((item) => item.status === "Failed" || item.status === "Rolled back").length;
  const waiting = APPS.filter((app) => {
    const staging = live(app.id, "Staging")?.version;
    const production = live(app.id, "Production")?.version;
    return staging && (!production || cmpVersion(staging, production) > 0);
  });
  const lastProd = deployments.find((item) => item.env === "Production" && item.status === "Succeeded");

  const shownDeployments = deployments
    .filter((item) => !appFilter || item.appId === appFilter)
    .filter((item) => !envFilter || item.env === envFilter)
    .filter(
      (item) =>
        !needle ||
        `${item.id} ${appById(item.appId).name} ${item.version} ${item.env} ${item.status} ${item.note ?? ""} ${userOf(item.by)?.name ?? ""}`
          .toLowerCase()
          .includes(needle),
    );
  const shownReleases = releases
    .filter((item) => !appFilter || item.appId === appFilter)
    .filter(
      (item) =>
        !needle ||
        `${appById(item.appId).name} ${item.version} ${item.title} ${item.notes.join(" ")} ${item.kind}`.toLowerCase().includes(needle),
    );
  const shownApps = APPS.filter((app) => !needle || `${app.name} ${app.kind} ${app.team}`.toLowerCase().includes(needle));
  const failedCount = deployments.filter((item) => item.status === "Failed" && !item.ticketId).length;

  const appSelect = (
    <div className="select-control">
      <Select value={appFilter} aria-label="Application" onChange={(event) => setAppFilter(event.target.value)}>
        <option value="">All applications</option>
        {APPS.map((app) => (
          <option key={app.id} value={app.id}>
            {app.name}
          </option>
        ))}
      </Select>
    </div>
  );

  return (
    <div className="page ops-page">
      <div className="tabbar">
        <Tabs<ReleaseTab>
          value={tab}
          onChange={setTab}
          items={[
            { id: "overview", label: "Environments", icon: Layers },
            { id: "deployments", label: "Deployments", icon: Rocket, count: failedCount, danger: true },
            { id: "releases", label: "Versions", icon: Package, count: releases.length },
          ]}
        />
        <div className="tabbar-actions">
          <SimNote text="Simulated deployments" title="No deployment pipeline is connected. Deployments here only change this page." />
          {canEdit && (
            <>
              <button className="button" onClick={() => setDrafting(true)}>
                <Plus size={15} /> New version
              </button>
              <button className="button button-primary" onClick={() => setDeploying({ appId: appFilter || APPS[0].id })}>
                <Rocket size={15} /> Deploy
              </button>
            </>
          )}
        </div>
      </div>
      <StatStrip
        items={[
          { label: "Applications", value: APPS.length, hint: `${ENVS.length} environments each` },
          {
            label: "Deployments, 7 days",
            value: week.length,
            hint: lastProd ? `Last to production ${ago(now - lastProd.startedAt)}` : "None to production yet",
          },
          {
            label: "Success rate, 30 days",
            value: month.length ? `${Math.round((good / month.length) * 100)}%` : "No data",
            hint: `${good} of ${month.length} deployments`,
          },
          {
            label: "Failed or rolled back",
            value: bad,
            hint: "In the last 30 days",
            tone: bad ? "tone-red" : "",
          },
          {
            label: "Waiting for production",
            value: waiting.length,
            hint: waiting.length ? waiting.map((app) => app.name).join(", ") : "Production matches staging",
          },
        ]}
      />

      {tab === "overview" && (
        <div className="table-wrap">
          <table className="data-table ops-table env-table">
            <thead>
              <tr>
                <th>
                  <Package size={15} /> Application
                </th>
                {ENVS.map((env) => (
                  <th key={env}>{env}</th>
                ))}
                <th>Latest version</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shownApps.map((app) => {
                const latest = latestRelease(app.id);
                const staging = live(app.id, "Staging");
                const production = live(app.id, "Production");
                const canPromote = staging && (!production || cmpVersion(staging.version, production.version) > 0);
                return (
                  <tr
                    key={app.id}
                    onClick={() => {
                      setAppFilter(app.id);
                      setTab("deployments");
                    }}
                  >
                    <td className="ops-main">
                      <span>{app.name}</span>
                      <small>
                        {app.kind} · {app.team}
                      </small>
                    </td>
                    {ENVS.map((env) => {
                      const current = live(app.id, env);
                      const busy = running(app.id, env);
                      const lag = behind(app.id, current?.version);
                      return (
                        <td key={env} className="env-cell">
                          {busy ? (
                            <span className="env-busy">
                              <span className="version">{busy.version}</span>
                              <span className="mon-state dep-running">
                                <LoaderCircle size={14} /> Deploying
                              </span>
                              <i className="dep-progress" />
                            </span>
                          ) : current ? (
                            <>
                              <span className={`version${lag ? "" : " current"}`}>{current.version}</span>
                              <small title={dateTime(current.startedAt)}>
                                {ago(now - current.startedAt)}
                                {lag > 0 && ` · ${lag} behind`}
                              </small>
                            </>
                          ) : (
                            <span className="muted-cell">Not deployed</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="env-cell">
                      <span className="version">{latest?.version ?? "None"}</span>
                      {latest && <small>{latest.title}</small>}
                    </td>
                    <td className="ops-actions">
                      {canEdit && canPromote && !running(app.id, "Production") && (
                        <button
                          className="button"
                          title={`Deploy ${staging.version} to Production`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setDeploying({ appId: app.id, version: staging.version, env: "Production" });
                          }}
                        >
                          <ArrowUpRight size={14} /> Promote {staging.version}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === "deployments" && (
        <>
          <div className="filterbar">
            {appSelect}
            <div className="select-control">
              <Select value={envFilter} aria-label="Environment" onChange={(event) => setEnvFilter(event.target.value as Env | "")}>
                <option value="">All environments</option>
                {ENVS.map((env) => (
                  <option key={env}>{env}</option>
                ))}
              </Select>
            </div>
            <span className="result-count">
              {shownDeployments.length} {shownDeployments.length === 1 ? "deployment" : "deployments"}
            </span>
          </div>
          {shownDeployments.length ? (
            <div className="table-wrap">
              <table className="data-table ops-table">
                <thead>
                  <tr>
                    <th>Deployment</th>
                    <th>Version</th>
                    <th>Environment</th>
                    <th>Status</th>
                    <th>Deployed by</th>
                    <th>Started</th>
                    <th className="num">Duration</th>
                    <th>Ticket</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shownDeployments.map((item) => {
                    const by = userOf(item.by);
                    const isLive = live(item.appId, item.env)?.id === item.id;
                    return (
                      <tr key={item.id} className="static-row">
                        <td className="ops-main">
                          <span>
                            <code>{item.id}</code> {appById(item.appId).name}
                          </span>
                          {item.note && <small>{item.note}</small>}
                        </td>
                        <td>
                          <span className="version">{item.version}</span>
                        </td>
                        <td>
                          {item.env}
                          {isLive && <span className="live-chip">Live</span>}
                        </td>
                        <td>
                          <DeployState status={item.status} />
                          {item.status === "In progress" && <i className="dep-progress" />}
                        </td>
                        <td>
                          <span className="ops-person">
                            <Avatar user={by} size="sm" /> {by?.name ?? "Former member"}
                          </span>
                        </td>
                        <td className="muted-cell" title={dateTime(item.startedAt)}>
                          {ago(now - item.startedAt)}
                        </td>
                        <td className="num">{item.durationSec !== undefined ? duration(item.durationSec) : <span className="muted-cell">Running</span>}</td>
                        <td>
                          {item.ticketId ? (
                            <TicketLink id={item.ticketId} tickets={tickets} onOpen={onOpenTicket} />
                          ) : (
                            <span className="muted-cell">None</span>
                          )}
                        </td>
                        <td className="ops-actions">
                          {canEdit && item.status === "Failed" && !item.ticketId && (
                            <button className="button" onClick={() => raiseTicket(item)}>
                              <TicketIcon size={14} /> Create ticket
                            </button>
                          )}
                          {canEdit && item.status === "Failed" && !running(item.appId, item.env) && (
                            <button className="button" onClick={() => setDeploying({ appId: item.appId, version: item.version, env: item.env })}>
                              <Rocket size={14} /> Retry
                            </button>
                          )}
                          {canEdit && isLive && !running(item.appId, item.env) && (
                            <button className="button" onClick={() => rollBack(item)}>
                              <Undo2 size={14} /> Roll back
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Rocket} title="No deployments match" text="Change the filters, or start a deployment." />
          )}
        </>
      )}

      {tab === "releases" && (
        <>
          <div className="filterbar">
            {appSelect}
            <span className="result-count">
              {shownReleases.length} {shownReleases.length === 1 ? "version" : "versions"}
            </span>
          </div>
          {shownReleases.length ? (
            <div className="ops-body">
              <ul className="release-list">
                {shownReleases.map((release) => {
                  const author = userOf(release.authorId);
                  const liveIn = ENVS.filter((env) => live(release.appId, env)?.version === release.version);
                  return (
                    <li key={release.id}>
                      <div className="release-head">
                        <GitBranch size={15} strokeWidth={1.75} />
                        <b>{appById(release.appId).name}</b>
                        <span className="version current">{release.version}</span>
                        <span className={`kind-chip kind-${release.kind.toLowerCase()}`}>{release.kind}</span>
                        <span className="release-title">{release.title}</span>
                        <span className="release-envs">
                          {liveIn.length ? (
                            liveIn.map((env) => (
                              <span className="live-chip" key={env}>
                                {env}
                              </span>
                            ))
                          ) : (
                            <span className="muted-cell">Not live anywhere</span>
                          )}
                        </span>
                        {canEdit && (
                          <button className="button" onClick={() => setDeploying({ appId: release.appId, version: release.version })}>
                            <Rocket size={14} /> Deploy
                          </button>
                        )}
                      </div>
                      <ul className="release-notes">
                        {release.notes.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      <div className="release-foot">
                        <span className="ops-person">
                          <Avatar user={author} size="sm" /> {author?.name ?? "Former member"}
                        </span>
                        <span className="muted-cell" title={dateTime(release.createdAt)}>
                          Cut {ago(now - release.createdAt)}
                        </span>
                        {release.tickets.map((id) => (
                          <TicketLink key={id} id={id} tickets={tickets} onOpen={onOpenTicket} />
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <EmptyState icon={Package} title="No versions match" text="Change the filters, or record a new version." />
          )}
        </>
      )}

      {deploying && (
        <DeployModal
          initial={deploying}
          releases={releases}
          liveVersion={(appId, env) => live(appId, env)?.version}
          busy={(appId, env) => !!running(appId, env)}
          onClose={() => setDeploying(null)}
          onDeploy={(appId, version, env, willFail) => {
            deploy(appId, version, env, willFail);
            setDeploying(null);
            setAppFilter("");
            setEnvFilter("");
            setTab("deployments");
          }}
        />
      )}
      {drafting && (
        <ReleaseModal
          releases={releases}
          initialApp={appFilter || APPS[0].id}
          onClose={() => setDrafting(false)}
          onCreate={(draft) => {
            setState((current) => ({
              ...current,
              releases: [
                { ...draft, id: crypto.randomUUID(), createdAt: Date.now(), authorId: currentUser.id },
                ...current.releases,
              ],
            }));
            setDrafting(false);
            setTab("releases");
            toast(`${appById(draft.appId).name} ${draft.version} recorded`);
          }}
        />
      )}
    </div>
  );
}

function DeployModal({
  initial,
  releases,
  liveVersion,
  busy,
  onClose,
  onDeploy,
}: {
  initial: { appId: string; version?: string; env?: Env };
  releases: Release[];
  liveVersion: (appId: string, env: Env) => string | undefined;
  busy: (appId: string, env: Env) => boolean;
  onClose: () => void;
  onDeploy: (appId: string, version: string, env: Env, willFail: boolean) => void;
}) {
  const versionsOf = (id: string) =>
    releases.filter((item) => item.appId === id).sort((a, b) => cmpVersion(b.version, a.version));
  const [appId, setAppId] = useState(initial.appId);
  const [version, setVersion] = useState(initial.version ?? versionsOf(initial.appId)[0]?.version ?? "");
  const [env, setEnv] = useState<Env>(initial.env ?? "UAT");
  const [willFail, setWillFail] = useState(false);
  useEscape(onClose);
  const current = liveVersion(appId, env);
  const blocked = busy(appId, env);
  const direction = !current ? "first" : cmpVersion(version, current);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="invite-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!version || blocked) return shake(event.currentTarget);
          onDeploy(appId, version, env, willFail);
        }}
      >
        <header>
          <div>
            <span>RELEASES</span>
            <h2>Deploy a version</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Application
          <Select
            value={appId}
            onChange={(event) => {
              setAppId(event.target.value);
              setVersion(versionsOf(event.target.value)[0]?.version ?? "");
            }}
          >
            {APPS.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="field-pair">
          <label>
            Version
            <Select value={version} onChange={(event) => setVersion(event.target.value)}>
              {versionsOf(appId).map((item) => (
                <option key={item.id} value={item.version}>
                  {item.version} · {item.title}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Environment
            <Select value={env} onChange={(event) => setEnv(event.target.value as Env)}>
              {ENVS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
        </div>
        <label className="check-line">
          <input type="checkbox" checked={willFail} onChange={(event) => setWillFail(event.target.checked)} />
          Make this deployment fail
          <span className="muted-inline">To try the failure flow</span>
        </label>
        <p className={`modal-note${blocked || direction === 0 || (direction !== "first" && direction < 0) ? " warn" : ""}`}>
          <FlaskConical size={13} />{" "}
          {blocked
            ? `A deployment to ${env} is already running for this application.`
            : direction === "first"
              ? `Nothing is live on ${env} yet. This will be the first deployment there.`
              : direction === 0
                ? `${version} is already live on ${env}. This would redeploy it.`
                : direction < 0
                  ? `${env} is on ${current}. This is a downgrade to ${version}.`
                  : `${env} moves from ${current} to ${version}.`}{" "}
          Nothing is really deployed. The run finishes after about 6 seconds.
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary" disabled={!version || blocked}>
            <Rocket size={14} /> Deploy to {env}
          </button>
        </footer>
      </form>
    </div>
  );
}

function ReleaseModal({
  releases,
  initialApp,
  onClose,
  onCreate,
}: {
  releases: Release[];
  initialApp: string;
  onClose: () => void;
  onCreate: (draft: Omit<Release, "id" | "createdAt" | "authorId">) => void;
}) {
  const suggest = (appId: string, kind: ReleaseKind) => {
    const latest = releases.filter((item) => item.appId === appId).sort((a, b) => cmpVersion(b.version, a.version))[0];
    const [major, minor, patch] = (latest?.version ?? "0.0.0").split(".").map(Number);
    if (kind === "Major") return `${major + 1}.0.0`;
    if (kind === "Minor") return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
  };
  const [appId, setAppId] = useState(initialApp);
  const [kind, setKind] = useState<ReleaseKind>("Minor");
  const [version, setVersion] = useState(() => suggest(initialApp, "Minor"));
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  useEscape(onClose);
  const valid = /^\d+\.\d+\.\d+$/.test(version.trim());
  const clash = releases.some((item) => item.appId === appId && item.version === version.trim());
  const linked = [...new Set(notes.match(/TKT-\d+/g) ?? [])];
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="invite-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid || clash || !title.trim()) return shake(event.currentTarget);
          onCreate({
            appId,
            version: version.trim(),
            kind,
            title: title.trim(),
            notes: notes
              .split("\n")
              .map((line) => line.replace(/^[-*•]\s*/, "").trim())
              .filter(Boolean),
            tickets: linked,
          });
        }}
      >
        <header>
          <div>
            <span>RELEASES</span>
            <h2>New version</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Application
          <Select
            value={appId}
            onChange={(event) => {
              setAppId(event.target.value);
              setVersion(suggest(event.target.value, kind));
            }}
          >
            {APPS.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="field-pair">
          <label>
            Type
            <Select
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as ReleaseKind);
                setVersion(suggest(appId, event.target.value as ReleaseKind));
              }}
            >
              {(["Major", "Minor", "Patch", "Hotfix"] as const).map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          <label>
            Version
            <input value={version} required placeholder="1.2.3" onChange={(event) => setVersion(event.target.value)} />
          </label>
        </div>
        <label>
          Title
          <input autoFocus required value={title} placeholder="What this version is about" onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label>
          Release notes
          <textarea
            rows={4}
            value={notes}
            placeholder={"One change per line\nMention tickets as TKT-0004 to link them"}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        <p className={`modal-note${!valid || clash ? " warn" : ""}`}>
          {!valid
            ? "Use three numbers, such as 4.13.1."
            : clash
              ? `${appById(appId).name} ${version.trim()} already exists.`
              : linked.length
                ? `Links ${linked.join(", ")}.`
                : "Recording a version does not deploy it."}
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Record version</button>
        </footer>
      </form>
    </div>
  );
}
