import {
  type Dispatch,
  type SetStateAction,
  CSSProperties,
  FormEvent,
  ReactNode,
  RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  AlertCircle,
  AlignLeft,
  Archive,
  ArrowUpRight,
  AtSign,
  Bell,
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  CircleDot,
  CircleHelp,
  CircleUser,
  Clock3,
  Columns3,
  Copy,
  Crown,
  Download,
  Eye,
  FileImage,
  FileSpreadsheet,
  FileText,
  Filter,
  Folder,
  FolderPlus,
  Gauge,
  ClipboardList,
  Hash,
  Home,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  List,
  Lock,
  type LucideIcon,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  MoreHorizontal,
  Palette,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  Tag,
  TicketCheck,
  Timer,
  Timeline as TimelineIcon,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  Users,
  Workflow,
  X,
  ArrowDown,
  ArrowUp,
  CopyPlus,
  ListChecks,
  Settings as SettingsIcon,
  Tags as TagsIcon,
  Trash2,
  ArrowLeft,
  BookOpen,
  Bookmark,
  Keyboard,
  Link2,
  ThumbsDown,
  ThumbsUp,
  Zap,
  PhoneCall,
  Server,
  Siren,
  HeartPulse,
  Landmark,
  Rocket,
  Route,
} from "lucide-react";
import {
  HealthchecksPage,
  IncidentsPage,
  OnCallPage,
  PoliciesPage,
  ServersPage,
  useMonitoring,
} from "./Monitoring";
import { AuthScreen, ProfileMenu, ProfileModal, readSession, withAccounts, writeSession } from "./Auth";
import { ChatPage, useChat } from "./Chat";
import { BankingPage, type OpsTicketRequest, ReleasesPage, useOperations } from "./Operations";
import { IconSwap, QuickActions, Select, UiRuntime, confetti, dissolveClear, toast } from "./ui";

type ThemeMode = "light" | "dark" | "system";
type AccentTheme = "blue" | "indigo" | "emerald" | "violet" | "rose";
type Role = "Admin" | "Agent" | "Reporter";
type UploadedFileMeta = {
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  textContent?: string;
};
type RoleKey = "Owner" | "Admin" | "User" | "Reporter";
type AccessLevel = "View" | "Edit" | "Modify";
type PermissionMatrix = Record<string, Record<RoleKey, AccessLevel>>;
type NotificationReply = { id: string; authorId: string; text: string; time: string };
type NotificationItem = {
  id: string;
  userId: string;
  ticketId?: string;
  kind: "mention" | "assignment" | "comment" | "status";
  title: string;
  body: string;
  time: string;
  unread: boolean;
  replies: NotificationReply[];
};
type Priority = "Low" | "Medium" | "High" | "Critical";
type Status = "New" | "Assigned" | "In Progress" | "On Hold" | "In Review" | "Resolved" | "Closed";

export type User = {
  id: string;
  name: string;
  role: Role;
  initials: string;
  color: string;
  email: string;
  team: "Product" | "Design" | "Engineering" | "Operations";
  lastActive: string;
  status: "Active" | "Pending" | "Deactivated";
};

type HistoryItem = {
  id: string;
  text: string;
  authorId: string;
  at: string;
  kind: "status" | "comment" | "assignment" | "created" | "file";
  internal?: boolean;
};

type Ticket = {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: Priority;
  module: string;
  reporterId: string;
  assigneeId?: string;
  createdAt: string;
  dueDate: string;
  status: Status;
  favorite?: boolean;
  resolution?: string;
  holdReason?: string;
  attachments: string[];
  history: HistoryItem[];
  tags?: string[];
  subtasks?: Subtask[];
  watchers?: string[];
  timeLogged?: number;
  links?: TicketLink[];
  rating?: number;
  meta?: TicketMeta;
};
// Details captured for the reporter when the ticket is created, so nobody has
// to ask for them afterwards.
type TicketSource = "Web form" | "Chat" | "Incident" | "Banking monitor" | "Release";
type TicketMeta = {
  source: TicketSource;
  origin: string;
  contactEmail: string;
  team: string;
  browser: string;
  os: string;
  screen: string;
  timezone: string;
  locale: string;
  firstResponseDue: string;
  autoFilled: string[];
};

type Subtask = { id: string; text: string; done: boolean };
type CannedReply = { id: string; title: string; body: string };
type WorkspaceSettings = {
  sla: Record<Priority, number>;
  replies: CannedReply[];
  tags: string[];
  rules: Rule[];
  views: SavedView[];
};
type LinkKind = "Related to" | "Blocks" | "Duplicate of";
type TicketLink = { id: string; kind: LinkKind };
type Rule = {
  id: string;
  field: "module" | "category" | "priority";
  value: string;
  action: "assign" | "priority" | "tag";
  target: string;
  enabled: boolean;
};
type SavedView = {
  id: string;
  name: string;
  status: "All" | Status;
  priority: string;
  assignee: string;
  module: string;
  tag: string;
};
type Article = {
  id: string;
  title: string;
  category: string;
  body: string;
  updatedAt: string;
  authorId: string;
  helpful: number;
  unhelpful: number;
};

export const USERS: User[] = [
  {
    id: "u1",
    name: "Tanjim Islam",
    role: "Admin",
    initials: "TI",
    color: "#e5edff",
    email: "hello@issudesk.app",
    team: "Product",
    lastActive: "Online",
    status: "Active",
  },
  {
    id: "u2",
    name: "Sarah Chen",
    role: "Agent",
    initials: "SC",
    color: "#f8e1e9",
    email: "sarah@issudesk.app",
    team: "Design",
    lastActive: "Online",
    status: "Active",
  },
  {
    id: "u3",
    name: "John Carter",
    role: "Agent",
    initials: "JC",
    color: "#dcecf8",
    email: "john@issudesk.app",
    team: "Engineering",
    lastActive: "22m ago",
    status: "Active",
  },
  {
    id: "u4",
    name: "Emma Wilson",
    role: "Agent",
    initials: "EW",
    color: "#dcf0ee",
    email: "emma@issudesk.app",
    team: "Design",
    lastActive: "9m ago",
    status: "Active",
  },
  {
    id: "u5",
    name: "Priya Patel",
    role: "Reporter",
    initials: "PP",
    color: "#f8ecd6",
    email: "priya@issudesk.app",
    team: "Operations",
    lastActive: "2h ago",
    status: "Active",
  },
  {
    id: "u6",
    name: "Marcus Lee",
    role: "Agent",
    initials: "ML",
    color: "#eee8fb",
    email: "marcus@issudesk.app",
    team: "Engineering",
    lastActive: "4h ago",
    status: "Active",
  },
  {
    id: "u7",
    name: "Lena Fischer",
    role: "Admin",
    initials: "LF",
    color: "#e4f3ea",
    email: "lena@issudesk.app",
    team: "Product",
    lastActive: "1d ago",
    status: "Active",
  },
  {
    id: "u8",
    name: "Omar Haddad",
    role: "Reporter",
    initials: "OH",
    color: "#fdebdc",
    email: "omar@issudesk.app",
    team: "Operations",
    lastActive: "Invited today",
    status: "Pending",
  },
];

const STATUSES: Status[] = [
  "New",
  "Assigned",
  "In Progress",
  "On Hold",
  "In Review",
  "Resolved",
  "Closed",
];
const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Critical"];
const CATEGORIES = ["Bug", "Access / Login", "Performance", "Feature Request", "Other"];
const MODULES = [
  "Member",
  "Member Approval",
  "SMS Management",
  "Mobile Banking",
  "General Ledger",
  "Transaction",
  "Approval Center",
  "Till Management",
  "Vault Management",
  "Loan",
  "Protection Scheme",
  "Time Deposit",
  "Shares",
  "Savings",
  "Fees and Commission",
  "Deductions",
  "Limit Management",
  "Audit Trail",
  "User Management",
  "Settings",
  "Assets and Depreciation",
];

const MODULE_COLORS: Record<string, string> = {
  Member: "#3b82f6",
  "Member Approval": "#6366f1",
  "SMS Management": "#0ea5e9",
  "Mobile Banking": "#2563eb",
  "General Ledger": "#8b5cf6",
  Transaction: "#10b981",
  "Approval Center": "#f59e0b",
  "Till Management": "#ec4899",
  "Vault Management": "#64748b",
  Loan: "#ca8a04",
  "Protection Scheme": "#059669",
  "Time Deposit": "#0284c7",
  Shares: "#7c3aed",
  Savings: "#16a34a",
  "Fees and Commission": "#d97706",
  Deductions: "#e11d48",
  "Limit Management": "#dc2626",
  "Audit Trail": "#475569",
  "User Management": "#2563eb",
  Settings: "#6b7280",
  "Assets and Depreciation": "#9333ea",
};

const moduleColor = (module: string) => MODULE_COLORS[module] ?? "#3b82f6";

const now = new Date("2026-12-10T10:00:00");
const iso = (days: number, hours = 0) =>
  new Date(now.getTime() + days * 86400000 + hours * 3600000).toISOString();

const makeHistory = (
  authorId: string,
  text: string,
  kind: HistoryItem["kind"],
  days: number,
  internal = false,
  hours = 0,
): HistoryItem => ({
  id: crypto.randomUUID(),
  authorId,
  text,
  kind,
  at: iso(days, hours),
  internal,
});

const BASE_TICKETS: Ticket[] = [
  {
    id: "TKT-0012",
    title: "Triage mobile banking OTP timeout",
    description: "Members report SMS OTP codes arriving after the 60-second verification window.",
    category: "Bug",
    priority: "Medium",
    module: "Mobile Banking",
    reporterId: "u5",
    assigneeId: "u1",
    createdAt: iso(-2),
    dueDate: iso(0, 7),
    status: "In Progress",
    favorite: true,
    attachments: [],
    history: [
      makeHistory("u5", "created this ticket", "created", -2),
      makeHistory("u1", "moved this ticket to In Progress", "status", -1, false, 3),
    ],
  },
  {
    id: "TKT-0011",
    title: "Finalize vault reconciliation navigation",
    description: "Align daily vault cash-count sign-off actions in the Approval Center header.",
    category: "Feature Request",
    priority: "High",
    module: "Vault Management",
    reporterId: "u2",
    assigneeId: "u3",
    createdAt: iso(-3),
    dueDate: iso(0, 5),
    status: "In Review",
    attachments: [],
    history: [
      makeHistory("u2", "created this ticket", "created", -3),
      makeHistory("u3", "moved this ticket to Review", "status", 0, false, -21),
    ],
  },
  {
    id: "TKT-0010",
    title: "Fees and commission report fails to export",
    description:
      "The monthly fees and commission statement stays on ‘Preparing download’ and never completes.",
    category: "Bug",
    priority: "Critical",
    module: "Fees and Commission",
    reporterId: "u5",
    assigneeId: "u2",
    createdAt: iso(-4),
    dueDate: iso(-2),
    status: "In Progress",
    favorite: true,
    attachments: ["fees-export-error.png"],
    history: [
      makeHistory("u5", "created this ticket", "created", -4),
      makeHistory("u1", "assigned this ticket to Sarah Chen", "assignment", -3),
      makeHistory("u2", "moved the ticket to In Progress", "status", -2),
    ],
  },
  {
    id: "TKT-0009",
    title: "New starter cannot access portal",
    description:
      "A new employee receives an invalid account message after activating their invite.",
    category: "Access / Login",
    priority: "Critical",
    module: "User Management",
    reporterId: "u5",
    assigneeId: "u3",
    createdAt: iso(-1),
    dueDate: iso(1),
    status: "Assigned",
    attachments: [],
    history: [
      makeHistory("u5", "created this ticket", "created", -1),
      makeHistory("u3", "completed initial diagnostics", "status", 0, false, -22),
    ],
  },
  {
    id: "TKT-0008",
    title: "Loan approval checklist & disbursement rules",
    description: "Approval Center reviewers need updated collateral verification checks before release.",
    category: "Feature Request",
    priority: "Critical",
    module: "Loan",
    reporterId: "u1",
    assigneeId: "u1",
    createdAt: iso(-9),
    dueDate: iso(3),
    status: "On Hold",
    holdReason: "Waiting for compliance sign-off on updated loan limit thresholds.",
    attachments: [],
    history: [
      makeHistory("u1", "created this ticket", "created", -9),
      makeHistory("u1", "assigned this ticket to Marjory / Tanjim", "assignment", -8),
      makeHistory("u4", "commented on Loan approval checklist", "comment", 0, false, -23),
    ],
  },
  {
    id: "TKT-0007",
    title: "Member profile pages load slowly",
    description:
      "Profile pages take 8–12 seconds to load when a member has a long savings and shares history.",
    category: "Performance",
    priority: "High",
    module: "Member",
    reporterId: "u1",
    assigneeId: "u1",
    createdAt: iso(-7),
    dueDate: iso(-1),
    status: "On Hold",
    holdReason: "Waiting for database performance logs from infrastructure.",
    attachments: [],
    history: [
      makeHistory("u1", "created this ticket", "created", -7),
      makeHistory("u3", "placed this ticket on hold pending infrastructure logs", "status", -1),
    ],
  },
  {
    id: "TKT-0006",
    title: "Incorrect Time Deposit maturity calculation",
    description: "Withholding tax deductions were not included in the maturity preview shown to members.",
    category: "Bug",
    priority: "High",
    module: "Time Deposit",
    reporterId: "u5",
    assigneeId: "u1",
    createdAt: iso(-11),
    dueDate: iso(-6),
    status: "Resolved",
    resolution: "Recalculated maturity deductions and corrected the interest cache.",
    attachments: ["time-deposit-calc.pdf"],
    history: [
      makeHistory("u5", "created this ticket", "created", -11),
      makeHistory("u1", "added a resolution summary and marked the ticket Resolved", "status", -2),
    ],
  },
  {
    id: "TKT-0005",
    title: "Verify daily till limit overrides",
    description: "Allow branch supervisors to approve temporary till limit increases from Approval Center.",
    category: "Feature Request",
    priority: "Low",
    module: "Till Management",
    reporterId: "u5",
    assigneeId: "u1",
    createdAt: iso(-16),
    dueDate: iso(2),
    status: "Assigned",
    attachments: [],
    history: [
      makeHistory("u5", "created this ticket", "created", -16),
      makeHistory("u1", "changed priority to Low", "status", -1),
    ],
  },
  {
    id: "TKT-0004",
    title: "General Ledger trial balance mismatch",
    description:
      "Inter-branch fee reversals appear in Transaction logs but are delayed in General Ledger posting.",
    category: "Bug",
    priority: "High",
    module: "General Ledger",
    reporterId: "u1",
    assigneeId: "u1",
    createdAt: iso(-6),
    dueDate: iso(5),
    status: "In Progress",
    attachments: ["gl-reconciliation.csv"],
    history: [
      makeHistory("u1", "created this ticket", "created", -6),
      makeHistory("u6", "attached gl-reconciliation.csv", "file", -1),
    ],
  },
  {
    id: "TKT-0003",
    title: "Protection scheme premium schedule export",
    description: "Audit Trail and Protection Scheme teams need monthly premium deduction summaries.",
    category: "Feature Request",
    priority: "Medium",
    module: "Protection Scheme",
    reporterId: "u5",
    assigneeId: "u1",
    createdAt: iso(-3),
    dueDate: iso(11),
    status: "New",
    attachments: [],
    history: [makeHistory("u5", "created this ticket", "created", -3)],
  },
  {
    id: "TKT-0002",
    title: "Duplicate SMS alerts on savings deposits",
    description: "Members sometimes receive the SMS Management deposit confirmation twice.",
    category: "Bug",
    priority: "Low",
    module: "SMS Management",
    reporterId: "u1",
    assigneeId: "u2",
    createdAt: iso(-22),
    dueDate: iso(-14),
    status: "Closed",
    resolution: "Removed the duplicate event listener and confirmed a single SMS delivery.",
    attachments: [],
    history: [
      makeHistory("u1", "created this ticket", "created", -22),
      makeHistory("u2", "resolved the duplicate event listener", "status", -15),
      makeHistory("u1", "confirmed the fix and closed the ticket", "status", -14),
    ],
  },
  {
    id: "TKT-0001",
    title: "Update Assets and Depreciation schedule rates",
    description: "Add straight-line 5-year category to the Assets and Depreciation configuration.",
    category: "Other",
    priority: "Low",
    module: "Assets and Depreciation",
    reporterId: "u5",
    assigneeId: "u4",
    createdAt: iso(-30),
    dueDate: iso(15),
    status: "In Progress",
    attachments: [],
    history: [
      makeHistory("u5", "created this ticket", "created", -30),
      makeHistory("u4", "started updating depreciation rate tables", "status", -5),
    ],
  },
];

const task = (text: string, done = false): Subtask => ({ id: crypto.randomUUID(), text, done });

// Tags, checklists, watchers and logged time for the seed tickets. Kept apart
// from BASE_TICKETS so tickets saved before these fields existed can pick them up.
const SEED_EXTRAS: Record<string, Partial<Ticket>> = {
  "TKT-0012": {
    tags: ["mobile", "customer-impact"],
    watchers: ["u5"],
    timeLogged: 90,
    subtasks: [
      task("Reproduce the delay on a test handset", true),
      task("Check SMS gateway latency logs"),
      task("Extend the verification window to 120 seconds"),
    ],
  },
  "TKT-0011": { tags: ["compliance"], timeLogged: 150 },
  "TKT-0010": {
    tags: ["export", "regression"],
    watchers: ["u1", "u5"],
    timeLogged: 240,
    subtasks: [
      task("Capture the failing export request", true),
      task("Raise the report generator timeout", true),
      task("Re-run the monthly statement export"),
    ],
  },
  "TKT-0009": { tags: ["access"], watchers: ["u5"] },
  "TKT-0008": { tags: ["compliance"], timeLogged: 60 },
  "TKT-0007": { tags: ["performance", "customer-impact"], timeLogged: 120 },
  "TKT-0006": { tags: ["regression"], timeLogged: 300 },
  "TKT-0004": { tags: ["regression"], timeLogged: 45 },
  "TKT-0003": { tags: ["export"] },
};

const SEED_TICKETS: Ticket[] = BASE_TICKETS.map((ticket) => ({
  ...ticket,
  ...SEED_EXTRAS[ticket.id],
}));

const DEFAULT_SETTINGS: WorkspaceSettings = {
  sla: { Critical: 1, High: 2, Medium: 5, Low: 10 },
  replies: [
    {
      id: "r1",
      title: "Request more details",
      body: "Thanks for raising this. Could you share the exact steps, the account affected, and a screenshot of what you see?",
    },
    {
      id: "r2",
      title: "Fix deployed",
      body: "A fix has been deployed. Please try again and let us know if the issue persists.",
    },
    {
      id: "r3",
      title: "Waiting on another team",
      body: "We are waiting on input from another team and will update this ticket as soon as we hear back.",
    },
  ],
  tags: ["access", "compliance", "customer-impact", "export", "mobile", "performance", "regression"],
  rules: [
    {
      id: "a1",
      field: "priority",
      value: "Critical",
      action: "tag",
      target: "customer-impact",
      enabled: true,
    },
    {
      id: "a2",
      field: "category",
      value: "Access / Login",
      action: "priority",
      target: "High",
      enabled: true,
    },
  ],
  views: [],
};

const LINK_KINDS: LinkKind[] = ["Related to", "Blocks", "Duplicate of"];
const LINK_INVERSE: Record<LinkKind, string> = {
  "Related to": "Related to",
  Blocks: "Blocked by",
  "Duplicate of": "Duplicated by",
};
const RULE_FIELDS: Record<Rule["field"], string> = {
  module: "Module",
  category: "Category",
  priority: "Priority",
};
const RULE_ACTIONS: Record<Rule["action"], string> = {
  assign: "Assign to",
  priority: "Set priority to",
  tag: "Add tag",
};
const ruleTargetLabel = (rule: Pick<Rule, "action" | "target">) =>
  rule.action === "assign"
    ? (USERS.find((user) => user.id === rule.target)?.name ?? "a removed member")
    : rule.target;

// Runs the enabled automation rules against a newly created ticket.
const RESPONSE_HOURS: Record<Priority, number> = { Critical: 1, High: 4, Medium: 8, Low: 24 };
const STARTER_STEPS: Record<string, string[]> = {
  Bug: ["Reproduce the problem", "Find the cause", "Fix and verify with the reporter"],
  "Access / Login": ["Confirm the member's identity", "Check role and approval status", "Restore access and confirm"],
  Performance: ["Measure the slow step", "Find the bottleneck", "Confirm the improvement"],
  "Feature Request": ["Clarify the need with the reporter", "Estimate the work", "Decide and reply"],
  Other: ["Clarify what is needed", "Agree next steps with the reporter"],
};
function readEnvironment() {
  const agent = navigator.userAgent;
  const version = (pattern: RegExp) => agent.match(pattern)?.[1] ?? "";
  const browser = /Edg\//.test(agent)
    ? `Edge ${version(/Edg\/(\d+)/)}`
    : /Firefox\//.test(agent)
      ? `Firefox ${version(/Firefox\/(\d+)/)}`
      : /Chrome\//.test(agent)
        ? `Chrome ${version(/Chrome\/(\d+)/)}`
        : /Safari\//.test(agent)
          ? `Safari ${version(/Version\/(\d+)/)}`
          : "Unknown browser";
  const os = /Windows/.test(agent)
    ? "Windows"
    : /Android/.test(agent)
      ? "Android"
      : /iPhone|iPad/.test(agent)
        ? "iOS"
        : /Mac OS X/.test(agent)
          ? "macOS"
          : /Linux/.test(agent)
            ? "Linux"
            : "Unknown system";
  return {
    browser: browser.trim(),
    os,
    screen: `${window.screen.width} × ${window.screen.height}, window ${window.innerWidth} × ${window.innerHeight}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown",
    locale: navigator.language || "Unknown",
  };
}
// Reads category, priority, module and tags out of free text. Used when a
// ticket is raised from somewhere that has no form, such as a chat message.
function inferFromText(text: string, knownTags: string[]) {
  const lower = text.toLowerCase();
  const category = /log ?in|password|access|locked out|permission|cannot reach|can't reach/.test(lower)
    ? "Access / Login"
    : /slow|timeout|latency|late|performance|lag/.test(lower)
      ? "Performance"
      : /error|fail|bug|broken|crash|wrong|incorrect|mismatch|stuck/.test(lower)
        ? "Bug"
        : /feature|would like|could we|please add|request/.test(lower)
          ? "Feature Request"
          : undefined;
  const priority: Priority | undefined = /outage|is down|critical|urgent|all members|all users|production/.test(lower)
    ? "Critical"
    : /blocked|cannot|can't|fails|failing|asap|stuck/.test(lower)
      ? "High"
      : undefined;
  const hints: [RegExp, string][] = [
    [/\bsms\b/, "SMS Management"],
    [/\botp\b|mobile/, "Mobile Banking"],
    [/ledger/, "General Ledger"],
    [/\bloan/, "Loan"],
    [/\btill\b/, "Till Management"],
    [/vault/, "Vault Management"],
    [/fee|commission/, "Fees and Commission"],
  ];
  const module =
    [...MODULES]
      .sort((a, b) => b.length - a.length)
      .find((name) => new RegExp(`\\b${name.toLowerCase().replace(/[^a-z ]/g, ".")}\\b`).test(lower)) ??
    hints.find(([pattern]) => pattern.test(lower))?.[1];
  return { category, priority, module, tags: knownTags.filter((tag) => lower.includes(tag.toLowerCase())) };
}
// Completes a new ticket: who to contact, what they were using, when a reply
// is due, who owns it, and a first checklist. `given` lists what the person
// chose themselves, so those values are left alone.
function enrichTicket(
  ticket: Ticket,
  context: {
    source: TicketSource;
    origin: string;
    reporter: User;
    settings: WorkspaceSettings;
    tickets: Ticket[];
    members: User[];
    given: ("category" | "priority" | "module" | "dueDate")[];
  },
): Ticket {
  const { settings, given } = context;
  const filled: string[] = ["Contact", "Environment", "Response target"];
  const guess = inferFromText(`${ticket.title} ${ticket.description}`, settings.tags);
  let next = { ...ticket };
  if (!given.includes("category") && guess.category) {
    next.category = guess.category;
    filled.push("Category");
  }
  if (!given.includes("priority") && guess.priority) {
    next.priority = guess.priority;
    filled.push("Priority");
  }
  if (!given.includes("module") && guess.module) {
    next.module = guess.module;
    filled.push("Module");
  }
  if (!given.includes("dueDate")) {
    next.dueDate = new Date(new Date(next.createdAt).getTime() + settings.sla[next.priority] * 86400000).toISOString();
    filled.push("Due date");
  }
  const tags = [...new Set([...(next.tags ?? []), ...guess.tags])];
  if (tags.length > (next.tags ?? []).length) filled.push("Tags");
  next.tags = tags;
  next = applyRules(next, settings.rules);
  if (!next.assigneeId) {
    const open = (id: string) =>
      context.tickets.filter((item) => item.assigneeId === id && !["Resolved", "Closed"].includes(item.status)).length;
    const owner = context.members
      .filter((user) => user.status === "Active" && user.role === "Agent" && user.id !== context.reporter.id)
      .sort((a, b) => open(a.id) - open(b.id))[0];
    if (owner) {
      next.assigneeId = owner.id;
      next.status = "Assigned";
      next.history = [
        ...next.history,
        makeHistory(context.reporter.id, `raised this ticket and it was assigned to ${owner.name} automatically (fewest open tickets)`, "assignment", 0),
      ];
      filled.push("Assignee");
    }
  }
  if (!next.subtasks?.length) {
    next.subtasks = (STARTER_STEPS[next.category] ?? STARTER_STEPS.Other).map((text) => ({
      id: crypto.randomUUID(),
      text,
      done: false,
    }));
    filled.push("Checklist");
  }
  if (!(next.watchers ?? []).includes(context.reporter.id)) {
    next.watchers = [...(next.watchers ?? []), context.reporter.id];
    filled.push("Watchers");
  }
  next.meta = {
    source: context.source,
    origin: context.origin,
    contactEmail: context.reporter.email,
    team: context.reporter.team,
    ...readEnvironment(),
    firstResponseDue: new Date(
      new Date(next.createdAt).getTime() + RESPONSE_HOURS[next.priority] * 3600000,
    ).toISOString(),
    autoFilled: filled,
  };
  return next;
}
function applyRules(ticket: Ticket, rules: Rule[]): Ticket {
  let next = ticket;
  for (const rule of rules) {
    if (!rule.enabled || next[rule.field] !== rule.value) continue;
    if (rule.action === "assign") {
      if (next.assigneeId || !USERS.some((user) => user.id === rule.target)) continue;
      next = {
        ...next,
        assigneeId: rule.target,
        status: next.status === "New" ? "Assigned" : next.status,
      };
    } else if (rule.action === "priority") {
      if (next.priority === rule.target) continue;
      next = { ...next, priority: rule.target as Priority };
    } else {
      if ((next.tags ?? []).includes(rule.target)) continue;
      next = { ...next, tags: [...(next.tags ?? []), rule.target] };
    }
    next = {
      ...next,
      history: [
        ...next.history,
        makeHistory(
          next.reporterId,
          `triggered an automation: ${RULE_ACTIONS[rule.action].toLowerCase()} ${ruleTargetLabel(rule)}`,
          rule.action === "assign" ? "assignment" : "status",
          0,
        ),
      ],
    };
  }
  return next;
}

const ARTICLE_CATEGORIES = ["Getting started", "Access & accounts", "Troubleshooting", "Policies"];
const SEED_ARTICLES: Article[] = [
  {
    id: "kb1",
    title: "How to write a ticket that gets resolved quickly",
    category: "Getting started",
    body: "Start with a title that names the screen and the problem, for example “Loan approval: disbursement date not saved”.\n\nIn the description, say what you did, what you expected and what happened instead. Add the account or member number affected and attach a screenshot.\n\nPick the priority honestly. Critical is for issues that stop members from transacting; most requests are Medium.",
    updatedAt: "2026-11-18T09:00:00.000Z",
    authorId: "u1",
    helpful: 14,
    unhelpful: 1,
  },
  {
    id: "kb2",
    title: "Resetting a locked portal account",
    category: "Access & accounts",
    body: "Accounts lock after five failed sign-in attempts. An admin can unlock the account from User Management by opening the profile and choosing Unlock.\n\nIf the user has also forgotten their password, send a reset link from the same screen. The link expires after 30 minutes.\n\nIf the account locks again straight away, check whether a saved password on another device is still retrying.",
    updatedAt: "2026-12-02T14:30:00.000Z",
    authorId: "u2",
    helpful: 22,
    unhelpful: 2,
  },
  {
    id: "kb3",
    title: "Report exports fail or time out",
    category: "Troubleshooting",
    body: "Large exports can time out when the date range covers more than twelve months. Narrow the range and export in two parts.\n\nIf the export fails immediately, confirm the user has the Reports permission for that module.\n\nStill failing? Raise a ticket tagged “export” and include the report name, the date range and the time of the attempt.",
    updatedAt: "2026-12-06T11:15:00.000Z",
    authorId: "u2",
    helpful: 9,
    unhelpful: 0,
  },
  {
    id: "kb4",
    title: "Mobile banking OTP not arriving",
    category: "Troubleshooting",
    body: "First confirm the mobile number on the member profile is correct and includes the country code.\n\nOTP messages are valid for three minutes. If messages arrive late, ask the member to request a new code rather than reuse the old one.\n\nWhen several members report the same delay, raise one Critical ticket and link the others to it as duplicates.",
    updatedAt: "2026-12-08T08:45:00.000Z",
    authorId: "u1",
    helpful: 17,
    unhelpful: 3,
  },
  {
    id: "kb5",
    title: "Priorities and resolution targets",
    category: "Policies",
    body: "Every ticket gets a due date from its priority when it is created. Admins set the targets under Settings, SLA targets.\n\nPutting a ticket On Hold pauses the target. Always give a reason so the reporter knows what the team is waiting for.\n\nA ticket counts as late once the due date passes and it is not Resolved or Closed.",
    updatedAt: "2026-11-25T16:00:00.000Z",
    authorId: "u1",
    helpful: 11,
    unhelpful: 1,
  },
  {
    id: "kb6",
    title: "Who can see internal notes",
    category: "Policies",
    body: "Internal notes are visible to admins and agents only. Reporters never see them, in the ticket or in notifications.\n\nUse internal notes for diagnostics, vendor conversations and anything that names another member’s data.\n\nRegular comments are visible to everyone on the ticket, including watchers.",
    updatedAt: "2026-11-30T10:20:00.000Z",
    authorId: "u2",
    helpful: 6,
    unhelpful: 0,
  },
];

const TAG_COLORS = ["#8b3ff0", "#1677e6", "#0e9bb5", "#12a150", "#d48806", "#f0700a", "#e5342b"];
const tagColor = (tag: string) =>
  TAG_COLORS[[...tag].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TAG_COLORS.length];

function TagChip({ tag, onRemove }: { tag: string; onRemove?: () => void }) {
  return (
    <span className="tag" style={{ "--c": tagColor(tag) } as CSSProperties}>
      {tag}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove tag ${tag}`}>
          <X size={11} />
        </button>
      )}
    </span>
  );
}

const formatMinutes = (minutes: number) => {
  if (!minutes) return "0m";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours}h` : "", rest ? `${rest}m` : ""].filter(Boolean).join(" ");
};

const downloadCsv = (rows: (string | number)[][], filename: string) => {
  const csv = rows
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

type SortKey =
  | "id"
  | "title"
  | "status"
  | "priority"
  | "target"
  | "module"
  | "assignee"
  | "category";
type SortState = { key: SortKey; dir: 1 | -1 } | null;

type NavItem = { id: string; label: string; icon: LucideIcon };

const NAV_TOP: NavItem[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "notifications", label: "Notifications", icon: Bell },
];

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Tickets",
    items: [
      { id: "tickets", label: "All tickets", icon: LifeBuoy },
      { id: "my-tickets", label: "My tickets", icon: UserRound },
      { id: "favorites", label: "Favorites", icon: Star },
    ],
  },
  {
    label: "Workspace",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "calendar", label: "Calendar", icon: CalendarDays },
      { id: "timeline", label: "Timeline", icon: TimelineIcon },
      { id: "reports", label: "Reports", icon: FileText },
      { id: "activity", label: "Activity", icon: Activity },
      { id: "files", label: "Files", icon: Folder },
      { id: "knowledge", label: "Knowledge base", icon: BookOpen },
    ],
  },
  {
    label: "Monitoring",
    items: [
      { id: "servers", label: "Servers", icon: Server },
      { id: "healthchecks", label: "Healthchecks", icon: HeartPulse },
      { id: "banking", label: "Banking operations", icon: Landmark },
      { id: "releases", label: "Releases", icon: Rocket },
    ],
  },
  {
    label: "Incident management",
    items: [
      { id: "incidents", label: "Incidents", icon: Siren },
      { id: "policies", label: "Escalation policies", icon: Route },
      { id: "oncall", label: "On-call", icon: PhoneCall },
    ],
  },
  {
    label: "Team",
    items: [
      { id: "users", label: "Members", icon: Users },
      { id: "settings", label: "Settings", icon: SettingsIcon },
    ],
  },
];

const ALL_NAV: NavItem[] = [...NAV_TOP, ...NAV_GROUPS.flatMap((group) => group.items)];

// What the top-bar search does on each page: filter the page's own list, or
// (jump) offer matching tickets to open when the page has no list to filter.
const PAGE_SEARCH: Record<string, { placeholder: string; jump?: boolean }> = {
  home: { placeholder: "Search tickets", jump: true },
  overview: { placeholder: "Search tickets", jump: true },
  reports: { placeholder: "Search tickets", jump: true },
  inbox: { placeholder: "Search inbox" },
  messages: { placeholder: "Search this conversation" },
  notifications: { placeholder: "Search notifications" },
  tickets: { placeholder: "Search tickets" },
  "my-tickets": { placeholder: "Search my tickets" },
  favorites: { placeholder: "Search favorites" },
  calendar: { placeholder: "Search tickets" },
  timeline: { placeholder: "Search tickets" },
  activity: { placeholder: "Search activity" },
  users: { placeholder: "Search people" },
  files: { placeholder: "Search files" },
  settings: { placeholder: "Search tickets", jump: true },
  knowledge: { placeholder: "Search articles" },
  servers: { placeholder: "Search servers" },
  incidents: { placeholder: "Search incidents" },
  oncall: { placeholder: "Search tickets", jump: true },
  policies: { placeholder: "Search tickets", jump: true },
  healthchecks: { placeholder: "Search healthchecks" },
  banking: { placeholder: "Search anomalies and detection rules" },
  releases: { placeholder: "Search deployments and versions" },
};

function useLocalTickets() {
  const [tickets, setTickets] = useState<Ticket[]>(() => {
    const stored = localStorage.getItem("issudesk-support-tickets");
    if (!stored) return SEED_TICKETS;
    try {
      const parsed = JSON.parse(stored) as Ticket[];
      const seedById = new Map(SEED_TICKETS.map((item) => [item.id, item]));
      return parsed.map((ticket) => {
        const hasLegacyText = /payroll|leave|absence/i.test(
          `${ticket.title} ${ticket.description} ${ticket.module}`,
        );
        if (hasLegacyText && seedById.has(ticket.id)) {
          return { ...seedById.get(ticket.id)!, status: ticket.status, favorite: ticket.favorite };
        }
        if (/payroll|leave/i.test(ticket.module)) {
          return { ...ticket, module: "Fees and Commission" };
        }
        return ticket.tags ? ticket : { ...ticket, ...SEED_EXTRAS[ticket.id] };
      });
    } catch {
      return SEED_TICKETS;
    }
  });
  useEffect(
    () => localStorage.setItem("issudesk-support-tickets", JSON.stringify(tickets)),
    [tickets],
  );
  return [tickets, setTickets] as const;
}

const userById = (id?: string) => USERS.find((user) => user.id === id);
const dateLabel = (value: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
const fullDate = (value: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
const isOverdue = (ticket: Ticket) =>
  new Date(ticket.dueDate) < now && !["Resolved", "Closed"].includes(ticket.status);

const AVATAR_GRADIENTS = [
  "radial-gradient(circle at 30% 25%, #ffe1b3 0%, #ff9a8b 42%, #f06ac0 100%)",
  "radial-gradient(circle at 70% 25%, #c7f0ff 0%, #8fb4ff 45%, #b78bfa 100%)",
  "radial-gradient(circle at 30% 70%, #ffd0e8 0%, #f58fd0 45%, #8f7bff 100%)",
  "radial-gradient(circle at 65% 30%, #d4fbe4 0%, #7fdcc0 45%, #5aa9f5 100%)",
  "radial-gradient(circle at 35% 30%, #fff0b8 0%, #ffb36b 45%, #ff7a8a 100%)",
  "radial-gradient(circle at 60% 65%, #e6d9ff 0%, #b79bff 45%, #6f8cff 100%)",
  "radial-gradient(circle at 30% 30%, #c9f7f2 0%, #79c9e8 45%, #a58bf0 100%)",
  "radial-gradient(circle at 70% 70%, #ffd9c7 0%, #ff9fb0 45%, #c48bf5 100%)",
];

const avatarGradient = (id: string) =>
  AVATAR_GRADIENTS[(Number(id.replace(/\D/g, "")) || 0) % AVATAR_GRADIENTS.length];

export function Avatar({ user, size = "md" }: { user?: User; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={`avatar avatar-${size} ${user ? "" : "avatar-empty"}`}
      style={user ? { background: avatarGradient(user.id) } : undefined}
      title={user?.name ?? "Unassigned"}
    />
  );
}

function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`priority priority-${priority.toLowerCase()}`}>
      <span />
      {priority}
    </span>
  );
}

function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`status status-${status.toLowerCase().replaceAll(" ", "-")}`}>
      <i />
      {status}
    </span>
  );
}

const shortSpan = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
};

// How a ticket stands against its due date, in the words the table shows.
const targetInfo = (ticket: Ticket): { label: string; tone: "late" | "soon" | "muted" } => {
  if (["Resolved", "Closed"].includes(ticket.status)) return { label: "Done", tone: "muted" };
  if (ticket.status === "On Hold") return { label: "Paused", tone: "muted" };
  const diff = new Date(ticket.dueDate).getTime() - now.getTime();
  if (diff < 0) return { label: `Late ${shortSpan(-diff)}`, tone: "late" };
  return { label: `Due in ${shortSpan(diff)}`, tone: diff < 48 * 3600000 ? "soon" : "muted" };
};

const ACCENT_THEMES: { id: AccentTheme; label: string; color: string }[] = [
  { id: "blue", label: "Blue", color: "#2563eb" },
  { id: "indigo", label: "Indigo", color: "#4f46e5" },
  { id: "emerald", label: "Emerald", color: "#059669" },
  { id: "violet", label: "Violet", color: "#7c3aed" },
  { id: "rose", label: "Rose", color: "#e11d48" },
];

function Sidebar({
  page,
  setPage,
  open,
  setOpen,
  collapsed,
  setCollapsed,
  onHelp,
  onSearch,
  badges,
  resolvedTheme,
  onToggleTheme,
  currentUser,
  onProfile,
  onSignOut,
}: {
  page: string;
  setPage: (page: string) => void;
  open: boolean;
  setOpen: (value: boolean) => void;
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
  onHelp: () => void;
  onSearch: () => void;
  badges: Record<string, number>;
  resolvedTheme: "light" | "dark";
  onToggleTheme: () => void;
  currentUser: User;
  onProfile: () => void;
  onSignOut: () => void;
}) {
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const navigate = (id: string) => {
    setPage(id);
    setOpen(false);
  };
  const renderItem = (item: NavItem) => (
    <button
      key={item.id}
      className={`nav-item ${page === item.id ? "active" : ""}`}
      onClick={() => navigate(item.id)}
      title={item.label}
    >
      <item.icon size={16} strokeWidth={1.75} />
      <span>{item.label}</span>
      {badges[item.id] ? <b>{badges[item.id]}</b> : null}
    </button>
  );
  return (
    <>
      {open && (
        <button className="sidebar-scrim" onClick={() => setOpen(false)} aria-label="Close menu" />
      )}
      <aside className={`sidebar ${open ? "sidebar-open" : ""} ${collapsed ? "collapsed" : ""}`}>
        <div className="sidebar-head">
          <button className="workspace-switch" onClick={() => navigate("home")} title="IssuDesk">
            <i className="brand-mark" />
            <span>IssuDesk</span>
            <ChevronsUpDown size={14} />
          </button>
          <button
            className="icon-button sidebar-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <PanelLeft size={16} strokeWidth={1.75} />
          </button>
        </div>
        <button className="sidebar-search" onClick={onSearch} title="Search">
          <Search size={16} strokeWidth={1.75} />
          <span>Search</span>
          <kbd>⌘</kbd>
          <kbd>K</kbd>
        </button>
        <nav className="sidebar-nav">
          <div className="nav-section">{NAV_TOP.map(renderItem)}</div>
          {NAV_GROUPS.map((group) => {
            const closed = closedGroups[group.label];
            return (
              <div key={group.label}>
                <button
                  className={`nav-label ${closed ? "closed" : ""}`}
                  onClick={() =>
                    setClosedGroups((current) => ({ ...current, [group.label]: !closed }))
                  }
                >
                  {group.label} <ChevronDown size={12} />
                </button>
                {!closed && <div className="nav-section">{group.items.map(renderItem)}</div>}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <button className="nav-item" onClick={onToggleTheme} title="Toggle theme">
            <IconSwap swapKey={resolvedTheme}>
              {resolvedTheme === "dark" ? (
                <Sun size={16} strokeWidth={1.75} />
              ) : (
                <Moon size={16} strokeWidth={1.75} />
              )}
            </IconSwap>
            <span>{resolvedTheme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
          <button className="nav-item" onClick={onHelp} title="Help & support">
            <CircleHelp size={16} strokeWidth={1.75} />
            <span>Help & support</span>
          </button>
          <ProfileMenu
            user={currentUser}
            onProfile={onProfile}
            onNavigate={navigate}
            onShortcuts={onHelp}
            onSignOut={onSignOut}
          />
        </div>
      </aside>
    </>
  );
}

function Header({
  page,
  setSidebarOpen,
  search,
  setSearch,
  searchRef,
  jumpResults,
  onJump,
  onNew,
  onNotifications,
  hasUnread,
  notifications,
  onOpenNotification,
  onMarkAllRead,
  themeMode,
  setThemeMode,
  accent,
  setAccent,
  resolvedTheme,
}: {
  page: string;
  setSidebarOpen: (value: boolean) => void;
  search: string;
  setSearch: (value: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  jumpResults: Ticket[] | null;
  onJump: (ticket: Ticket) => void;
  onNew: () => void;
  onNotifications: () => void;
  hasUnread: boolean;
  notifications: NotificationItem[];
  onOpenNotification: (id: string) => void;
  onMarkAllRead: () => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  accent: AccentTheme;
  setAccent: (accent: AccentTheme) => void;
  resolvedTheme: "light" | "dark";
}) {
  const [themeOpen, setThemeOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifUnreadOnly, setNotifUnreadOnly] = useState(false);
  const unreadItems = notifications.filter((item) => item.unread);
  const listed = (notifUnreadOnly ? unreadItems : notifications).slice(0, 5);
  const meta = ALL_NAV.find((item) => item.id === page) ?? ALL_NAV[0];
  const searchMeta = PAGE_SEARCH[page] ?? PAGE_SEARCH.tickets;
  return (
    <header className="topbar">
      <button
        className="icon-button menu-button"
        onClick={() => setSidebarOpen(true)}
        aria-label="Open menu"
      >
        <Menu size={18} />
      </button>
      <div className="topbar-title">
        <meta.icon size={17} strokeWidth={1.75} />
        <h1>{meta.label}</h1>
      </div>
      <div className="topbar-search">
        <Search size={16} strokeWidth={1.75} />
        <input
          ref={searchRef}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              const input = event.currentTarget;
              dissolveClear(input, () => {
                setSearch("");
                input.blur();
              });
            }
            if (event.key === "Enter" && jumpResults?.[0]) onJump(jumpResults[0]);
          }}
          placeholder={searchMeta.placeholder}
          aria-label={searchMeta.placeholder}
        />
        {search && (
          <button
            className="icon-button"
            onClick={() => dissolveClear(searchRef.current, () => setSearch(""))}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
        {jumpResults && (
          <div className="jump-menu">
            {jumpResults.map((ticket) => (
              <button key={ticket.id} onClick={() => onJump(ticket)}>
                <span>{ticket.id}</span>
                <b>{ticket.title}</b>
                <StatusBadge status={ticket.status} />
              </button>
            ))}
            {jumpResults.length === 0 && <p>No ticket matches “{search.trim()}”.</p>}
          </div>
        )}
      </div>
      <div className="topbar-actions">
        <div className="theme-control">
          <button
            type="button"
            className="icon-button"
            title="Theme & appearance"
            aria-label="Theme & appearance"
            onClick={() => setThemeOpen((open) => !open)}
          >
            {resolvedTheme === "dark" ? (
              <Moon size={16} strokeWidth={1.75} />
            ) : (
              <Palette size={16} strokeWidth={1.75} />
            )}
          </button>
          {themeOpen && (
            <>
              <div className="theme-backdrop" onClick={() => setThemeOpen(false)} />
              <div className="theme-popover">
                <div className="theme-popover-section">
                  <span>Appearance</span>
                  <div className="theme-mode-group">
                    {(
                      [
                        ["light", "Light", Sun],
                        ["dark", "Dark", Moon],
                        ["system", "System", Monitor],
                      ] as const
                    ).map(([mode, label, Icon]) => (
                      <button
                        key={mode}
                        type="button"
                        className={themeMode === mode ? "active" : ""}
                        onClick={() => setThemeMode(mode)}
                      >
                        <Icon size={14} /> {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="theme-popover-section">
                  <span>Accent color</span>
                  <div className="theme-swatches">
                    {ACCENT_THEMES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        className={`theme-swatch ${accent === item.id ? "active" : ""}`}
                        style={{ background: item.color }}
                        onClick={() => setAccent(item.id)}
                      >
                        {accent === item.id && <Check size={13} color="white" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
        <div className="theme-control">
          <button
            className="icon-button notification-button"
            onClick={() => setNotifOpen((open) => !open)}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            title="Notifications"
          >
            <Bell size={16} strokeWidth={1.75} />
            {hasUnread && <i />}
          </button>
          {notifOpen && (
            <>
              <div className="theme-backdrop" onClick={() => setNotifOpen(false)} />
              <div className="notif-popover" role="dialog" aria-label="Notifications">
                <header>
                  <b>Notifications</b>
                  {unreadItems.length > 0 && <em>{unreadItems.length} new</em>}
                  <span />
                  <button
                    className="text-button"
                    onClick={onMarkAllRead}
                    disabled={unreadItems.length === 0}
                  >
                    <Check size={14} /> Mark all as read
                  </button>
                </header>
                <div className="segmented-tabs notif-filter">
                  <button
                    className={!notifUnreadOnly ? "active" : ""}
                    onClick={() => setNotifUnreadOnly(false)}
                  >
                    All <span>{notifications.length}</span>
                  </button>
                  <button
                    className={notifUnreadOnly ? "active" : ""}
                    onClick={() => setNotifUnreadOnly(true)}
                  >
                    Unread <span>{unreadItems.length}</span>
                  </button>
                </div>
                <div className="notif-list">
                  {listed.map((item) => {
                    const Icon = NOTIFICATION_ICONS[item.kind];
                    return (
                      <button
                        key={item.id}
                        className={`notif-item ${item.unread ? "unread" : ""}`}
                        onClick={() => {
                          setNotifOpen(false);
                          onOpenNotification(item.id);
                        }}
                      >
                        <span className={`feed-icon kind-${item.kind}`}>
                          <Icon size={16} strokeWidth={1.75} />
                        </span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <time>{item.time}</time>
                        </div>
                        {item.unread && <i className="notif-dot" />}
                      </button>
                    );
                  })}
                  {listed.length === 0 && <p className="notif-empty">You're all caught up.</p>}
                </div>
                <footer>
                  <button
                    onClick={() => {
                      setNotifOpen(false);
                      onNotifications();
                    }}
                  >
                    View all notifications <ArrowUpRight size={14} />
                  </button>
                </footer>
              </div>
            </>
          )}
        </div>
        <button className="button button-primary" onClick={onNew}>
          <Plus size={15} /> New ticket
        </button>
      </div>
    </header>
  );
}

type TabItem<T extends string> = {
  id: T;
  label: string;
  count?: number;
  icon?: LucideIcon;
  danger?: boolean;
};

export function Tabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          role="tab"
          aria-selected={value === item.id}
          className={`tab ${value === item.id ? "active" : ""}`}
          onClick={() => onChange(item.id)}
        >
          {item.icon && <item.icon size={15} strokeWidth={1.75} />}
          {item.label}
          {item.count !== undefined && (
            <em className={item.danger && item.count > 0 ? "danger" : ""}>{item.count}</em>
          )}
        </button>
      ))}
    </div>
  );
}

export function StatStrip({
  items,
}: {
  items: { label: string; value: ReactNode; hint: ReactNode; tone?: string }[];
}) {
  return (
    <section className="stat-strip">
      {items.map((item) => (
        <div className="stat" key={item.label}>
          <span>{item.label}</span>
          <strong
            className={`${item.tone ?? ""} pop`}
            key={/^\d+%?$/.test(String(item.value)) ? String(item.value) : "value"}
          >
            {item.value}
          </strong>
          <small>{item.hint}</small>
        </div>
      ))}
    </section>
  );
}

function CheckBox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={`check ${checked ? "checked" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        onChange();
      }}
    >
      {checked && <Check size={11} strokeWidth={3} />}
    </button>
  );
}

function PrioritySignal({ priority }: { priority: Priority }) {
  if (priority === "Critical") {
    return (
      <span className="priority-urgent" title="Critical priority">
        !
      </span>
    );
  }
  const level = priority === "High" ? 3 : priority === "Medium" ? 2 : 1;
  return (
    <span className="priority-bars" title={`${priority} priority`}>
      <i className={level >= 1 ? "on" : ""} />
      <i className={level >= 2 ? "on" : ""} />
      <i className={level >= 3 ? "on" : ""} />
    </span>
  );
}

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const shortDueLabel = (value: string) => {
  const due = new Date(value);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (isSameDay(due, now)) return "Today";
  if (isSameDay(due, tomorrow)) return "Tomorrow";
  const diffDays = Math.ceil((due.getTime() - now.getTime()) / 86400000);
  if (diffDays > 0 && diffDays <= 6) {
    return new Intl.DateTimeFormat("en", { weekday: "short" }).format(due);
  }
  return dateLabel(value);
};

const fullDateYear = (value: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value),
  );

const relativeTimeLabel = (value: string) => {
  const diffMs = Math.max(0, now.getTime() - new Date(value).getTime());
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

const STATUS_PROGRESS: Record<Status, number> = {
  New: 10,
  Assigned: 22,
  "On Hold": 32,
  "In Progress": 54,
  "In Review": 78,
  Resolved: 95,
  Closed: 100,
};

function Dashboard({
  tickets,
  onSelect,
  currentUser,
  onNavigate,
  onNewTicket,
  onNewTask,
  onInvite,
  onToggleComplete,
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
  currentUser: User;
  onNavigate: (page: string) => void;
  onNewTicket: () => void;
  onNewTask: () => void;
  onInvite: () => void;
  onToggleComplete: (ticket: Ticket) => void;
}) {
  const [taskTab, setTaskTab] = useState<"Upcoming" | "Overdue" | "Completed">("Upcoming");

  const active = tickets.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status));
  const atRisk = active.filter((ticket) => isOverdue(ticket) || ticket.status === "On Hold");
  const overdue = tickets.filter(isOverdue);
  const completed = tickets.filter((ticket) => ["Resolved", "Closed"].includes(ticket.status));
  const myAssigned = active.filter((ticket) => ticket.assigneeId === currentUser.id);

  const myTasksPool = tickets.filter(
    (ticket) => ticket.assigneeId === currentUser.id || ticket.reporterId === currentUser.id,
  );
  const upcomingTasks = myTasksPool.filter(
    (ticket) => !["Resolved", "Closed"].includes(ticket.status) && !isOverdue(ticket),
  );
  const overdueTasks = myTasksPool.filter(isOverdue);
  const completedTasks = myTasksPool.filter((ticket) =>
    ["Resolved", "Closed"].includes(ticket.status),
  );
  const displayedTasks =
    taskTab === "Upcoming"
      ? upcomingTasks
      : taskTab === "Overdue"
        ? overdueTasks
        : completedTasks;

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const weekEnd = new Date(now);
  weekEnd.setDate(now.getDate() + 7);

  const openDeadlines = active
    .slice()
    .sort((a, b) => +new Date(a.dueDate) - +new Date(b.dueDate));
  const dueToday = openDeadlines.filter((ticket) => isSameDay(new Date(ticket.dueDate), now));
  const dueTomorrow = openDeadlines.filter((ticket) =>
    isSameDay(new Date(ticket.dueDate), tomorrow),
  );
  const dueThisWeek = openDeadlines.filter((ticket) => {
    const due = new Date(ticket.dueDate);
    return !isSameDay(due, now) && !isSameDay(due, tomorrow) && due > tomorrow && due <= weekEnd;
  });
  const laterCount = openDeadlines.filter((ticket) => new Date(ticket.dueDate) > weekEnd).length;

  const progressTickets = active.slice(0, 5);

  const recentEvents = tickets
    .flatMap((ticket) => ticket.history.map((item) => ({ ...item, ticket })))
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 5);

  return (
    <div className="page home-dashboard">
      <div className="tabbar">
        <div className="tabbar-lead">
          <b>Good morning, {currentUser.name.split(" ")[0]}</b>
          <span>Thursday, December 10</span>
        </div>
        <div className="tabbar-actions">
          <button className="button" onClick={onInvite}>
            <UserPlus size={15} /> Invite member
          </button>
          <button className="button" onClick={onNewTicket}>
            <FolderPlus size={15} /> New ticket
          </button>
          <button className="button button-primary" onClick={onNewTask}>
            <Plus size={15} /> New task
          </button>
        </div>
      </div>

      <StatStrip
        items={[
          { label: "Active tickets", value: active.length, hint: `${atRisk.length} at risk` },
          {
            label: "All tickets",
            value: tickets.length,
            hint: `${myAssigned.length} assigned to you`,
          },
          { label: "Completed", value: completed.length, hint: "Resolved or closed" },
          {
            label: "Overdue",
            value: overdue.length,
            hint: overdue.length ? "Need attention" : "Nothing late",
            tone: overdue.length ? "tone-red" : "",
          },
        ]}
      />

      <div className="home-grid">
        <div className="home-col">
          <section className="panel home-panel">
            <div className="home-panel-head">
              <h2>My tasks</h2>
              <div className="home-panel-actions">
                <div className="segmented-tabs">
                  {(
                    [
                      ["Upcoming", upcomingTasks.length],
                      ["Overdue", overdueTasks.length],
                      ["Completed", completedTasks.length],
                    ] as const
                  ).map(([label, count]) => (
                    <button
                      key={label}
                      className={taskTab === label ? "active" : ""}
                      onClick={() => setTaskTab(label)}
                    >
                      {label} <span>{count}</span>
                    </button>
                  ))}
                </div>
                <button
                  className="icon-button"
                  title="View all my tickets"
                  onClick={() => onNavigate("my-tickets")}
                >
                  <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
            <div className="home-task-list">
              {displayedTasks.slice(0, 6).map((ticket) => {
                const done = ["Resolved", "Closed"].includes(ticket.status);
                const onHold = ticket.status === "On Hold";
                const dueText = shortDueLabel(ticket.dueDate);
                return (
                  <div
                    className="home-task-row"
                    key={ticket.id}
                    onClick={() => onSelect(ticket)}
                  >
                    <button
                      type="button"
                      className={`task-check ${done ? "checked" : ""}`}
                      aria-label={done ? "Reopen ticket" : "Complete ticket"}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleComplete(ticket);
                      }}
                    >
                      {done && <Check size={10} />}
                    </button>
                    <span
                      className={`task-ring ${
                        done ? "done" : onHold ? "hold" : ticket.status === "In Progress" ? "progress" : ""
                      }`}
                    >
                      {onHold && <i />}
                    </span>
                    <span className="home-task-title">{ticket.title}</span>
                    <span className="home-task-module">
                      <i style={{ background: moduleColor(ticket.module) }} />
                      {ticket.module}
                    </span>
                    <PrioritySignal priority={ticket.priority} />
                    <span
                      className={`home-task-due ${
                        isOverdue(ticket) ? "overdue" : dueText === "Today" ? "today" : ""
                      }`}
                    >
                      {dueText}
                    </span>
                  </div>
                );
              })}
              {displayedTasks.length === 0 && (
                <div className="home-empty-inline">
                  No {taskTab.toLowerCase()} tasks assigned or reported by you.
                </div>
              )}
            </div>
          </section>

          <section className="panel home-panel">
            <div className="home-panel-head">
              <h2>Tickets progress</h2>
              <button className="home-link-btn" onClick={() => onNavigate("tickets")}>
                All tickets
              </button>
            </div>
            <div className="table-wrap">
              <table className="tickets-progress-table">
                <thead>
                  <tr>
                    <th>Tickets</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th />
                    <th>Due</th>
                    <th>Team</th>
                  </tr>
                </thead>
                <tbody>
                  {progressTickets.map((ticket) => {
                    const risk = isOverdue(ticket) || ticket.status === "On Hold";
                    const progress = STATUS_PROGRESS[ticket.status];
                    const statusLabel = risk ? "At Risk" : ticket.status;
                    const dotColor = risk
                      ? "#dc2626"
                      : ticket.status === "In Progress" || ticket.status === "In Review"
                        ? "#2563eb"
                        : ticket.status === "Resolved"
                          ? "#16a34a"
                          : "#6b7280";
                    const teamIds = Array.from(
                      new Set(
                        [
                          ticket.reporterId,
                          ticket.assigneeId,
                          ...ticket.history.map((h) => h.authorId),
                        ].filter(Boolean) as string[],
                      ),
                    ).slice(0, 3);
                    const color = moduleColor(ticket.module);
                    return (
                      <tr key={ticket.id} onClick={() => onSelect(ticket)}>
                        <td>
                          <div className="progress-ticket-cell">
                            <span
                              className="progress-ticket-icon"
                              style={{ background: `${color}18`, color }}
                            >
                              <TicketCheck size={15} />
                            </span>
                            <div>
                              <b>{ticket.title}</b>
                              <small>{ticket.module}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="progress-status-pill">
                            <i style={{ background: dotColor }} />
                            {statusLabel}
                          </span>
                        </td>
                        <td className="progress-bar-cell">
                          <div className="progress-track">
                            <i style={{ width: `${progress}%` }} />
                          </div>
                        </td>
                        <td className="progress-pct">{progress}%</td>
                        <td className="progress-due">{fullDateYear(ticket.dueDate)}</td>
                        <td>
                          <div className="avatar-stack">
                            {teamIds.map((id) => (
                              <Avatar key={id} user={userById(id)} size="sm" />
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="home-col">
          <section className="panel home-panel">
            <div className="home-panel-head">
              <h2>Upcoming deadlines</h2>
              <button className="home-link-btn" onClick={() => onNavigate("calendar")}>
                <CalendarDays size={14} /> Calendar
              </button>
            </div>
            <div className="deadlines-body">
              {[
                { label: "Today", items: dueToday },
                { label: "Tomorrow", items: dueTomorrow },
                { label: "This week", items: dueThisWeek.slice(0, 4) },
              ].map(
                (group) =>
                  group.items.length > 0 && (
                    <div className="deadline-group" key={group.label}>
                      <div className="deadline-group-title">
                        <span>{group.label}</span>
                        <b>{group.items.length}</b>
                      </div>
                      {group.items.map((ticket) => (
                        <button
                          type="button"
                          className="deadline-item"
                          key={ticket.id}
                          onClick={() => onSelect(ticket)}
                        >
                          <i
                            className="deadline-dot"
                            style={{ background: moduleColor(ticket.module) }}
                          />
                          <span>{ticket.title}</span>
                          <PrioritySignal priority={ticket.priority} />
                          <Avatar user={userById(ticket.assigneeId ?? ticket.reporterId)} size="sm" />
                        </button>
                      ))}
                    </div>
                  ),
              )}
              {(dueThisWeek.length > 4 || laterCount > 0) && (
                <button
                  type="button"
                  className="deadlines-more"
                  onClick={() => onNavigate("calendar")}
                >
                  +{Math.max(0, dueThisWeek.length - 4) + laterCount} more
                </button>
              )}
            </div>
          </section>

          <section className="panel home-panel">
            <div className="home-panel-head">
              <h2>Recent activity</h2>
              <button className="home-link-btn" onClick={() => onNavigate("activity")}>
                View all
              </button>
            </div>
            <div className="home-activity-feed">
              {recentEvents.map((event) => {
                const actor = userById(event.authorId);
                return (
                  <button
                    type="button"
                    className="home-activity-item"
                    key={event.id}
                    onClick={() => onSelect(event.ticket)}
                  >
                    <Avatar user={actor} size="sm" />
                    <div className="home-activity-text">
                      <p>
                        <b>{event.authorId === currentUser.id ? "You" : actor?.name}</b>{" "}
                        {event.text} in <span>{event.ticket.module}</span>
                      </p>
                    </div>
                    <time>{relativeTimeLabel(event.at)}</time>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function OverviewPage({
  tickets,
  members,
  onSelect,
  onNavigate,
}: {
  tickets: Ticket[];
  members: User[];
  onSelect: (ticket: Ticket) => void;
  onNavigate: (page: string) => void;
}) {
  const [range, setRange] = useState("30");
  const scoped = tickets.filter((ticket) => {
    if (range === "all") return true;
    const ageDays = Math.abs((now.getTime() - new Date(ticket.createdAt).getTime()) / 86400000);
    return ageDays <= Number(range);
  });
  const active = scoped.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status));
  const resolved = scoped.filter((ticket) => ["Resolved", "Closed"].includes(ticket.status));
  const overdue = scoped.filter(isOverdue);
  const criticalOrOverdue = scoped.filter(
    (ticket) => ticket.priority === "Critical" || isOverdue(ticket),
  );
  const slaRate = scoped.length
    ? Math.round(((scoped.length - overdue.length) / scoped.length) * 100)
    : 100;
  const resolutionRate = scoped.length ? Math.round((resolved.length / scoped.length) * 100) : 0;
  const maxStage = Math.max(
    ...STATUSES.map((status) => scoped.filter((ticket) => ticket.status === status).length),
    1,
  );
  const activeAgents = members.filter(
    (user) => user.role !== "Reporter" && user.status !== "Deactivated",
  );
  const moduleCounts = Array.from(new Set(scoped.map((ticket) => ticket.module)))
    .map((mod) => ({
      module: mod,
      count: scoped.filter((ticket) => ticket.module === mod).length,
      open: active.filter((ticket) => ticket.module === mod).length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return (
    <div className="page dashboard overview-page">
      <div className="tabbar">
        <Tabs
          value={range}
          onChange={setRange}
          items={[
            { id: "7", label: "Last 7 days" },
            { id: "30", label: "Last 30 days" },
            { id: "all", label: "All time" },
          ]}
        />
        <div className="tabbar-actions">
          <button className="button" onClick={() => onNavigate("reports")}>
            <FileText size={15} /> Full report
          </button>
        </div>
      </div>

      <StatStrip
        items={[
          {
            label: "Open backlog",
            value: active.length,
            hint: `${scoped.length} total in period`,
          },
          {
            label: "SLA compliance",
            value: `${slaRate}%`,
            hint: `${overdue.length} overdue right now`,
          },
          {
            label: "Resolution rate",
            value: `${resolutionRate}%`,
            hint: `${resolved.length} resolved or closed`,
          },
          {
            label: "Critical & overdue",
            value: criticalOrOverdue.length,
            hint: "Needs triage",
            tone: criticalOrOverdue.length ? "tone-red" : "",
          },
        ]}
      />

      <div className="dashboard-grid">
        <section className="panel stage-panel">
          <div className="panel-heading">
            <div>
              <h2>Tickets by stage</h2>
              <p>Current distribution across workflow statuses</p>
            </div>
            <button className="text-button" onClick={() => onNavigate("tickets")}>
              Explore tickets
            </button>
          </div>
          <div className="stage-chart">
            {STATUSES.map((status) => {
              const count = scoped.filter((ticket) => ticket.status === status).length;
              return (
                <div className="stage-row" key={status}>
                  <span>{status}</span>
                  <div className="bar-track">
                    <i style={{ width: `${count ? Math.max(8, (count / maxStage) * 100) : 0}%` }} />
                  </div>
                  <b>{count}</b>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel assignee-panel">
          <div className="panel-heading">
            <div>
              <h2>Team workload</h2>
              <p>Active open tickets per workspace member</p>
            </div>
            <button className="text-button" onClick={() => onNavigate("users")}>
              Manage users
            </button>
          </div>
          <div className="assignee-list">
            {activeAgents.map((user) => {
              const count = active.filter((ticket) => ticket.assigneeId === user.id).length;
              return (
                <div className="assignee-row" key={user.id}>
                  <Avatar user={user} />
                  <div>
                    <b>{user.name}</b>
                    <span>{user.id === "u1" ? "Owner" : user.role === "Agent" ? "User" : user.role}</span>
                  </div>
                  <div className="load">
                    <span>
                      <i style={{ width: `${Math.min(count * 25, 100)}%` }} />
                    </span>
                    <b>{count}</b>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="panel overview-modules-panel">
        <div className="panel-heading">
          <div>
            <h2>Top areas / modules</h2>
            <p>Where support volume is concentrated across core system modules</p>
          </div>
          <button className="text-button" onClick={() => onNavigate("reports")}>
            Module breakdown <ChevronRight size={14} />
          </button>
        </div>
        <div className="overview-module-grid">
          {moduleCounts.map((item) => (
            <div className="overview-module-card" key={item.module}>
              <div className="overview-module-top">
                <i style={{ background: moduleColor(item.module) }} />
                <b>{item.module}</b>
              </div>
              <div className="overview-module-stats">
                <span>
                  <strong>{item.count}</strong> total
                </span>
                <span>
                  <strong>{item.open}</strong> open
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Needs attention</h2>
            <p>Critical and overdue tickets across the workspace</p>
          </div>
          <button className="text-button" onClick={() => onNavigate("tickets")}>
            View all <ChevronRight size={14} />
          </button>
        </div>
        <TicketTable tickets={criticalOrOverdue.slice(0, 6)} onSelect={onSelect} compact />
      </section>
    </div>
  );
}

function TicketTable({
  tickets,
  onSelect,
  compact = false,
  picked,
  onTogglePick,
  onToggleAll,
  sort,
  onSort,
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
  compact?: boolean;
  picked?: string[];
  onTogglePick?: (id: string) => void;
  onToggleAll?: () => void;
  sort?: SortState;
  onSort?: (key: SortKey) => void;
}) {
  const selectable = Boolean(picked && onTogglePick && onToggleAll);
  const head = (key: SortKey, Icon: LucideIcon, label: string) => (
    <th
      aria-sort={sort?.key === key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
    >
      {onSort ? (
        <button className="th-sort" onClick={() => onSort(key)} title={`Sort by ${label}`}>
          <Icon size={15} />
          {label}
          {sort?.key === key &&
            (sort.dir === 1 ? (
              <ArrowUp className="sort-arrow" size={13} />
            ) : (
              <ArrowDown className="sort-arrow" size={13} />
            ))}
        </button>
      ) : (
        <>
          <Icon size={15} />
          {label}
        </>
      )}
    </th>
  );
  return (
    <div className="table-wrap">
      <table className="data-table ticket-table">
        <thead>
          <tr>
            {selectable && (
              <th className="col-check">
                <CheckBox
                  checked={tickets.length > 0 && picked!.length === tickets.length}
                  onChange={onToggleAll!}
                  label="Select all tickets"
                />
              </th>
            )}
            <th className="col-num" />
            {head("id", Hash, "Ticket")}
            {head("title", AlignLeft, "Subject")}
            {head("status", CircleDot, "Status")}
            {head("priority", Gauge, "Priority")}
            {head("target", Timer, "Target")}
            {!compact && head("module", Boxes, "Module")}
            {head("assignee", CircleUser, "Assignee")}
            {!compact && head("category", Tag, "Category")}
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket, index) => {
            const target = targetInfo(ticket);
            const isPicked = picked?.includes(ticket.id) ?? false;
            return (
              <tr
                key={ticket.id}
                className={isPicked ? "is-picked" : ""}
                onClick={() => onSelect(ticket)}
              >
                {selectable && (
                  <td className="col-check">
                    <CheckBox
                      checked={isPicked}
                      onChange={() => onTogglePick!(ticket.id)}
                      label={`Select ${ticket.id}`}
                    />
                  </td>
                )}
                <td className="col-num">{index + 1}</td>
                <td>
                  <span className="ticket-ref">
                    <i className={`pdot pdot-${ticket.priority.toLowerCase()}`} />
                    {ticket.id}
                    {ticket.favorite && <Star size={12} fill="currentColor" />}
                  </span>
                </td>
                <td>
                  <span className="subject-cell">
                    <span className="cell-title">{ticket.title}</span>
                    {!compact && ticket.tags?.map((tag) => <TagChip key={tag} tag={tag} />)}
                  </span>
                </td>
                <td>
                  <StatusBadge status={ticket.status} />
                </td>
                <td>
                  <PriorityBadge priority={ticket.priority} />
                </td>
                <td>
                  <span className={`target target-${target.tone}`}>{target.label}</span>
                </td>
                {!compact && (
                  <td>
                    <span className="module-cell">
                      <i style={{ background: moduleColor(ticket.module) }} />
                      {ticket.module}
                    </span>
                  </td>
                )}
                <td>
                  <span className="person-cell">
                    <Avatar user={userById(ticket.assigneeId)} size="sm" />
                    {userById(ticket.assigneeId)?.name ?? "Unassigned"}
                  </span>
                </td>
                {!compact && <td className="muted-cell">{ticket.category}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {tickets.length === 0 && (
        <EmptyState
          title="No tickets found"
          text="Try adjusting your filters or create a new ticket."
        />
      )}
    </div>
  );
}

function TicketsPage({
  tickets,
  setTickets,
  onSelect,
  currentUser,
  initialMode = "all",
  query,
  tagOptions,
  views,
  onSaveView,
  onDeleteView,
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  onSelect: (ticket: Ticket) => void;
  currentUser: User;
  initialMode?: "all" | "mine" | "favorites";
  query: string;
  tagOptions: string[];
  views: SavedView[];
  onSaveView: (view: SavedView) => void;
  onDeleteView: (id: string) => void;
}) {
  const [view, setView] = useState<"list" | "board">("list");
  const [status, setStatus] = useState<"All" | Status>("All");
  const [priority, setPriority] = useState("All");
  const [assignee, setAssignee] = useState("All");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [tagFilter, setTagFilter] = useState("All");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sort, setSort] = useState<SortState>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const activeFilters = [priority, assignee, moduleFilter, tagFilter].filter(
    (value) => value !== "All",
  ).length;
  const [viewName, setViewName] = useState("");
  const applyView = (view: SavedView) => {
    setStatus(view.status);
    setPriority(view.priority);
    setAssignee(initialMode === "mine" ? "All" : view.assignee);
    setModuleFilter(view.module);
    setTagFilter(view.tag);
  };
  const isCurrentView = (view: SavedView) =>
    view.status === status &&
    view.priority === priority &&
    view.assignee === assignee &&
    view.module === moduleFilter &&
    view.tag === tagFilter;
  const clearFilters = () => {
    setPriority("All");
    setAssignee("All");
    setModuleFilter("All");
    setTagFilter("All");
  };
  // Everything this view covers before the status tab narrows it.
  const scoped = tickets.filter((ticket) => {
    if (initialMode === "mine" && ticket.assigneeId !== currentUser.id) return false;
    if (initialMode === "favorites" && !ticket.favorite) return false;
    return (
      (priority === "All" || ticket.priority === priority) &&
      (assignee === "All" ||
        (assignee === "none" ? !ticket.assigneeId : ticket.assigneeId === assignee)) &&
      (moduleFilter === "All" || ticket.module === moduleFilter) &&
      (tagFilter === "All" || (ticket.tags ?? []).includes(tagFilter)) &&
      `${ticket.id} ${ticket.title} ${ticket.module} ${(ticket.tags ?? []).join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const sortValue = (ticket: Ticket, key: SortKey): string | number => {
    if (key === "id") return ticket.id;
    if (key === "title") return ticket.title.toLowerCase();
    if (key === "status") return STATUSES.indexOf(ticket.status);
    if (key === "priority") return PRIORITIES.indexOf(ticket.priority);
    if (key === "target") return new Date(ticket.dueDate).getTime();
    if (key === "module") return ticket.module;
    if (key === "assignee") return userById(ticket.assigneeId)?.name ?? "~";
    return ticket.category;
  };
  const filtered = scoped
    .filter((ticket) => status === "All" || ticket.status === status)
    .sort((a, b) => {
      if (!sort) return 0;
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      return (left < right ? -1 : left > right ? 1 : 0) * sort.dir;
    });
  // Same column again: ascending, then descending, then back to the default order.
  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current?.key !== key ? { key, dir: 1 } : current.dir === 1 ? { key, dir: -1 } : null,
    );
  const updateStatus = (ticketId: string, nextStatus: Status) => {
    const ticket = tickets.find((item) => item.id === ticketId);
    if (!ticket || ticket.status === nextStatus) return;
    let holdReason = ticket.holdReason;
    let resolution = ticket.resolution;
    if (nextStatus === "On Hold") {
      holdReason = window.prompt("Why is this ticket being placed on hold?")?.trim();
      if (!holdReason) return;
    }
    if (nextStatus === "Resolved" && !resolution) {
      resolution = window.prompt("Add the required resolution summary:")?.trim();
      if (!resolution) return;
    }
    setTickets((items) =>
      items.map((item) =>
        item.id === ticketId
          ? {
              ...item,
              status: nextStatus,
              holdReason,
              resolution,
              history: [
                ...item.history,
                makeHistory(
                  currentUser.id,
                  `moved the ticket from ${item.status} to ${nextStatus}`,
                  "status",
                  0,
                ),
              ],
            }
          : item,
      ),
    );
  };
  const open = scoped.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status));
  const late = scoped.filter(isOverdue);
  const weekEnd = now.getTime() + 7 * 86400000;
  const dueSoon = open.filter((ticket) => {
    const due = new Date(ticket.dueDate).getTime();
    return due >= now.getTime() && due <= weekEnd;
  });
  const onTarget = scoped.length
    ? Math.round(((scoped.length - late.length) / scoped.length) * 100)
    : 100;
  const pickedShown = picked.filter((id) => filtered.some((ticket) => ticket.id === id));
  const togglePick = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  const toggleAll = () =>
    setPicked(pickedShown.length === filtered.length ? [] : filtered.map((ticket) => ticket.id));
  const allPickedFavorite = pickedShown.every(
    (id) => tickets.find((ticket) => ticket.id === id)?.favorite,
  );
  const favoritePicked = () => {
    setTickets((items) =>
      items.map((item) =>
        pickedShown.includes(item.id) ? { ...item, favorite: !allPickedFavorite } : item,
      ),
    );
    setPicked([]);
  };
  const bulkUpdate = (change: (ticket: Ticket) => Ticket) => {
    setTickets((items) =>
      items.map((item) => (pickedShown.includes(item.id) ? change(item) : item)),
    );
    setPicked([]);
  };
  const exportTickets = () =>
    downloadCsv(
      [
        ["Ticket", "Subject", "Status", "Priority", "Module", "Category", "Assignee", "Due", "Tags"],
        ...filtered.map((ticket) => [
          ticket.id,
          ticket.title,
          ticket.status,
          ticket.priority,
          ticket.module,
          ticket.category,
          userById(ticket.assigneeId)?.name ?? "Unassigned",
          ticket.dueDate.slice(0, 10),
          (ticket.tags ?? []).join(" "),
        ]),
      ],
      "issudesk-tickets.csv",
    );
  return (
    <div className="page tickets-page">
      <div className={`tabbar ${pickedShown.length > 0 ? "has-selection" : ""}`}>
        <Tabs
          value={status}
          onChange={setStatus}
          items={[
            { id: "All" as const, label: "All", count: scoped.length },
            ...STATUSES.map((item) => ({
              id: item,
              label: item,
              count: scoped.filter((ticket) => ticket.status === item).length,
            })),
          ]}
        />
        <div className="tabbar-actions">
          {pickedShown.length > 0 ? (
            <>
              <span className="bulk-count">{pickedShown.length} selected</span>
              <label className="select-control">
                <CircleUser size={15} />
                <Select
                  value=""
                  aria-label="Assign selected tickets"
                  onChange={(event) => {
                    const id = event.target.value;
                    if (!id) return;
                    const name = id === "none" ? "no one" : (userById(id)?.name ?? "someone");
                    bulkUpdate((ticket) => ({
                      ...ticket,
                      assigneeId: id === "none" ? undefined : id,
                      status: id !== "none" && ticket.status === "New" ? "Assigned" : ticket.status,
                      history: [
                        ...ticket.history,
                        makeHistory(
                          currentUser.id,
                          `assigned this ticket to ${name}`,
                          "assignment",
                          0,
                        ),
                      ],
                    }));
                  }}
                >
                  <option value="">Assign to</option>
                  <option value="none">Unassigned</option>
                  {USERS.filter((user) => user.role !== "Reporter").map((user) => (
                    <option value={user.id} key={user.id}>
                      {user.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="select-control">
                <Gauge size={15} />
                <Select
                  value=""
                  aria-label="Set priority of selected tickets"
                  onChange={(event) => {
                    const next = event.target.value as Priority | "";
                    if (!next) return;
                    bulkUpdate((ticket) => ({
                      ...ticket,
                      priority: next,
                      history: [
                        ...ticket.history,
                        makeHistory(currentUser.id, `changed priority to ${next}`, "status", 0),
                      ],
                    }));
                  }}
                >
                  <option value="">Set priority</option>
                  {PRIORITIES.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
              </label>
              <label className="select-control">
                <CircleDot size={15} />
                <Select
                  value=""
                  aria-label="Set status of selected tickets"
                  onChange={(event) => {
                    const next = event.target.value as Status | "";
                    if (!next) return;
                    bulkUpdate((ticket) =>
                      ticket.status === next
                        ? ticket
                        : {
                            ...ticket,
                            status: next,
                            holdReason:
                              next === "On Hold"
                                ? (ticket.holdReason ?? "Put on hold in a bulk update.")
                                : ticket.holdReason,
                            resolution:
                              next === "Resolved" || next === "Closed"
                                ? (ticket.resolution ?? "Resolved in a bulk update.")
                                : ticket.resolution,
                            history: [
                              ...ticket.history,
                              makeHistory(
                                currentUser.id,
                                `moved the ticket from ${ticket.status} to ${next}`,
                                "status",
                                0,
                              ),
                            ],
                          },
                    );
                  }}
                >
                  <option value="">Set status</option>
                  {STATUSES.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
              </label>
              <button className="button" onClick={favoritePicked}>
                <Star size={15} /> {allPickedFavorite ? "Unfavorite" : "Favorite"}
              </button>
              <button className="button" onClick={() => setPicked([])}>
                Clear
              </button>
            </>
          ) : (
            <>
              <button
                className={`button ${filtersOpen || activeFilters ? "is-active" : ""}`}
                onClick={() => setFiltersOpen((open) => !open)}
                aria-expanded={filtersOpen}
              >
                <Filter size={15} /> Filter
                {activeFilters > 0 && <em className="count-chip">{activeFilters}</em>}
              </button>
              <button
                className="icon-button bordered"
                onClick={exportTickets}
                title="Export these tickets as CSV"
                aria-label="Export these tickets as CSV"
              >
                <Download size={15} />
              </button>
              <div className="view-toggle">
                <button
                  className={view === "list" ? "active" : ""}
                  onClick={() => setView("list")}
                  title="List view"
                  aria-label="List view"
                >
                  <List size={15} />
                </button>
                <button
                  className={view === "board" ? "active" : ""}
                  onClick={() => setView("board")}
                  title="Board view"
                  aria-label="Board view"
                >
                  <Columns3 size={15} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {views.length > 0 && (
        <div className="view-chips">
          <span className="view-chips-label">
            <Bookmark size={14} /> Saved views
          </span>
          {views.map((view) => (
            <span className={`view-chip ${isCurrentView(view) ? "active" : ""}`} key={view.id}>
              <button onClick={() => applyView(view)}>{view.name}</button>
              <button
                aria-label={`Delete saved view ${view.name}`}
                title="Delete this view"
                onClick={() => onDeleteView(view.id)}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {filtersOpen && (
        <div className="filterbar">
          <label className="select-control">
            <Gauge size={15} />
            <Select
              value={priority}
              aria-label="Filter by priority"
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="All">Any priority</option>
              {PRIORITIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          {initialMode !== "mine" && (
            <label className="select-control">
              <CircleUser size={15} />
              <Select
                value={assignee}
                aria-label="Filter by assignee"
                onChange={(event) => setAssignee(event.target.value)}
              >
                <option value="All">Any assignee</option>
                <option value="none">Unassigned</option>
                {USERS.filter((user) => user.role !== "Reporter").map((user) => (
                  <option value={user.id} key={user.id}>
                    {user.name}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label className="select-control">
            <Boxes size={15} />
            <Select
              value={moduleFilter}
              aria-label="Filter by module"
              onChange={(event) => setModuleFilter(event.target.value)}
            >
              <option value="All">Any module</option>
              {MODULES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          <label className="select-control">
            <TagsIcon size={15} />
            <Select
              value={tagFilter}
              aria-label="Filter by tag"
              onChange={(event) => setTagFilter(event.target.value)}
            >
              <option value="All">Any tag</option>
              {tagOptions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          {activeFilters > 0 && (
            <button className="text-button" onClick={clearFilters}>
              <X size={14} /> Clear filters
            </button>
          )}
          {(activeFilters > 0 || status !== "All") && (
            <form
              className="view-save"
              onSubmit={(event) => {
                event.preventDefault();
                if (!viewName.trim()) return;
                onSaveView({
                  id: crypto.randomUUID(),
                  name: viewName.trim(),
                  status,
                  priority,
                  assignee,
                  module: moduleFilter,
                  tag: tagFilter,
                });
                setViewName("");
              }}
            >
              <label className="select-control tag-input">
                <Bookmark size={15} />
                <input
                  value={viewName}
                  onChange={(event) => setViewName(event.target.value)}
                  placeholder="Name this view"
                  aria-label="Name for the saved view"
                />
              </label>
              <button className="button" disabled={!viewName.trim()}>
                Save view
              </button>
            </form>
          )}
          <span className="result-count">
            {filtered.length} {filtered.length === 1 ? "ticket" : "tickets"}
          </span>
        </div>
      )}
      <StatStrip
        items={[
          {
            label: "Open tickets",
            value: open.length,
            hint: `${late.length} late · ${open.filter((ticket) => !ticket.assigneeId).length} unassigned`,
          },
          { label: "Due this week", value: dueSoon.length, hint: "Next 7 days" },
          { label: "Targets met", value: `${onTarget}%`, hint: "Tickets inside their due date" },
          {
            label: "Resolved",
            value: scoped.length - open.length,
            hint: `of ${scoped.length} ${scoped.length === 1 ? "ticket" : "tickets"}`,
          },
        ]}
      />
      {view === "list" ? (
        <TicketTable
          tickets={filtered}
          onSelect={onSelect}
          picked={pickedShown}
          onTogglePick={togglePick}
          onToggleAll={toggleAll}
          sort={sort}
          onSort={toggleSort}
        />
      ) : (
        <div className="kanban">
          {STATUSES.filter((column) => status === "All" || column === status).map((column) => (
            <div
              className="kanban-column"
              key={column}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => updateStatus(event.dataTransfer.getData("ticket"), column)}
            >
              <div className="kanban-heading">
                <StatusBadge status={column} />
                <b>{filtered.filter((ticket) => ticket.status === column).length}</b>
              </div>
              <div className="kanban-stack">
                {filtered
                  .filter((ticket) => ticket.status === column)
                  .map((ticket) => (
                    <article
                      className={`ticket-card ${ticket.priority === "Critical" ? "critical-card" : ""}`}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("ticket", ticket.id)}
                      key={ticket.id}
                      onClick={() => onSelect(ticket)}
                    >
                      <div>
                        <span>{ticket.id}</span>
                        {ticket.favorite && <Star size={13} fill="currentColor" />}
                      </div>
                      <h3>{ticket.title}</h3>
                      <p>{ticket.module}</p>
                      <footer>
                        <PriorityBadge priority={ticket.priority} />
                        <Avatar user={userById(ticket.assigneeId)} size="sm" />
                      </footer>
                    </article>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const NOTIFICATIONS: NotificationItem[] = [
  {
    id: "n1",
    userId: "u2",
    ticketId: "TKT-0008",
    kind: "status",
    title: "Sarah Chen moved TKT-0008 to On Hold",
    body: "Waiting for compliance sign-off on updated loan limit thresholds.",
    time: "2h ago",
    unread: true,
    replies: [],
  },
  {
    id: "n2",
    userId: "u4",
    ticketId: "TKT-0008",
    kind: "comment",
    title: "Emma Wilson commented on TKT-0008",
    body: "I’ve added the collateral verification thresholds to the checklist.",
    time: "2h ago",
    unread: true,
    replies: [],
  },
  {
    id: "n3",
    userId: "u3",
    ticketId: "TKT-0007",
    kind: "mention",
    title: "John Carter mentioned you in TKT-0007",
    body: "Could you help us get the latest database performance logs?",
    time: "4h ago",
    unread: true,
    replies: [],
  },
  {
    id: "n4",
    userId: "u1",
    ticketId: "TKT-0009",
    kind: "assignment",
    title: "TKT-0009 is still unassigned",
    body: "New starter cannot access portal · Critical priority",
    time: "5h ago",
    unread: true,
    replies: [],
  },
  {
    id: "n5",
    userId: "u2",
    ticketId: "TKT-0006",
    kind: "status",
    title: "TKT-0006 was marked Resolved",
    body: "Please confirm the corrected Time Deposit maturity calculation.",
    time: "Yesterday",
    unread: false,
    replies: [],
  },
  {
    id: "n6",
    userId: "u5",
    ticketId: "TKT-0003",
    kind: "status",
    title: "Priya Patel created TKT-0003",
    body: "Protection scheme premium schedule export",
    time: "Yesterday",
    unread: false,
    replies: [],
  },
];

const NOTIFICATION_ICONS: Record<NotificationItem["kind"], LucideIcon> = {
  mention: AtSign,
  assignment: UserRound,
  comment: MessageSquare,
  status: CircleDot,
};

type NotificationTab = "All" | "Unread" | "Mentions" | "Assignments" | "Comments";

function NotificationsPage({
  inboxMode = false,
  items,
  setItems,
  selectedId,
  setSelectedId,
  onOpenInbox,
  onOpenTicket,
  onReply,
  query,
}: {
  inboxMode?: boolean;
  items: NotificationItem[];
  setItems: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  onOpenInbox: (id?: string) => void;
  onOpenTicket: (ticketId: string) => void;
  onReply: (notificationId: string, text: string) => void;
  query: string;
}) {
  const [tab, setTab] = useState<NotificationTab>("All");
  const [reply, setReply] = useState("");
  const inTab = (item: NotificationItem, which: NotificationTab) => {
    if (which === "Unread") return item.unread;
    if (which === "Mentions") return item.kind === "mention";
    if (which === "Assignments") return item.kind === "assignment";
    if (which === "Comments") return item.kind === "comment";
    return true;
  };
  const shown = items.filter(
    (item) =>
      inTab(item, tab) && `${item.title} ${item.body}`.toLowerCase().includes(query.toLowerCase()),
  );
  const groups = [
    { label: "Today", items: shown.filter((item) => item.time !== "Yesterday") },
    { label: "Yesterday", items: shown.filter((item) => item.time === "Yesterday") },
  ];
  const selectedItem = items.find((item) => item.id === selectedId) ?? null;

  const openNotification = (item: NotificationItem) => {
    setItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, unread: false } : entry)),
    );
    if (inboxMode) {
      setSelectedId(item.id);
    } else {
      onOpenInbox(item.id);
    }
  };
  const sendReply = () => {
    if (!reply.trim() || !selectedItem) return;
    onReply(selectedItem.id, reply.trim());
    setReply("");
  };
  return (
    <div className={`page notifications-page ${inboxMode ? "inbox-mode" : ""}`}>
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={(next) => {
            setTab(next);
            if (inboxMode) setSelectedId(null);
          }}
          items={[
            { id: "All" as const, label: "All" },
            ...(["Unread", "Mentions", "Assignments", "Comments"] as const).map((id) => ({
              id,
              label: id,
              count: items.filter((item) => inTab(item, id)).length,
            })),
          ]}
        />
        <div className="tabbar-actions">
          {!inboxMode && (
            <button className="button" onClick={() => onOpenInbox()}>
              <Inbox size={15} /> Open inbox
            </button>
          )}
          <button
            className="button"
            onClick={() =>
              setItems((current) => current.map((item) => ({ ...item, unread: false })))
            }
          >
            <Check size={15} /> Mark all as read
          </button>
        </div>
      </div>
      <div className={inboxMode ? "inbox-layout" : "feed-layout"}>
        <div className="feed">
          {groups.map(
            (group) =>
              group.items.length > 0 && (
                <div className="feed-group" key={group.label}>
                  <h3 className="feed-label">{group.label}</h3>
                  <div className="feed-card">
                    {group.items.map((item) => {
                      const Icon = NOTIFICATION_ICONS[item.kind];
                      return (
                        <button
                          className={`feed-row ${item.unread ? "unread" : ""} ${
                            inboxMode && selectedId === item.id ? "selected" : ""
                          }`}
                          key={item.id}
                          onClick={() => openNotification(item)}
                        >
                          {item.unread && <i className="unread-dot" />}
                          <span className={`feed-icon kind-${item.kind}`}>
                            <Icon size={16} strokeWidth={1.75} />
                          </span>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <time>
                            {item.time}
                            {item.replies.length > 0 &&
                              ` · ${item.replies.length} ${item.replies.length === 1 ? "reply" : "replies"}`}
                          </time>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ),
          )}
          {shown.length === 0 && (
            <EmptyState
              title="You're all caught up"
              text="No notifications match the current filter."
              icon={inboxMode ? Inbox : Bell}
            />
          )}
        </div>
        {inboxMode && (
          <section className="conversation-pane">
            {!selectedItem ? (
              <EmptyState
                title="Select a notification"
                text="Read the conversation, open the linked ticket, and reply right from your inbox."
                icon={Inbox}
              />
            ) : (
              <>
                <div className="conversation-heading">
                  <Avatar user={userById(selectedItem.userId)} size="lg" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h2>{selectedItem.title}</h2>
                    <p>
                      {userById(selectedItem.userId)?.name} · {selectedItem.time}
                    </p>
                  </div>
                  {selectedItem.ticketId && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => onOpenTicket(selectedItem.ticketId!)}
                    >
                      View {selectedItem.ticketId} <ArrowUpRight size={15} />
                    </button>
                  )}
                </div>
                <div className="conversation-messages">
                  <div className="message-bubble">{selectedItem.body}</div>
                  {selectedItem.replies.map((entry) => (
                    <div className="message-bubble message-sent" key={entry.id}>
                      {entry.text}
                    </div>
                  ))}
                </div>
                <div className="reply-box">
                  <textarea
                    placeholder="Write a reply... (also updates linked ticket activity)"
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                  />
                  <button className="button button-primary" onClick={sendReply}>
                    Send reply
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

type ActivityTab = "All" | "Status changes" | "Comments" | "Assignments";

function ActivityPage({ tickets, query }: { tickets: Ticket[]; query: string }) {
  const [filter, setFilter] = useState<ActivityTab>("All");
  const activity = tickets
    .flatMap((ticket) => ticket.history.map((item) => ({ ...item, ticket })))
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .filter((item) => {
      if (filter === "Status changes") return item.kind === "status";
      if (filter === "Comments") return item.kind === "comment";
      if (filter === "Assignments") return item.kind === "assignment";
      return true;
    })
    .filter((item) =>
      `${userById(item.authorId)?.name} ${item.text} ${item.ticket.title}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .slice(0, 16);
  return (
    <div className="page activity-page">
      <div className="tabbar">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={(["All", "Status changes", "Comments", "Assignments"] as const).map((id) => ({
            id,
            label: id,
          }))}
        />
      </div>
      <div className="feed-layout">
        {activity.length > 0 ? (
          <div className="feed-group">
            <h3 className="feed-label">Recent</h3>
            <div className="feed-card">
              {activity.map((item) => (
                <div className="feed-row activity-row" key={item.id}>
                  <Avatar user={userById(item.authorId)} size="sm" />
                  <div>
                    <b>{userById(item.authorId)?.name}</b> {item.text} on{" "}
                    <strong>{item.ticket.title}</strong>
                  </div>
                  <time>{fullDate(item.at)}</time>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            title="No activity found"
            text="Nothing matches the current filter."
            icon={Activity}
          />
        )}
      </div>
    </div>
  );
}

function TimelinePage({
  tickets,
  setTickets,
  query,
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  query: string;
}) {
  const [priority, setPriority] = useState("All");
  const [scale, setScale] = useState<"Weeks" | "Months">("Weeks");
  const startDate = new Date("2026-11-28T12:00:00");
  const dayCount = scale === "Weeks" ? 21 : 35;
  const dayWidth = scale === "Weeks" ? 54 : 38;
  const dates = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    return date;
  });
  const visible = tickets
    .filter((ticket) => ticket.status !== "Closed")
    .filter((ticket) => priority === "All" || ticket.priority === priority)
    .filter((ticket) => ticket.title.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 10);
  const moveTicket = (ticketId: string, event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const dayIndex = Math.max(
      0,
      Math.min(dayCount - 1, Math.floor((event.clientX - bounds.left) / dayWidth)),
    );
    const newDueDate = new Date(startDate);
    newDueDate.setDate(startDate.getDate() + dayIndex);
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === ticketId
          ? {
              ...ticket,
              dueDate: newDueDate.toISOString(),
              history: [
                ...ticket.history,
                makeHistory(
                  "u1",
                  `rescheduled this ticket to ${dateLabel(newDueDate.toISOString())}`,
                  "status",
                  0,
                ),
              ],
            }
          : ticket,
      ),
    );
  };
  const monthSegments = dates.reduce<{ label: string; count: number }[]>((segments, date) => {
    const label = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(date);
    const last = segments.at(-1);
    if (last?.label === label) last.count += 1;
    else segments.push({ label, count: 1 });
    return segments;
  }, []);
  return (
    <div className="page timeline-page">
      <div className="tabbar">
        <Tabs
          value={scale}
          onChange={setScale}
          items={[
            { id: "Weeks" as const, label: "Weeks" },
            { id: "Months" as const, label: "Months" },
          ]}
        />
        <div className="tabbar-actions">
          <label className="select-control">
            <Filter size={15} />
            <Select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="All">All priorities</option>
              {PRIORITIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          <label className="select-control">
            Group
            <Select defaultValue="Workspace">
              <option>Workspace</option>
              <option>Priority</option>
              <option>Assignee</option>
            </Select>
          </label>
          <button className="button" onClick={() => setPriority("All")}>
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </div>
      <div className="timeline-board">
        <div className="timeline-board-inner" style={{ width: 330 + dayCount * dayWidth }}>
          <div className="timeline-board-header">
            <div className="timeline-task-header">Ticket</div>
            <div className="timeline-calendar-head" style={{ width: dayCount * dayWidth }}>
              <div className="timeline-months">
                {monthSegments.map((segment) => (
                  <b key={segment.label} style={{ width: segment.count * dayWidth }}>
                    {segment.label}
                  </b>
                ))}
              </div>
              <div
                className="timeline-days"
                style={{ gridTemplateColumns: `repeat(${dayCount}, ${dayWidth}px)` }}
              >
                {dates.map((date) => (
                  <span
                    className={date.getDate() === 10 && date.getMonth() === 11 ? "today" : ""}
                    key={date.toISOString()}
                  >
                    {date.getDate()}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="timeline-group-row">
            <div>
              <span className="group-dot" />
              IssuDesk Support <b>{visible.length}</b>
            </div>
            <div style={{ width: dayCount * dayWidth }} />
          </div>
          {visible.map((ticket, index) => {
            const due = new Date(ticket.dueDate);
            const rawIndex = Math.round((due.getTime() - startDate.getTime()) / 86400000);
            const position = Math.max(0, Math.min(dayCount - 2, rawIndex));
            const duration =
              ticket.priority === "Critical" ? 5 : ticket.priority === "High" ? 4 : 3;
            return (
              <div className="timeline-row" key={ticket.id}>
                <div className="timeline-task">
                  <span
                    className={`task-state task-${ticket.status.toLowerCase().replaceAll(" ", "-")}`}
                  >
                    {ticket.status === "Resolved" ? <Check size={11} /> : ""}
                  </span>
                  <div>
                    <b>{ticket.title}</b>
                    <span>
                      {ticket.id} · {ticket.status}
                    </span>
                  </div>
                  <Avatar user={userById(ticket.assigneeId)} size="sm" />
                </div>
                <div
                  className="timeline-track"
                  style={{ width: dayCount * dayWidth, backgroundSize: `${dayWidth}px 100%` }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => moveTicket(event.dataTransfer.getData("ticket"), event)}
                >
                  <i className="today-line" style={{ left: 12 * dayWidth }} />
                  <div
                    className={`timeline-bar bar-${ticket.priority.toLowerCase()}`}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData("ticket", ticket.id);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    style={{
                      left: position * dayWidth + 5,
                      width: Math.min(
                        duration * dayWidth - 10,
                        (dayCount - position) * dayWidth - 10,
                      ),
                    }}
                    title="Drag to reschedule"
                  >
                    <Avatar user={userById(ticket.assigneeId)} size="sm" />
                    <span>{ticket.title}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="timeline-hint">Drag any ticket bar left or right to update its due date.</p>
    </div>
  );
}

function CalendarPage({
  tickets,
  onSelect,
  query,
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
  query: string;
}) {
  const [month, setMonth] = useState(new Date("2026-12-01T00:00:00"));
  const [mode, setMode] = useState<"Month" | "Week">("Month");
  const [priority, setPriority] = useState("All");
  const [assignee, setAssignee] = useState("All");
  const firstOffset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const monthDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth(), index - firstOffset + 1);
    return { date, inMonth: date.getMonth() === month.getMonth() };
  });
  const weekStart = new Date(month.getFullYear(), month.getMonth(), 7);
  const days =
    mode === "Month"
      ? monthDays
      : Array.from({ length: 7 }, (_, index) => {
          const date = new Date(weekStart);
          date.setDate(weekStart.getDate() + index);
          return { date, inMonth: true };
        });
  const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(
    month,
  );
  const calendarTickets = tickets.filter(
    (ticket) =>
      (priority === "All" || ticket.priority === priority) &&
      (assignee === "All" || (assignee === "Unassigned" ? !ticket.assigneeId : ticket.assigneeId === assignee)) &&
      `${ticket.id} ${ticket.title}`.toLowerCase().includes(query.toLowerCase()),
  );
  const dueToday = calendarTickets.filter((ticket) => {
    const due = new Date(ticket.dueDate);
    return due.getFullYear() === 2026 && due.getMonth() === 11 && due.getDate() === 10;
  }).length;
  const overdue = calendarTickets.filter(isOverdue).length;
  const unassigned = calendarTickets.filter((ticket) => !ticket.assigneeId).length;
  const resolved = calendarTickets.filter((ticket) => ["Resolved", "Closed"].includes(ticket.status)).length;
  const ticketEventsForDay = (date: Date) =>
    calendarTickets.filter((ticket) => {
      const due = new Date(ticket.dueDate);
      const created = new Date(ticket.createdAt);
      return [due, created].some(
        (value) =>
          value.getFullYear() === date.getFullYear() &&
          value.getMonth() === date.getMonth() &&
          value.getDate() === date.getDate(),
      );
    });
  return (
    <div className="page calendar-page">
      <div className="tabbar">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { id: "Month" as const, label: "Month" },
            { id: "Week" as const, label: "Week" },
          ]}
        />
        <div className="tabbar-actions">
          <label className="select-control">
            <Filter size={15} />
            <Select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="All">All priorities</option>
              {PRIORITIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
        </div>
      </div>
      <StatStrip
        items={[
          { label: "Due today", value: dueToday, hint: "Thursday, December 10" },
          {
            label: "Overdue",
            value: overdue,
            hint: overdue ? "Past their due date" : "Nothing late",
            tone: overdue ? "tone-red" : "",
          },
          { label: "Unassigned", value: unassigned, hint: "Waiting for an owner" },
          { label: "Resolved", value: resolved, hint: "Resolved or closed" },
        ]}
      />
      <div className="calendar-nav">
        <div className="calendar-controls">
          <button className="button" onClick={() => setMonth(new Date("2026-12-01T00:00:00"))}>
            Today
          </button>
          <button
            className="icon-button bordered"
            aria-label="Previous month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <ChevronRight size={15} style={{ transform: "rotate(180deg)" }} />
          </button>
          <button
            className="icon-button bordered"
            aria-label="Next month"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight size={15} />
          </button>
          <b>{monthLabel}</b>
        </div>
        <div className="calendar-legend">
          {CATEGORIES.slice(0, 4).map((category) => (
            <span key={category}>
              <i className={`legend-${category.toLowerCase().replaceAll(/[\s/]+/g, "-")}`} />
              {category}
            </span>
          ))}
        </div>
      </div>
      <div className={`month-grid ${mode === "Week" ? "week-grid" : ""}`}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <div className="weekday" key={day}>
            {day}
          </div>
        ))}
        {days.map(({ date, inMonth }) => (
          <div
            className={`day-cell ${date.getDate() === 10 && date.getMonth() === 11 ? "today" : ""} ${!inMonth ? "outside" : ""}`}
            key={date.toISOString()}
          >
            <span>{date.getDate()}</span>
            {ticketEventsForDay(date)
              .slice(0, 3)
              .map((ticket) => (
                <button
                  className={`calendar-ticket category-${ticket.category.toLowerCase().replaceAll(/[\s/]+/g, "-")} p-${ticket.priority.toLowerCase()}`}
                  key={ticket.id}
                  onClick={() => onSelect(ticket)}
                >
                  <i>{ticket.status === "Closed" ? <Check size={10} /> : <Clock3 size={10} />}</i>
                  <b>{ticket.title}</b>
                  <Avatar user={userById(ticket.assigneeId)} size="sm" />
                </button>
              ))}
            {ticketEventsForDay(date).length > 3 && (
              <small>+{ticketEventsForDay(date).length - 3} more</small>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function InviteMemberModal({
  onClose,
  onInvite,
}: {
  onClose: () => void;
  onInvite: (name: string, email: string) => void;
}) {
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onInvite(inviteName, inviteEmail);
    setInviteName("");
    setInviteEmail("");
    onClose();
  };
  return (
    <div className="modal-backdrop">
      <form className="invite-modal" onSubmit={submit}>
        <header>
          <div>
            <span>ISSUDESK WORKSPACE</span>
            <h2>Invite a member</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <label>
          Full name
          <input
            required
            autoFocus
            value={inviteName}
            onChange={(event) => setInviteName(event.target.value)}
            placeholder="Alex Morgan"
          />
        </label>
        <label>
          Work email
          <input
            required
            type="email"
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            placeholder="alex@company.com"
          />
        </label>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Send invitation</button>
        </footer>
      </form>
    </div>
  );
}

const PERMISSION_AREAS = [
  {
    id: "tickets",
    label: "Tickets & Support Requests",
    desc: "Create, triage, assign, and transition ticket workflow statuses",
  },
  {
    id: "modules",
    label: "Area / Module Configuration",
    desc: "Manage and route core banking and system module tickets",
  },
  {
    id: "notes",
    label: "Internal Notes & Triage",
    desc: "View and post internal staff-only diagnostic notes",
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    desc: "View workspace and individual reports and export CSV / PDF",
  },
  {
    id: "members",
    label: "Members & Role Access",
    desc: "Invite members, change user roles, and deactivate accounts",
  },
  {
    id: "files",
    label: "Files & Attachments",
    desc: "Upload, inspect, and download supporting attachments",
  },
] as const;

const ROLE_KEYS: RoleKey[] = ["Owner", "Admin", "User", "Reporter"];
const ACCESS_LEVELS: AccessLevel[] = ["View", "Edit", "Modify"];

const DEFAULT_PERMISSIONS: PermissionMatrix = {
  tickets: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
  modules: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  notes: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "View" },
  reports: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  members: { Owner: "Modify", Admin: "Modify", User: "View", Reporter: "View" },
  files: { Owner: "Modify", Admin: "Modify", User: "Edit", Reporter: "Edit" },
};

function UsersPage({
  tickets,
  setTickets,
  members,
  setMembers,
  onOpenInvite,
  query,
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  members: User[];
  setMembers: React.Dispatch<React.SetStateAction<User[]>>;
  onOpenInvite: () => void;
  query: string;
}) {
  const [tab, setTab] = useState<"Members" | "Roles & permissions">("Members");
  const [filter, setFilter] = useState("All");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [profile, setProfile] = useState<User | null>(null);
  const [focusedRole, setFocusedRole] = useState<RoleKey | null>(null);
  const [permissions, setPermissions] = useState<PermissionMatrix>(() => {
    const saved = localStorage.getItem("issudesk-role-permissions");
    if (!saved) return DEFAULT_PERMISSIONS;
    try {
      return JSON.parse(saved) as PermissionMatrix;
    } catch {
      return DEFAULT_PERMISSIONS;
    }
  });
  useEffect(
    () => localStorage.setItem("issudesk-role-permissions", JSON.stringify(permissions)),
    [permissions],
  );
  const setPermission = (areaId: string, role: RoleKey, level: AccessLevel) => {
    if (role === "Owner") return;
    setPermissions((current) => ({
      ...current,
      [areaId]: { ...current[areaId], [role]: level },
    }));
  };
  const countAccess = (role: RoleKey, level: AccessLevel) =>
    PERMISSION_AREAS.filter((area) => permissions[area.id]?.[role] === level).length;
  const displayRole = (user: User) => {
    if (user.id === "u1") return "Owner";
    if (user.role === "Admin") return "Admin";
    if (user.role === "Agent") return "User";
    return "Reporter";
  };
  const filtered = members.filter(
    (user) =>
      (filter === "All" || displayRole(user) === filter) &&
      `${user.name} ${user.email}`.toLowerCase().includes(query.toLowerCase()),
  );
  const updateRole = (id: string, role: string) => {
    const appRole: Role = role === "Admin" ? "Admin" : role === "User" ? "Agent" : "Reporter";
    setMembers((current) =>
      current.map((user) => (user.id === id ? { ...user, role: appRole } : user)),
    );
  };
  const toggleDeactivate = (target: User) => {
    const nextStatus = target.status === "Deactivated" ? "Active" : "Deactivated";
    setMembers((current) =>
      current.map((user) =>
        user.id === target.id
          ? {
              ...user,
              status: nextStatus,
              lastActive: nextStatus === "Deactivated" ? "Deactivated" : "Just now",
            }
          : user,
      ),
    );
    setMenuId(null);
  };
  const assignNext = (user: User) => {
    const next = tickets.find((ticket) => !ticket.assigneeId && ticket.status !== "Closed");
    if (!next) {
      window.alert("There are no unassigned tickets right now.");
      return;
    }
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === next.id
          ? {
              ...ticket,
              assigneeId: user.id,
              status: "Assigned",
              history: [
                ...ticket.history,
                makeHistory("u1", `assigned this ticket to ${user.name}`, "assignment", 0),
              ],
            }
          : ticket,
      ),
    );
    setMenuId(null);
    window.alert(`${next.id} was assigned to ${user.name}.`);
  };
  return (
    <div className="page members-page">
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "Members" as const, label: "Members", count: members.length, icon: Users },
            { id: "Roles & permissions" as const, label: "Roles & permissions", icon: ShieldCheck },
          ]}
        />
        <div className="tabbar-actions">
          {tab === "Members" && (
            <label className="select-control">
              <Filter size={15} />
              <Select value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="All">All roles</option>
                {["Owner", "Admin", "User", "Reporter"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </Select>
            </label>
          )}
          <button className="button button-primary" onClick={onOpenInvite}>
            <UserPlus size={15} /> Invite member
          </button>
        </div>
      </div>
      {tab === "Members" && (
        <>
          <StatStrip
            items={[
              {
                label: "Members",
                value: members.length,
                hint: `${members.filter((user) => user.lastActive === "Online").length} online now`,
              },
              {
                label: "Pending invites",
                value: members.filter((user) => user.status === "Pending").length,
                hint: "Waiting to join",
              },
              {
                label: "Deactivated",
                value: members.filter((user) => user.status === "Deactivated").length,
                hint: "No workspace access",
              },
            ]}
          />
          <div className="table-wrap members-table-wrap">
            <table className="data-table members-table">
              <thead>
                <tr>
                  <th className="col-num" />
                  <th>
                    <CircleUser size={15} />
                    Member
                  </th>
                  <th>
                    <ShieldCheck size={15} />
                    Role
                  </th>
                  <th>
                    <LifeBuoy size={15} />
                    Active tickets
                  </th>
                  <th>
                    <Hash size={15} />
                    Total
                  </th>
                  <th>
                    <Clock3 size={15} />
                    Last active
                  </th>
                  <th>
                    <CircleDot size={15} />
                    Status
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((user, index) => {
                  const active = tickets.filter(
                    (ticket) => ticket.assigneeId === user.id && ticket.status !== "Closed",
                  ).length;
                  const total = tickets.filter((ticket) => ticket.assigneeId === user.id).length;
                  return (
                    <tr
                      key={user.id}
                      className={user.status === "Deactivated" ? "member-deactivated-row" : ""}
                    >
                      <td className="col-num">{index + 1}</td>
                      <td>
                        <span className="person-cell">
                          <Avatar user={user} size="sm" />
                          {user.name}
                          {user.id === "u1" && <small>(you)</small>}
                          <small>{user.email}</small>
                        </span>
                      </td>
                      <td>
                        {user.id === "u1" ? (
                          <span className="owner-role">
                            <Crown size={15} /> Owner
                          </span>
                        ) : (
                          <Select
                            value={displayRole(user)}
                            onChange={(event) => updateRole(user.id, event.target.value)}
                          >
                            <option value="Reporter">Reporter</option>
                            <option value="User">User</option>
                            <option value="Admin">Admin</option>
                          </Select>
                        )}
                      </td>
                      <td className="num-cell">{active}</td>
                      <td className="num-cell">{total}</td>
                      <td className={`muted-cell ${user.lastActive === "Online" ? "online-text" : ""}`}>
                        {user.lastActive}
                      </td>
                      <td>
                        <span className={`member-status ${user.status.toLowerCase()}`}>
                          <i />
                          {user.status}
                        </span>
                      </td>
                      <td className="member-menu-cell">
                        <button
                          className="icon-button"
                          onClick={() => setMenuId(menuId === user.id ? null : user.id)}
                        >
                          <MoreHorizontal size={17} />
                        </button>
                        {menuId === user.id && (
                          <div className="member-menu">
                            <button
                              onClick={() => {
                                setProfile(user);
                                setMenuId(null);
                              }}
                            >
                              <UserRound size={16} /> View profile
                            </button>
                            <button onClick={() => assignNext(user)}>
                              <Plus size={16} /> Assign a ticket
                            </button>
                            <button
                              onClick={() => {
                                navigator.clipboard?.writeText(user.email);
                                setMenuId(null);
                              }}
                            >
                              <Copy size={16} /> Copy email
                            </button>
                            {user.id !== "u1" && (
                              <button
                                className={user.status === "Deactivated" ? "" : "danger"}
                                onClick={() => toggleDeactivate(user)}
                              >
                                {user.status === "Deactivated" ? (
                                  <>
                                    <UserCheck size={16} /> Reactivate account
                                  </>
                                ) : (
                                  <>
                                    <UserX size={16} /> Deactivate account
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === "Roles & permissions" && (
        <div className="permissions-section">
          <div className="roles-overview-grid">
            {(
              [
                ["Owner", "Full workspace control, billing, and member administration."],
                ["Admin", "Manage members, assign tickets, and configure modules."],
                ["User", "Work assigned tickets and collaborate across the workspace."],
                ["Reporter", "Submit new tickets and track their own requests."],
              ] as const
            ).map(([role, text]) => (
              <button
                type="button"
                className={`role-summary-card ${focusedRole === role ? "focused" : ""}`}
                key={role}
                onClick={() => setFocusedRole(focusedRole === role ? null : role)}
              >
                <div className="role-summary-top">
                  <h3>{role}</h3>
                  <span>{members.filter((user) => displayRole(user) === role).length} people</span>
                </div>
                <p>{text}</p>
                <div className="role-access-counts">
                  <em className="acc-modify">{countAccess(role, "Modify")} Modify</em>
                  <em className="acc-edit">{countAccess(role, "Edit")} Edit</em>
                  <em className="acc-view">{countAccess(role, "View")} View</em>
                </div>
              </button>
            ))}
          </div>

          <div className="permissions-matrix-card">
            <header className="permissions-matrix-head">
              <div>
                <h2>Access & Permissions Matrix</h2>
                <p>
                  Configure <b>View</b>, <b>Edit</b>, or <b>Modify</b> access for each workspace
                  role across every operational area.
                </p>
              </div>
              <div className="permissions-head-actions">
                <span className="permissions-saved-pill">
                  <Check size={14} /> Auto-saved
                </span>
                <button
                  type="button"
                  className="button"
                  onClick={() => setPermissions(DEFAULT_PERMISSIONS)}
                >
                  <RotateCcw size={15} /> Reset defaults
                </button>
              </div>
            </header>
            <div className="table-wrap">
              <table className="permissions-table">
                <thead>
                  <tr>
                    <th>Workspace Capability</th>
                    {ROLE_KEYS.map((role) => (
                      <th
                        key={role}
                        className={focusedRole === role ? "focused-col" : ""}
                      >
                        {role}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSION_AREAS.map((area) => (
                    <tr key={area.id}>
                      <td>
                        <b>{area.label}</b>
                        <small>{area.desc}</small>
                      </td>
                      {ROLE_KEYS.map((role) => {
                        const currentLevel = permissions[area.id]?.[role] ?? "View";
                        return (
                          <td
                            key={role}
                            className={focusedRole === role ? "focused-col" : ""}
                          >
                            {role === "Owner" ? (
                              <span className="owner-locked-badge" title="Owner always has Modify access">
                                <Lock size={13} /> Modify
                              </span>
                            ) : (
                              <div className="access-pill-group" role="group" aria-label={`${area.label} for ${role}`}>
                                {ACCESS_LEVELS.map((level) => {
                                  const Icon =
                                    level === "View"
                                      ? Eye
                                      : level === "Edit"
                                        ? Pencil
                                        : SlidersHorizontal;
                                  return (
                                    <button
                                      type="button"
                                      key={level}
                                      className={`access-pill level-${level.toLowerCase()} ${currentLevel === level ? "active" : ""}`}
                                      onClick={() => setPermission(area.id, role, level)}
                                    >
                                      <Icon size={12} />
                                      {level}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {profile && (
        <div className="modal-backdrop" onClick={() => setProfile(null)}>
          <div className="profile-modal" onClick={(event) => event.stopPropagation()}>
            <button className="icon-button" onClick={() => setProfile(null)}>
              <X size={19} />
            </button>
            <Avatar user={profile} size="lg" />
            <h2>{profile.name}</h2>
            <p>{profile.email}</p>
            <span className="role-pill">{displayRole(profile)}</span>
            <div>
              <b>{profile.status}</b>
              <small>Account status</small>
            </div>
            <div>
              <b>{profile.lastActive}</b>
              <small>Last active</small>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type FileCategory = "image" | "spreadsheet" | "document";

const getFileExt = (name: string) => {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "file";
};

const getFileCategory = (name: string): FileCategory => {
  const ext = getFileExt(name);
  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) return "image";
  if (["csv", "tsv", "xls", "xlsx"].includes(ext)) return "spreadsheet";
  return "document";
};

const formatBytes = (bytes?: number) => {
  if (!bytes) return "Sample file";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const SEED_FILE_CONTENTS: Record<
  string,
  { size: string; summary: string; rows?: string[][]; text?: string }
> = {
  "fees-export-error.png": {
    size: "248 KB",
    summary: "Captured UI screenshot showing the Fees & Commission statement export stalled.",
  },
  "time-deposit-calc.pdf": {
    size: "412 KB",
    summary: "Withholding tax & maturity interest audit calculation worksheet for Time Deposit.",
    text: [
      "ISSUDESK AUDIT WORKSHEET — TIME DEPOSIT MATURITY",
      "===================================================",
      "Ticket Reference : TKT-0006",
      "Module           : Time Deposit",
      "Principal Amount : 50,000.00",
      "Term / Rate      : 180 Days @ 8.50% p.a.",
      "Gross Interest   : 2,095.89",
      "Withholding Tax  : 314.38 (15.0% statutory deduction)",
      "Net Payout       : 51,781.51",
      "",
      "Root Cause: Maturity preview cached pre-tax interest.",
      "Resolution: Cache invalidated; withholding tax deduction applied.",
    ].join("\n"),
  },
  "gl-reconciliation.csv": {
    size: "18.4 KB",
    summary: "General Ledger inter-branch fee reversal reconciliation extract.",
    rows: [
      ["Journal ID", "Account Code", "Branch", "Transaction Ref", "Debit", "Credit", "Status"],
      ["GL-9041", "4012-FEE-REV", "Main Branch", "TXN-88210", "1,250.00", "0.00", "Posted"],
      ["GL-9042", "2090-SUSPENSE", "Branch 04", "TXN-88214", "0.00", "1,250.00", "Delayed"],
      ["GL-9043", "4012-FEE-REV", "Branch 02", "TXN-88229", "420.00", "0.00", "Posted"],
      ["GL-9044", "2090-SUSPENSE", "Branch 02", "TXN-88229", "0.00", "420.00", "Pending Sync"],
    ],
    text: [
      "Journal ID,Account Code,Branch,Transaction Ref,Debit,Credit,Status",
      "GL-9041,4012-FEE-REV,Main Branch,TXN-88210,1250.00,0.00,Posted",
      "GL-9042,2090-SUSPENSE,Branch 04,TXN-88214,0.00,1250.00,Delayed",
      "GL-9043,4012-FEE-REV,Branch 02,TXN-88229,420.00,0.00,Posted",
      "GL-9044,2090-SUSPENSE,Branch 02,TXN-88229,0.00,420.00,Pending Sync",
    ].join("\n"),
  },
};

function downloadAttachment(
  name: string,
  meta?: UploadedFileMeta,
) {
  if (meta?.dataUrl) {
    const link = document.createElement("a");
    link.href = meta.dataUrl;
    link.download = name;
    link.click();
    return;
  }
  const seed = SEED_FILE_CONTENTS[name];
  const body =
    meta?.textContent ??
    seed?.text ??
    `IssuDesk attachment preview for ${name}\n${seed?.summary ?? ""}`;
  const url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function readUploadedFiles(
  fileList: FileList | null,
  onLoaded: (items: UploadedFileMeta[]) => void,
) {
  const arr = Array.from(fileList ?? []);
  if (arr.length === 0) return;
  Promise.all(
    arr.map(
      (file) =>
        new Promise<UploadedFileMeta>((resolve) => {
          const isText =
            file.type.startsWith("text/") ||
            /\.(csv|tsv|txt|md|json|log)$/i.test(file.name);
          const dataReader = new FileReader();
          dataReader.onload = () => {
            const dataUrl = typeof dataReader.result === "string" ? dataReader.result : undefined;
            if (isText) {
              const textReader = new FileReader();
              textReader.onload = () =>
                resolve({
                  name: file.name,
                  size: file.size,
                  type: file.type,
                  dataUrl,
                  textContent:
                    typeof textReader.result === "string" ? textReader.result : undefined,
                });
              textReader.onerror = () =>
                resolve({ name: file.name, size: file.size, type: file.type, dataUrl });
              textReader.readAsText(file);
            } else {
              resolve({ name: file.name, size: file.size, type: file.type, dataUrl });
            }
          };
          dataReader.onerror = () =>
            resolve({ name: file.name, size: file.size, type: file.type });
          dataReader.readAsDataURL(file);
        }),
    ),
  ).then(onLoaded);
}

function FilePreviewModal({
  name,
  ticket,
  meta,
  onClose,
  onOpenTicket,
}: {
  name: string;
  ticket: Ticket;
  meta?: UploadedFileMeta;
  onClose: () => void;
  onOpenTicket: (ticket: Ticket) => void;
}) {
  const ext = getFileExt(name).toUpperCase();
  const category = getFileCategory(name);
  const seed = SEED_FILE_CONTENTS[name];
  const csvRows = useMemo(() => {
    if (category !== "spreadsheet") return null;
    if (meta?.textContent) {
      return meta.textContent
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .slice(0, 50)
        .map((line) => line.split(","));
    }
    return seed?.rows ?? null;
  }, [category, meta?.textContent, seed?.rows]);

  return (
    <div
      className="modal-backdrop file-preview-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="file-preview-modal">
        <header className="file-preview-head">
          <div className="file-preview-title">
            <span className="file-ext-badge">{ext}</span>
            <div>
              <h2>{name}</h2>
              <p>
                {meta ? formatBytes(meta.size) : seed?.size ?? "Attachment"} · Attached to{" "}
                <b>{ticket.id}</b> ({ticket.module}) · {dateLabel(ticket.createdAt)}
              </p>
            </div>
          </div>
          <div className="file-preview-actions">
            <button
              type="button"
              className="button"
              onClick={() => {
                onClose();
                onOpenTicket(ticket);
              }}
            >
              View {ticket.id} <ArrowUpRight size={15} />
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => downloadAttachment(name, meta)}
            >
              <Download size={15} /> Download
            </button>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Close preview">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="file-preview-body">
          {category === "image" && meta?.dataUrl ? (
            <div className="file-preview-image-wrap">
              <img src={meta.dataUrl} alt={name} />
            </div>
          ) : category === "image" ? (
            <div className="file-preview-mock-screen">
              <div className="mock-browser-bar">
                <i />
                <i />
                <i />
                <span>CoreBanking · Fees &amp; Commission Statement Export</span>
              </div>
              <div className="mock-screen-content">
                <AlertCircle size={28} color="#dc2626" />
                <h3>Preparing download... (504 Gateway Timeout)</h3>
                <p>
                  Screenshot captured from <b>{ticket.module}</b> export queue ({ticket.id}). The
                  batch statement generator stopped responding after 60s.
                </p>
                <div className="mock-progress-bar">
                  <span />
                </div>
                <small>Captured: {fullDate(ticket.createdAt)} · {name}</small>
              </div>
            </div>
          ) : category === "spreadsheet" && csvRows ? (
            <div className="file-preview-table-wrap">
              <table className="file-preview-table">
                <thead>
                  <tr>
                    {csvRows[0]?.map((cell, index) => (
                      <th key={index}>{cell}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvRows.slice(1).map((row, rIndex) => (
                    <tr key={rIndex}>
                      {row.map((cell, cIndex) => (
                        <td key={cIndex}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : ext === "PDF" && meta?.dataUrl ? (
            <iframe className="file-preview-frame" src={meta.dataUrl} title={name} />
          ) : (
            <div className="file-preview-doc">
              <div className="file-preview-doc-meta">
                <FileText size={18} />
                <span>{seed?.summary ?? `Document preview for ${name}`}</span>
              </div>
              <pre>
                {meta?.textContent ??
                  seed?.text ??
                  `Ticket: ${ticket.id} — ${ticket.title}\nModule: ${ticket.module}\nStatus: ${ticket.status}\n\n${ticket.description}`}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type FileTab = "All" | "Images" | "Documents" | "Spreadsheets";

function FilesPage({
  tickets,
  filePreviews,
  onViewFile,
  onSelectTicket,
  query,
}: {
  tickets: Ticket[];
  filePreviews: Record<string, UploadedFileMeta>;
  onViewFile: (name: string, ticket: Ticket) => void;
  onSelectTicket: (ticket: Ticket) => void;
  query: string;
}) {
  const [typeFilter, setTypeFilter] = useState<FileTab>("All");
  const allFiles = tickets.flatMap((ticket) =>
    ticket.attachments.map((name) => ({
      name,
      ticket,
      category: getFileCategory(name),
      ext: getFileExt(name).toUpperCase(),
      meta: filePreviews[name],
      seed: SEED_FILE_CONTENTS[name],
    })),
  );
  const shown = allFiles.filter((item) => {
    if (typeFilter === "Images" && item.category !== "image") return false;
    if (typeFilter === "Documents" && item.category !== "document") return false;
    if (typeFilter === "Spreadsheets" && item.category !== "spreadsheet") return false;
    return `${item.name} ${item.ticket.id} ${item.ticket.title} ${item.ticket.module}`
      .toLowerCase()
      .includes(query.toLowerCase());
  });

  return (
    <div className="page files-page">
      <div className="tabbar">
        <Tabs
          value={typeFilter}
          onChange={setTypeFilter}
          items={[
            { id: "All" as const, label: "All files", count: allFiles.length },
            {
              id: "Images" as const,
              label: "Images",
              count: allFiles.filter((file) => file.category === "image").length,
            },
            {
              id: "Documents" as const,
              label: "Documents",
              count: allFiles.filter((file) => file.category === "document").length,
            },
            {
              id: "Spreadsheets" as const,
              label: "Spreadsheets",
              count: allFiles.filter((file) => file.category === "spreadsheet").length,
            },
          ]}
        />
      </div>
      <div className="table-wrap">
        <table className="data-table files-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>
                <FileText size={15} />
                File
              </th>
              <th>
                <Tag size={15} />
                Type
              </th>
              <th>
                <Hash size={15} />
                Ticket
              </th>
              <th>
                <AlignLeft size={15} />
                Subject
              </th>
              <th>
                <Boxes size={15} />
                Module
              </th>
              <th>Size</th>
              <th>
                <CalendarDays size={15} />
                Added
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map(({ name, ticket, category, ext, meta, seed }, index) => {
              const Icon =
                category === "image"
                  ? FileImage
                  : category === "spreadsheet"
                    ? FileSpreadsheet
                    : FileText;
              return (
                <tr key={`${ticket.id}-${name}`} onClick={() => onViewFile(name, ticket)}>
                  <td className="col-num">{index + 1}</td>
                  <td>
                    <span className="person-cell">
                      <span className={`file-icon type-${category}`}>
                        <Icon size={16} strokeWidth={1.75} />
                      </span>
                      {name}
                    </span>
                  </td>
                  <td>
                    <span className="file-ext-pill">{ext}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="file-ticket-link"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectTicket(ticket);
                      }}
                    >
                      {ticket.id}
                    </button>
                  </td>
                  <td className="muted-cell">
                    <span className="cell-title">{ticket.title}</span>
                  </td>
                  <td>
                    <span className="module-cell">
                      <i style={{ background: moduleColor(ticket.module) }} />
                      {ticket.module}
                    </span>
                  </td>
                  <td className="muted-cell">
                    {meta ? formatBytes(meta.size) : (seed?.size ?? "Attachment")}
                  </td>
                  <td className="muted-cell">{dateLabel(ticket.createdAt)}</td>
                  <td className="col-actions" onClick={(event) => event.stopPropagation()}>
                    <div className="file-row-actions">
                      <button
                        type="button"
                        className="icon-button"
                        title={`View ${name}`}
                        onClick={() => onViewFile(name, ticket)}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title={`Download ${name}`}
                        onClick={() => downloadAttachment(name, meta)}
                      >
                        <Download size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && (
          <EmptyState
            title="No matching files"
            text="Attach screenshots, PDFs, or CSV files to a ticket to see them here."
            icon={Folder}
          />
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  text,
  icon: Icon = Archive,
}: {
  title: string;
  text: string;
  icon?: typeof Archive;
}) {
  return (
    <div className="empty-state">
      <Icon size={30} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

const COMMENT_PREFIX = /^(commented|added an internal note): /;
function TicketDetail({
  ticket,
  currentUser,
  onClose,
  onUpdate,
  filePreviews,
  onViewFile,
  onUploadFiles,
  onStep,
  hasPrev,
  hasNext,
  settings,
  onDuplicate,
  onDelete,
  tickets,
  onOpen,
}: {
  tickets: Ticket[];
  onOpen: (id: string) => void;
  ticket: Ticket;
  currentUser: User;
  onClose: () => void;
  onUpdate: (ticket: Ticket) => void;
  filePreviews: Record<string, UploadedFileMeta>;
  onViewFile: (name: string, ticket: Ticket) => void;
  onUploadFiles: (items: UploadedFileMeta[]) => void;
  onStep: (direction: 1 | -1) => void;
  hasPrev: boolean;
  hasNext: boolean;
  settings: WorkspaceSettings;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [newStep, setNewStep] = useState("");
  const [mainTab, setMainTab] = useState<"details" | "resolution">("details");
  const [sideTab, setSideTab] = useState<"activity" | "attachments">("activity");
  const [comment, setComment] = useState("");
  const [internal, setInternal] = useState(false);
  const [resolution, setResolution] = useState(ticket.resolution ?? "");
  const canManage = currentUser.role === "Admin";
  const canWork = currentUser.role !== "Reporter";
  const [linkKind, setLinkKind] = useState<LinkKind>("Related to");
  const [linkTarget, setLinkTarget] = useState("");
  const linkRows = [
    ...(ticket.links ?? []).map((link) => ({
      key: `out-${link.kind}-${link.id}`,
      label: link.kind as string,
      other: tickets.find((item) => item.id === link.id),
      own: link,
    })),
    ...tickets.flatMap((item) =>
      (item.links ?? [])
        .filter((link) => link.id === ticket.id)
        .map((link) => ({
          key: `in-${link.kind}-${item.id}`,
          label: LINK_INVERSE[link.kind],
          other: item as Ticket | undefined,
          own: undefined as TicketLink | undefined,
        })),
    ),
  ].filter((row) => row.other);
  const linkable = tickets.filter(
    (item) => item.id !== ticket.id && !(ticket.links ?? []).some((link) => link.id === item.id),
  );
  const updateStatus = (status: Status) => {
    let holdReason = ticket.holdReason;
    if (status === "On Hold" && !holdReason) {
      holdReason = window.prompt("Reason for placing this ticket on hold:")?.trim();
      if (!holdReason) return;
    }
    if (status === "Resolved" && !resolution.trim()) return;
    if (status === "Resolved" && ticket.status !== "Resolved") {
      confetti();
      toast(`${ticket.id} resolved`);
    }
    onUpdate({
      ...ticket,
      status,
      holdReason,
      resolution: resolution || ticket.resolution,
      history: [
        ...ticket.history,
        makeHistory(
          currentUser.id,
          `moved the ticket from ${ticket.status} to ${status}`,
          "status",
          0,
        ),
      ],
    });
  };
  const addComment = (event: FormEvent) => {
    event.preventDefault();
    if (!comment.trim()) return;
    onUpdate({
      ...ticket,
      history: [
        ...ticket.history,
        makeHistory(
          currentUser.id,
          `${internal ? "added an internal note" : "commented"}: ${comment.trim()}`,
          "comment",
          0,
          internal,
        ),
      ],
    });
    setComment("");
  };
  const visibleHistory = ticket.history.filter((item) => !item.internal || canWork);
  // The conversation reads oldest to newest, so keep the latest message in view.
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    chatRef.current?.parentElement?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [visibleHistory.length, sideTab]);
  const attachFile = (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    readUploadedFiles(fileList, (loaded) => onUploadFiles(loaded));
    onUpdate({
      ...ticket,
      attachments: [...ticket.attachments, file.name],
      history: [...ticket.history, makeHistory(currentUser.id, `attached ${file.name}`, "file", 0)],
    });
    setSideTab("attachments");
  };
  const color = moduleColor(ticket.module);
  const subtasks = ticket.subtasks ?? [];
  const stepsDone = subtasks.filter((item) => item.done).length;
  const tags = ticket.tags ?? [];
  const watchers = ticket.watchers ?? [];
  const watching = watchers.includes(currentUser.id);
  const spareTags = settings.tags.filter((tag) => !tags.includes(tag));
  const logTime = (minutes: number) =>
    onUpdate({
      ...ticket,
      timeLogged: (ticket.timeLogged ?? 0) + minutes,
      history: [
        ...ticket.history,
        makeHistory(currentUser.id, `logged ${formatMinutes(minutes)} of work`, "status", 0),
      ],
    });
  return (
    <div
      className="modal-backdrop detail-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside className="ticket-detail">
        <header className="detail-bar">
          <button className="icon-button" onClick={onClose} aria-label="Close ticket">
            <X size={17} />
          </button>
          <div className="step-buttons">
            <button
              className="icon-button bordered"
              onClick={() => onStep(-1)}
              disabled={!hasPrev}
              aria-label="Previous ticket"
            >
              <ChevronUp size={16} />
            </button>
            <button
              className="icon-button bordered"
              onClick={() => onStep(1)}
              disabled={!hasNext}
              aria-label="Next ticket"
            >
              <ChevronDown size={16} />
            </button>
          </div>
          <div className="crumbs">
            <LifeBuoy size={16} strokeWidth={1.75} />
            <span>Tickets</span>
            <i>/</i>
            <b>{ticket.id}</b>
          </div>
          <button
            className="icon-button"
            onClick={onDuplicate}
            title="Duplicate ticket"
            aria-label="Duplicate ticket"
          >
            <CopyPlus size={16} strokeWidth={1.75} />
          </button>
          {canManage && (
            <button
              className="icon-button danger"
              onClick={() => {
                if (window.confirm(`Delete ${ticket.id}? This cannot be undone.`)) onDelete();
              }}
              title="Delete ticket"
              aria-label="Delete ticket"
            >
              <Trash2 size={16} strokeWidth={1.75} />
            </button>
          )}
          <StatusBadge status={ticket.status} />
        </header>
        <div className="detail-panes">
          <section className="detail-main">
            <div className="detail-hero">
              <span
                className="detail-mark"
                style={{ background: `linear-gradient(135deg, ${color}, ${color}99)` }}
              >
                <LifeBuoy size={22} strokeWidth={1.75} />
              </span>
              <h2>{ticket.title}</h2>
              <p className="ticket-description">{ticket.description}</p>
              <div className="detail-actions">
                <button
                  className={`button ${ticket.favorite ? "is-on" : ""}`}
                  onClick={() => onUpdate({ ...ticket, favorite: !ticket.favorite })}
                >
                  <Star size={15} fill={ticket.favorite ? "currentColor" : "none"} />
                  {ticket.favorite ? "Favorited" : "Favorite"}
                </button>
                <button
                  className="button"
                  onClick={() => navigator.clipboard?.writeText(ticket.id)}
                >
                  <Copy size={15} /> Copy ID
                </button>
                <button
                  className={`button ${watching ? "is-active" : ""}`}
                  onClick={() =>
                    onUpdate({
                      ...ticket,
                      watchers: watching
                        ? watchers.filter((id) => id !== currentUser.id)
                        : [...watchers, currentUser.id],
                    })
                  }
                >
                  <Eye size={15} /> {watching ? "Watching" : "Watch"}
                </button>
                <label className="button attachment-button" title="Attach a file">
                  <Paperclip size={15} /> Attach file
                  <input type="file" onChange={(event) => attachFile(event.target.files)} />
                </label>
              </div>
            </div>
            <div className="subtabs">
              <button
                className={mainTab === "details" ? "active" : ""}
                onClick={() => setMainTab("details")}
              >
                <Paperclip size={15} /> Details
              </button>
              {(canWork || ticket.resolution) && (
                <button
                  className={mainTab === "resolution" ? "active" : ""}
                  onClick={() => setMainTab("resolution")}
                >
                  <Check size={15} /> Resolution
                </button>
              )}
            </div>
            {mainTab === "details" ? (
              <>
                <div className="field-list">
                  <div className="field-row">
                    <span className="field-label">
                      <CircleDot size={16} strokeWidth={1.75} /> Status
                    </span>
                    <div className="field-value">
                      <Select
                        aria-label="Status"
                        value={ticket.status}
                        onChange={(event) => updateStatus(event.target.value as Status)}
                        disabled={!canWork && !["Resolved", "Closed"].includes(ticket.status)}
                      >
                        {STATUSES.map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Gauge size={16} strokeWidth={1.75} /> Priority
                    </span>
                    <div className="field-value">
                      <Select
                        aria-label="Priority"
                        value={ticket.priority}
                        disabled={!canManage}
                        onChange={(event) =>
                          onUpdate({ ...ticket, priority: event.target.value as Priority })
                        }
                      >
                        {PRIORITIES.map((priority) => (
                          <option key={priority}>{priority}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <CircleUser size={16} strokeWidth={1.75} /> Assignee
                    </span>
                    <div className="field-value">
                      <Select
                        aria-label="Assignee"
                        value={ticket.assigneeId ?? ""}
                        disabled={!canWork}
                        onChange={(event) => {
                          const assignee = userById(event.target.value);
                          onUpdate({
                            ...ticket,
                            assigneeId: event.target.value || undefined,
                            status:
                              event.target.value && ticket.status === "New"
                                ? "Assigned"
                                : ticket.status,
                            history: [
                              ...ticket.history,
                              makeHistory(
                                currentUser.id,
                                `assigned this ticket to ${assignee?.name ?? "no one"}`,
                                "assignment",
                                0,
                              ),
                            ],
                          });
                        }}
                      >
                        <option value="">Unassigned</option>
                        {USERS.filter((user) => user.role !== "Reporter").map((user) => (
                          <option value={user.id} key={user.id}>
                            {user.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <CalendarDays size={16} strokeWidth={1.75} /> Due date
                    </span>
                    <div className="field-value">
                      <input
                        aria-label="Due date"
                        type="date"
                        disabled={!canManage}
                        value={ticket.dueDate.slice(0, 10)}
                        onChange={(event) =>
                          event.target.value &&
                          onUpdate({
                            ...ticket,
                            dueDate: new Date(`${event.target.value}T17:00:00`).toISOString(),
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Timer size={16} strokeWidth={1.75} /> Target
                    </span>
                    <div className="field-value">
                      <span className={`target target-${targetInfo(ticket).tone}`}>
                        {targetInfo(ticket).label}
                      </span>
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Boxes size={16} strokeWidth={1.75} /> Module
                    </span>
                    <div className="field-value">
                      <span className="module-cell">
                        <i style={{ background: color }} />
                        {ticket.module}
                      </span>
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Tag size={16} strokeWidth={1.75} /> Category
                    </span>
                    <div className="field-value">{ticket.category}</div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <UserRound size={16} strokeWidth={1.75} /> Reporter
                    </span>
                    <div className="field-value">
                      <Avatar user={userById(ticket.reporterId)} size="sm" />
                      {userById(ticket.reporterId)?.name ?? "Unknown"}
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Clock3 size={16} strokeWidth={1.75} /> Created
                    </span>
                    <div className="field-value">{fullDateYear(ticket.createdAt)}</div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <TagsIcon size={16} strokeWidth={1.75} /> Tags
                    </span>
                    <div className="field-value tag-field">
                      {tags.map((tag) => (
                        <TagChip
                          key={tag}
                          tag={tag}
                          onRemove={
                            canWork
                              ? () => onUpdate({ ...ticket, tags: tags.filter((t) => t !== tag) })
                              : undefined
                          }
                        />
                      ))}
                      {canWork && spareTags.length > 0 && (
                        <Select
                          className="tag-add"
                          value=""
                          aria-label="Add a tag"
                          onChange={(event) =>
                            event.target.value &&
                            onUpdate({ ...ticket, tags: [...tags, event.target.value] })
                          }
                        >
                          <option value="">Add tag</option>
                          {spareTags.map((tag) => (
                            <option key={tag}>{tag}</option>
                          ))}
                        </Select>
                      )}
                      {tags.length === 0 && !canWork && <span className="target-muted">None</span>}
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Eye size={16} strokeWidth={1.75} /> Watchers
                    </span>
                    <div className="field-value">
                      {watchers.length > 0 ? (
                        <>
                          <div className="avatar-stack">
                            {watchers.map((id) => (
                              <Avatar key={id} user={userById(id)} size="sm" />
                            ))}
                          </div>
                          {watchers.map((id) => userById(id)?.name.split(" ")[0]).join(", ")}
                        </>
                      ) : (
                        <span className="target-muted">No one yet</span>
                      )}
                    </div>
                  </div>
                  <div className="field-row">
                    <span className="field-label">
                      <Clock3 size={16} strokeWidth={1.75} /> Time logged
                    </span>
                    <div className="field-value">
                      {formatMinutes(ticket.timeLogged ?? 0)}
                      {canWork && (
                        <span className="chip-buttons">
                          <button onClick={() => logTime(15)}>+15m</button>
                          <button onClick={() => logTime(60)}>+1h</button>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="detail-section">
                  <div className="detail-section-head">
                    <ClipboardList size={16} strokeWidth={1.75} /> Request details
                    {ticket.meta && <em>Captured when the ticket was raised</em>}
                  </div>
                  <dl className="request-details">
                    {(
                      [
                        ["Source", ticket.meta ? `${ticket.meta.source} · ${ticket.meta.origin}` : "Not recorded"],
                        ["Contact", ticket.meta?.contactEmail ?? userById(ticket.reporterId)?.email ?? "Unknown"],
                        ["Team", ticket.meta?.team ?? userById(ticket.reporterId)?.team ?? "Unknown"],
                        ["Browser", ticket.meta?.browser],
                        ["System", ticket.meta?.os],
                        ["Screen", ticket.meta?.screen],
                        ["Time zone", ticket.meta?.timezone],
                        ["Language", ticket.meta?.locale],
                        ["First reply due", ticket.meta && fullDate(ticket.meta.firstResponseDue)],
                        ["Resolution due", fullDate(ticket.dueDate)],
                      ] as [string, string | undefined][]
                    )
                      .filter((row) => row[1])
                      .map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd title={value}>{value}</dd>
                        </div>
                      ))}
                  </dl>
                  {ticket.meta ? (
                    <p className="request-auto">Filled in automatically: {ticket.meta.autoFilled.join(", ")}.</p>
                  ) : (
                    <p className="request-auto">
                      This ticket was raised before details were captured automatically.
                    </p>
                  )}
                </div>
                <div className="detail-section">
                  <div className="detail-section-head">
                    <ListChecks size={16} strokeWidth={1.75} /> Checklist
                    {subtasks.length > 0 && (
                      <em>
                        {stepsDone} of {subtasks.length} done
                      </em>
                    )}
                  </div>
                  {subtasks.length > 0 && (
                    <div className="progress-track checklist-progress">
                      <i style={{ width: `${(stepsDone / subtasks.length) * 100}%` }} />
                    </div>
                  )}
                  <div className="checklist">
                    {subtasks.map((item) => (
                      <div className={`checklist-item ${item.done ? "done" : ""}`} key={item.id}>
                        <CheckBox
                          checked={item.done}
                          label={item.text}
                          onChange={() =>
                            canWork &&
                            onUpdate({
                              ...ticket,
                              subtasks: subtasks.map((step) =>
                                step.id === item.id ? { ...step, done: !step.done } : step,
                              ),
                            })
                          }
                        />
                        <span>{item.text}</span>
                        {canWork && (
                          <button
                            className="icon-button"
                            aria-label={`Remove step: ${item.text}`}
                            onClick={() =>
                              onUpdate({
                                ...ticket,
                                subtasks: subtasks.filter((step) => step.id !== item.id),
                              })
                            }
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                    {subtasks.length === 0 && !canWork && (
                      <span className="target-muted">No steps yet</span>
                    )}
                  </div>
                  {canWork && (
                    <form
                      className="checklist-add"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!newStep.trim()) return;
                        onUpdate({
                          ...ticket,
                          subtasks: [
                            ...subtasks,
                            { id: crypto.randomUUID(), text: newStep.trim(), done: false },
                          ],
                        });
                        setNewStep("");
                      }}
                    >
                      <Plus size={15} />
                      <input
                        value={newStep}
                        onChange={(event) => setNewStep(event.target.value)}
                        placeholder="Add a step and press Enter"
                        aria-label="Add a checklist step"
                      />
                    </form>
                  )}
                </div>
                <div className="detail-section">
                  <div className="detail-section-head">
                    <Link2 size={16} strokeWidth={1.75} /> Linked tickets
                    {linkRows.length > 0 && <em>{linkRows.length}</em>}
                  </div>
                  {linkRows.length > 0 && (
                    <div className="link-list">
                      {linkRows.map((row) => (
                        <div className="link-row" key={row.key}>
                          <span className="link-kind">{row.label}</span>
                          <button className="link-open" onClick={() => onOpen(row.other!.id)}>
                            <span className="ticket-ref">{row.other!.id}</span>
                            <span>{row.other!.title}</span>
                          </button>
                          <StatusBadge status={row.other!.status} />
                          {row.own && canWork && (
                            <button
                              className="icon-button"
                              aria-label={`Remove link to ${row.other!.id}`}
                              title="Remove link"
                              onClick={() =>
                                onUpdate({
                                  ...ticket,
                                  links: (ticket.links ?? []).filter((link) => link !== row.own),
                                })
                              }
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {canWork ? (
                    <form
                      className="link-add"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!linkTarget) return;
                        onUpdate({
                          ...ticket,
                          links: [...(ticket.links ?? []), { id: linkTarget, kind: linkKind }],
                          history: [
                            ...ticket.history,
                            makeHistory(
                              currentUser.id,
                              `linked this ticket: ${linkKind.toLowerCase()} ${linkTarget}`,
                              "status",
                              0,
                            ),
                          ],
                        });
                        setLinkTarget("");
                      }}
                    >
                      <label className="select-control">
                        <Select
                          value={linkKind}
                          aria-label="Link type"
                          onChange={(event) => setLinkKind(event.target.value as LinkKind)}
                        >
                          {LINK_KINDS.map((kind) => (
                            <option key={kind}>{kind}</option>
                          ))}
                        </Select>
                      </label>
                      <label className="select-control link-target">
                        <Select
                          value={linkTarget}
                          aria-label="Ticket to link"
                          onChange={(event) => setLinkTarget(event.target.value)}
                        >
                          <option value="">Choose a ticket</option>
                          {linkable.map((item) => (
                            <option value={item.id} key={item.id}>
                              {item.id} · {item.title}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <button className="button" disabled={!linkTarget}>
                        <Plus size={15} /> Link
                      </button>
                    </form>
                  ) : (
                    linkRows.length === 0 && <p className="section-empty">No linked tickets.</p>
                  )}
                </div>
                <div className="detail-section">
                  <div className="detail-section-head">
                    <Workflow size={16} strokeWidth={1.75} /> Workflow
                  </div>
                  <div className="workflow-stepper">
                    {STATUSES.map((status, index) => {
                      const active = STATUSES.indexOf(ticket.status) >= index;
                      return (
                        <div className={active ? "done" : ""} key={status}>
                          <i>{active ? <Check size={10} strokeWidth={3} /> : index + 1}</i>
                          <span>{status}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {ticket.status === "On Hold" && (
                  <div className="callout warning">
                    <Clock3 size={16} />
                    <div>
                      <b>On hold</b>
                      <p>{ticket.holdReason}</p>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="resolution-box">
                <label htmlFor="resolution-summary">
                  Resolution summary{" "}
                  {ticket.status !== "Closed" && <small>required to resolve</small>}
                </label>
                <textarea
                  id="resolution-summary"
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value)}
                  readOnly={!canWork}
                  placeholder="Describe what was fixed and how it was verified..."
                />
                {canWork && (
                  <button
                    className="button"
                    onClick={() => onUpdate({ ...ticket, resolution })}
                    disabled={!resolution.trim() || resolution === (ticket.resolution ?? "")}
                  >
                    <Check size={15} /> Save summary
                  </button>
                )}
                {["Resolved", "Closed"].includes(ticket.status) && (
                  <div className="csat">
                    <span>How well was this ticket handled?</span>
                    <div className="csat-stars" role="group" aria-label="Satisfaction rating">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          type="button"
                          key={value}
                          className={value <= (ticket.rating ?? 0) ? "on" : ""}
                          aria-label={`Rate ${value} of 5`}
                          aria-pressed={ticket.rating === value}
                          onClick={() =>
                            onUpdate({
                              ...ticket,
                              rating: value,
                              history: [
                                ...ticket.history,
                                makeHistory(
                                  currentUser.id,
                                  `rated the resolution ${value} of 5`,
                                  "status",
                                  0,
                                ),
                              ],
                            })
                          }
                        >
                          <Star size={18} strokeWidth={1.75} />
                        </button>
                      ))}
                    </div>
                    <em>{ticket.rating ? `${ticket.rating} of 5` : "Not rated yet"}</em>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="detail-side">
            <div className="subtabs">
              <button
                className={sideTab === "activity" ? "active" : ""}
                onClick={() => setSideTab("activity")}
              >
                <Activity size={15} /> Activity <em>{visibleHistory.length}</em>
              </button>
              <button
                className={sideTab === "attachments" ? "active" : ""}
                onClick={() => setSideTab("attachments")}
              >
                <Folder size={15} /> Attachments <em>{ticket.attachments.length}</em>
              </button>
            </div>
            {sideTab === "activity" ? (
              <>
                <div className="detail-scroll">
                  <div className="chat" ref={chatRef}>
                    {visibleHistory.map((item) => {
                      const author = userById(item.authorId);
                      const message = item.kind === "comment" && item.text.match(COMMENT_PREFIX);
                      if (!message)
                        return (
                          <p className="chat-event" key={item.id}>
                            <b>{author?.name}</b> {item.text}
                            <span>{fullDate(item.at)}</span>
                          </p>
                        );
                      const mine = item.authorId === currentUser.id;
                      return (
                        <div
                          className={`chat-row${mine ? " mine" : ""}${item.internal ? " internal" : ""}`}
                          key={item.id}
                        >
                          {!mine && <Avatar user={author} size="md" />}
                          <div>
                            <span className="chat-meta">
                              {mine ? "You" : author?.name} · {fullDate(item.at)}
                              {item.internal && <em>Internal note</em>}
                            </span>
                            <p className="chat-bubble">{item.text.slice(message[0].length)}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <form className="comment-form" onSubmit={addComment}>
                  <textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder={internal ? "Add an internal note..." : "Write a comment..."}
                  />
                  <div>
                    {canWork && (
                      <label>
                        <input
                          type="checkbox"
                          checked={internal}
                          onChange={(event) => setInternal(event.target.checked)}
                        />{" "}
                        Internal note
                      </label>
                    )}
                    <span />
                    {settings.replies.length > 0 && (
                      <Select
                        className="reply-select"
                        value=""
                        aria-label="Insert a canned reply"
                        onChange={(event) => {
                          const picked = settings.replies.find(
                            (item) => item.id === event.target.value,
                          );
                          if (picked) setComment(comment ? `${comment}\n${picked.body}` : picked.body);
                        }}
                      >
                        <option value="">Canned reply</option>
                        {settings.replies.map((item) => (
                          <option value={item.id} key={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </Select>
                    )}
                    <button className="button button-primary">Send</button>
                  </div>
                </form>
              </>
            ) : (
              <div className="detail-scroll">
                {ticket.attachments.length > 0 ? (
                  <div className="detail-attachments">
                    {ticket.attachments.map((name) => {
                      const category = getFileCategory(name);
                      const Icon =
                        category === "image"
                          ? FileImage
                          : category === "spreadsheet"
                            ? FileSpreadsheet
                            : FileText;
                      return (
                        <div className="detail-attachment-chip" key={name}>
                          <button
                            type="button"
                            className="detail-attachment-open"
                            onClick={() => onViewFile(name, ticket)}
                          >
                            <Icon size={16} strokeWidth={1.75} />
                            <span>{name}</span>
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            title={`View ${name}`}
                            onClick={() => onViewFile(name, ticket)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            title={`Download ${name}`}
                            onClick={() => downloadAttachment(name, filePreviews[name])}
                          >
                            <Download size={15} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    title="No attachments yet"
                    text="Attach screenshots, PDFs, or CSV files to give this ticket more context."
                    icon={Paperclip}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function NewTicketModal({
  currentUser,
  onClose,
  onCreate,
  nextId,
  defaultAssigneeId,
  onUploadFiles,
  settings,
}: {
  currentUser: User;
  onClose: () => void;
  onCreate: (ticket: Ticket) => void;
  nextId: string;
  defaultAssigneeId?: string;
  onUploadFiles: (items: UploadedFileMeta[]) => void;
  settings: WorkspaceSettings;
}) {
  const [assigneeId, setAssigneeId] = useState(defaultAssigneeId ?? "");
  const [tags, setTags] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState<Priority>("Medium");
  const [module, setModule] = useState(MODULES[0]);
  const [files, setFiles] = useState<string[]>([]);
  const dueDays = settings.sla[priority];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onCreate({
      id: nextId,
      title,
      description,
      category,
      priority,
      module,
      reporterId: currentUser.id,
      assigneeId: assigneeId || undefined,
      createdAt: new Date().toISOString(),
      dueDate: new Date(Date.now() + dueDays * 86400000).toISOString(),
      status: assigneeId ? "Assigned" : "New",
      attachments: files,
      tags,
      history: [makeHistory(currentUser.id, "created this ticket", "created", 0)],
    });
  };
  return (
    <div className="modal-backdrop">
      <form className="new-ticket-modal" onSubmit={submit}>
        <header>
          <div>
            <span>NEW SUPPORT REQUEST</span>
            <h2>Create a ticket</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="form-body">
          <label>
            Title
            <input
              required
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="A clear, concise summary"
            />
          </label>
          <label>
            Description
            <textarea
              required
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What happened, what did you expect, and who is affected?"
            />
          </label>
          <div className="form-grid">
            <label>
              Category
              <Select value={category} onChange={(event) => setCategory(event.target.value)}>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </Select>
            </label>
            <label>
              Priority
              <Select
                value={priority}
                onChange={(event) => setPriority(event.target.value as Priority)}
              >
                {PRIORITIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </Select>
            </label>
            <label>
              Area / module
              <Select value={module} onChange={(event) => setModule(event.target.value)}>
                {MODULES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </Select>
            </label>
            <label>
              Assignee
              <Select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                <option value="">Unassigned</option>
                {USERS.filter((user) => user.role !== "Reporter").map((user) => (
                  <option value={user.id} key={user.id}>
                    {user.name}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          {settings.tags.length > 0 && (
            <div className="tag-picker">
              <span>Tags</span>
              <div>
                {settings.tags.map((tag) => {
                  const on = tags.includes(tag);
                  return (
                    <button
                      type="button"
                      key={tag}
                      aria-pressed={on}
                      className={`tag ${on ? "" : "tag-off"}`}
                      style={{ "--c": tagColor(tag) } as CSSProperties}
                      onClick={() =>
                        setTags(on ? tags.filter((item) => item !== tag) : [...tags, tag])
                      }
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <label className="upload-zone">
            <Paperclip size={20} />
            <b>Add screenshots or files</b>
            <span>PNG, JPG, PDF, or video up to 10 MB</span>
            <input
              type="file"
              multiple
              onChange={(event) => {
                const names = Array.from(event.target.files ?? []).map((file) => file.name);
                setFiles(names);
                readUploadedFiles(event.target.files, (loaded) => onUploadFiles(loaded));
              }}
            />
            {files.length > 0 && <small>{files.join(", ")}</small>}
          </label>
        </div>
        <footer>
          <span>
            Due in {dueDays} {dueDays === 1 ? "day" : "days"} · {priority} target, reported by{" "}
            {currentUser.name}
          </span>
          <div>
            <button type="button" className="button" onClick={onClose}>
              Cancel
            </button>
            <button className="button button-primary">Create {nextId}</button>
          </div>
        </footer>
      </form>
    </div>
  );
}

function ReportsPage({
  tickets,
  members,
  currentUser,
  onSelect,
}: {
  tickets: Ticket[];
  members: User[];
  currentUser: User;
  onSelect: (ticket: Ticket) => void;
}) {
  const [period, setPeriod] = useState("30");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [scope, setScope] = useState<"All" | "Open" | "Resolved">("All");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("all");

  const roleLabel = (user: User) =>
    user.id === "u1" ? "Owner" : user.role === "Agent" ? "User" : user.role;

  const scopedTickets = tickets.filter((ticket) => {
    const ageDays = Math.abs((now.getTime() - new Date(ticket.createdAt).getTime()) / 86400000);
    if (period !== "all" && ageDays > Number(period)) return false;
    if (moduleFilter !== "All" && ticket.module !== moduleFilter) return false;
    if (scope === "Open" && ["Resolved", "Closed"].includes(ticket.status)) return false;
    if (scope === "Resolved" && !["Resolved", "Closed"].includes(ticket.status)) return false;
    return true;
  });

  const selectedPerson =
    selectedMemberId === "all" ? null : members.find((user) => user.id === selectedMemberId) ?? null;

  const total = scopedTickets.length;
  const openTickets = scopedTickets.filter(
    (ticket) => !["Resolved", "Closed"].includes(ticket.status),
  );
  const pendingTickets = scopedTickets.filter((ticket) =>
    ["New", "Assigned", "On Hold"].includes(ticket.status),
  );
  const onHoldCount = scopedTickets.filter((ticket) => ticket.status === "On Hold").length;
  const queuedCount = scopedTickets.filter((ticket) =>
    ["New", "Assigned"].includes(ticket.status),
  ).length;
  const resolved = scopedTickets.filter((ticket) =>
    ["Resolved", "Closed"].includes(ticket.status),
  );
  const overdue = scopedTickets.filter(isOverdue);
  const unassigned = openTickets.filter((ticket) => !ticket.assigneeId);
  const criticalCount = openTickets.filter((ticket) => ticket.priority === "Critical").length;
  const resolutionRate = total ? Math.round((resolved.length / total) * 100) : 0;

  const statusCounts = STATUSES.map((status) => {
    const count = scopedTickets.filter((ticket) => ticket.status === status).length;
    return {
      status,
      count,
      share: total ? Math.round((count / total) * 100) : 0,
    };
  });
  const maxStatusCount = Math.max(...statusCounts.map((item) => item.count), 1);

  const priorityRows = (["Critical", "High", "Medium", "Low"] as Priority[]).map((prio) => {
    const items = scopedTickets.filter((ticket) => ticket.priority === prio);
    const open = items.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status)).length;
    const done = items.length - open;
    return {
      priority: prio,
      total: items.length,
      open,
      done,
      share: total ? Math.round((items.length / total) * 100) : 0,
    };
  });

  const moduleBreakdown = Array.from(new Set(scopedTickets.map((ticket) => ticket.module)))
    .map((mod) => {
      const items = scopedTickets.filter((ticket) => ticket.module === mod);
      const open = items.filter(
        (ticket) => !["Resolved", "Closed"].includes(ticket.status),
      ).length;
      const done = items.length - open;
      const late = items.filter(isOverdue).length;
      return {
        module: mod,
        total: items.length,
        open,
        done,
        late,
        share: total ? Math.round((items.length / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  const topModule = moduleBreakdown[0];

  const teamLoad = members
    .filter((user) => user.role !== "Reporter" && user.status !== "Deactivated")
    .map((user) => {
      const assigned = scopedTickets.filter((ticket) => ticket.assigneeId === user.id);
      const inProgress = assigned.filter((ticket) =>
        ["Assigned", "In Progress", "In Review"].includes(ticket.status),
      ).length;
      const done = assigned.filter((ticket) =>
        ["Resolved", "Closed"].includes(ticket.status),
      ).length;
      const late = assigned.filter(isOverdue).length;
      const rate = assigned.length ? Math.round((done / assigned.length) * 100) : 0;
      const avgProgress = assigned.length
        ? Math.round(
            assigned.reduce((sum, item) => sum + STATUS_PROGRESS[item.status], 0) / assigned.length,
          )
        : 0;
      return {
        user,
        assigned: assigned.length,
        inProgress,
        done,
        late,
        rate,
        avgProgress,
      };
    });

  // Individual report metrics when a specific member is selected
  const personAssigned = selectedPerson
    ? scopedTickets.filter((ticket) => ticket.assigneeId === selectedPerson.id)
    : [];
  const personReported = selectedPerson
    ? scopedTickets.filter((ticket) => ticket.reporterId === selectedPerson.id)
    : [];
  const personResolved = personAssigned.filter((ticket) =>
    ["Resolved", "Closed"].includes(ticket.status),
  );
  const personActive = personAssigned.filter(
    (ticket) => !["Resolved", "Closed"].includes(ticket.status),
  );
  const personPending = personAssigned.filter((ticket) =>
    ["New", "Assigned", "On Hold"].includes(ticket.status),
  );
  const personOverdue = personAssigned.filter(isOverdue);
  const personResolutionRate = personAssigned.length
    ? Math.round((personResolved.length / personAssigned.length) * 100)
    : 0;
  const personAvgProgress = personAssigned.length
    ? Math.round(
        personAssigned.reduce((sum, item) => sum + STATUS_PROGRESS[item.status], 0) /
          personAssigned.length,
      )
    : 0;
  const personInvolved = selectedPerson
    ? scopedTickets.filter(
        (ticket) =>
          ticket.assigneeId === selectedPerson.id ||
          ticket.reporterId === selectedPerson.id ||
          ticket.history.some((item) => item.authorId === selectedPerson.id),
      )
    : [];
  const personActions = selectedPerson
    ? scopedTickets
        .flatMap((ticket) =>
          ticket.history
            .filter((item) => item.authorId === selectedPerson.id)
            .map((item) => ({ ...item, ticket })),
        )
        .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    : [];

  const exportCsv = () => {
    const csvTickets = selectedPerson ? personInvolved : scopedTickets;
    const rows = [
      [
        "Ticket ID",
        "Title",
        "Area / Module",
        "Category",
        "Status",
        "Progress %",
        "Priority",
        "Reporter",
        "Assignee",
        "Created Date",
        "Due Date",
        "SLA Status",
      ],
      ...csvTickets.map((ticket) => [
        ticket.id,
        ticket.title,
        ticket.module,
        ticket.category,
        ticket.status,
        `${STATUS_PROGRESS[ticket.status]}%`,
        ticket.priority,
        userById(ticket.reporterId)?.name ?? "Unknown",
        userById(ticket.assigneeId)?.name ?? "Unassigned",
        ticket.createdAt.slice(0, 10),
        ticket.dueDate.slice(0, 10),
        isOverdue(ticket) ? "Overdue" : "On Track",
      ]),
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = selectedPerson
      ? `issudesk-${selectedPerson.name.toLowerCase().replace(/\s+/g, "-")}-report.csv`
      : `issudesk-operations-report-${period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const periodLabel =
    period === "all" ? "All recorded dates" : `Last ${period} days (ending Dec 10, 2026)`;

  return (
    <div className="page reports-page">
      <div className="tabbar no-print">
        <Tabs
          value={scope}
          onChange={setScope}
          items={[
            { id: "All" as const, label: "All tickets" },
            { id: "Open" as const, label: "Open" },
            { id: "Resolved" as const, label: "Resolved" },
          ]}
        />
        <div className="tabbar-actions">
          <button className="button" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
          <button className="button button-primary" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>
      <div className="filterbar no-print">
        <label className="select-control">
          <UserRound size={15} />
          <Select
            value={selectedMemberId}
            onChange={(event) => setSelectedMemberId(event.target.value)}
            aria-label="Select report view"
          >
            <option value="all">Workspace summary report</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                Individual: {member.name} ({roleLabel(member)})
              </option>
            ))}
          </Select>
        </label>
        <label className="select-control">
          <CalendarDays size={15} />
          <Select value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </Select>
        </label>
        <label className="select-control">
          <Filter size={15} />
          <Select value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}>
            <option value="All">All areas / modules</option>
            {MODULES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </label>
        {selectedPerson && (
          <button className="button" onClick={() => setSelectedMemberId("all")}>
            ← Back to workspace report
          </button>
        )}
      </div>

      {selectedPerson ? (
        <article className="report-document">
          <header className="report-masthead">
            <div className="report-masthead-top">
              <span className="report-badge">ISSUDESK · INDIVIDUAL PERFORMANCE REPORT</span>
              <div className="report-meta-pills">
                <span>Member ID: {selectedPerson.id.toUpperCase()}</span>
                <span>Generated: Dec 10, 2026</span>
                <span>Prepared by: {currentUser.name}</span>
              </div>
            </div>
            <div className="report-person-banner">
              <Avatar user={selectedPerson} size="lg" />
              <div>
                <h1>{selectedPerson.name} — Activity & Resolution Report</h1>
                <p className="report-subtitle">
                  {selectedPerson.email} · Role: <b>{roleLabel(selectedPerson)}</b> · Status:{" "}
                  <b>{selectedPerson.status}</b> · Reporting period: <b>{periodLabel}</b>
                </p>
              </div>
            </div>
          </header>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">01</span>
              <div>
                <h2>Individual Performance Summary</h2>
                <p>Issues resolved, active progress, and total contributions recorded so far</p>
              </div>
            </div>

            <div className="report-exec-summary">
              <p>
                So far during this period, <b>{selectedPerson.name}</b> has resolved{" "}
                <b>{personResolved.length}</b> assigned{" "}
                {personResolved.length === 1 ? "issue" : "issues"} (<b>{personResolutionRate}%</b>{" "}
                resolution rate across {personAssigned.length} assigned{" "}
                {personAssigned.length === 1 ? "ticket" : "tickets"}), currently carries{" "}
                <b>{personActive.length}</b> active{" "}
                {personActive.length === 1 ? "ticket" : "tickets"} (including{" "}
                <b>{personPending.length} pending</b>) with <b>{personAvgProgress}%</b> average
                workflow progress, submitted <b>{personReported.length}</b>{" "}
                {personReported.length === 1 ? "ticket" : "tickets"}, and logged{" "}
                <b>{personActions.length}</b> total{" "}
                {personActions.length === 1 ? "action" : "actions"} across the workspace.
              </p>
            </div>

            <div className="report-kpi-strip report-kpi-strip-6">
              <div className="report-kpi">
                <span>Issues resolved</span>
                <strong className="tone-green">{personResolved.length}</strong>
                <small>{personResolutionRate}% resolution rate</small>
              </div>
              <div className="report-kpi">
                <span>Pending</span>
                <strong className="tone-amber">{personPending.length}</strong>
                <small>New, assigned or on hold</small>
              </div>
              <div className="report-kpi">
                <span>Overall progress</span>
                <strong>{personAvgProgress}%</strong>
                <small>Avg across {personAssigned.length} assigned</small>
              </div>
              <div className="report-kpi">
                <span>In progress / open</span>
                <strong>{personActive.length}</strong>
                <small>{personOverdue.length} overdue</small>
              </div>
              <div className="report-kpi">
                <span>Tickets reported</span>
                <strong>{personReported.length}</strong>
                <small>Created by member</small>
              </div>
              <div className="report-kpi">
                <span>Actions logged</span>
                <strong>{personActions.length}</strong>
                <small>Updates, notes & fixes</small>
              </div>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">02</span>
              <div>
                <h2>Ticket Progress & Current Assignments</h2>
                <p>
                  Workflow completion progress across tickets assigned to or involving{" "}
                  {selectedPerson.name} ({personInvolved.length})
                </p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table report-register-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Ticket</th>
                    <th>Area / Module</th>
                    <th>Involvement</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Share</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {personInvolved.map((ticket) => {
                    const prog = STATUS_PROGRESS[ticket.status];
                    const roles: string[] = [];
                    if (ticket.assigneeId === selectedPerson.id) roles.push("Assignee");
                    if (ticket.reporterId === selectedPerson.id) roles.push("Reporter");
                    if (
                      roles.length === 0 &&
                      ticket.history.some((item) => item.authorId === selectedPerson.id)
                    )
                      roles.push("Contributor");
                    return (
                      <tr
                        key={ticket.id}
                        className="clickable-row"
                        onClick={() => onSelect(ticket)}
                      >
                        <td className="mono-id">{ticket.id}</td>
                        <td>
                          <b>{ticket.title}</b>
                        </td>
                        <td>{ticket.module}</td>
                        <td>{roles.join(" · ")}</td>
                        <td>
                          <StatusBadge status={ticket.status} />
                        </td>
                        <td className="bar-cell">
                          <div className="report-bar-track">
                            <i style={{ width: `${prog}%` }} />
                          </div>
                        </td>
                        <td className="num-cell">{prog}%</td>
                        <td className={isOverdue(ticket) ? "tone-red-cell" : ""}>
                          {dateLabel(ticket.dueDate)}
                          {isOverdue(ticket) ? " (Overdue)" : ""}
                        </td>
                      </tr>
                    );
                  })}
                  {personInvolved.length === 0 && (
                    <tr>
                      <td colSpan={8} className="report-empty-cell">
                        No tickets assigned to or involving {selectedPerson.name} in this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">03</span>
              <div>
                <h2>Resolved Issues & Outcomes</h2>
                <p>
                  Completed tickets resolved by {selectedPerson.name} ({personResolved.length})
                </p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table report-register-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Issue</th>
                    <th>Area / Module</th>
                    <th>Status</th>
                    <th>Resolution Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {personResolved.map((ticket) => (
                    <tr
                      key={ticket.id}
                      className="clickable-row"
                      onClick={() => onSelect(ticket)}
                    >
                      <td className="mono-id">{ticket.id}</td>
                      <td>
                        <b>{ticket.title}</b>
                      </td>
                      <td>{ticket.module}</td>
                      <td>
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td>{ticket.resolution || "Resolved and verified."}</td>
                    </tr>
                  ))}
                  {personResolved.length === 0 && (
                    <tr>
                      <td colSpan={5} className="report-empty-cell">
                        No resolved issues recorded for {selectedPerson.name} in this scope yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">04</span>
              <div>
                <h2>Work Completed & Activity Log</h2>
                <p>
                  Chronological record of everything {selectedPerson.name} has done so far (
                  {personActions.length} actions)
                </p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table report-register-table">
                <thead>
                  <tr>
                    <th>Date / Time</th>
                    <th>Type</th>
                    <th>Action Performed</th>
                    <th>Ticket</th>
                    <th>Area / Module</th>
                  </tr>
                </thead>
                <tbody>
                  {personActions.map((entry) => (
                    <tr
                      key={entry.id}
                      className="clickable-row"
                      onClick={() => onSelect(entry.ticket)}
                    >
                      <td style={{ whiteSpace: "nowrap" }}>{fullDate(entry.at)}</td>
                      <td>
                        <span className="report-action-kind">{entry.kind}</span>
                      </td>
                      <td>
                        <b>{selectedPerson.name}</b> {entry.text}
                      </td>
                      <td className="mono-id">
                        {entry.ticket.id} · {entry.ticket.title}
                      </td>
                      <td>{entry.ticket.module}</td>
                    </tr>
                  ))}
                  {personActions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="report-empty-cell">
                        No recorded actions for {selectedPerson.name} in this reporting period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <footer className="report-doc-footer">
            <span>IssuDesk Individual Report · {selectedPerson.name}</span>
            <span>
              {personResolved.length} resolved · {personActions.length} actions logged
            </span>
          </footer>
        </article>
      ) : (
        <article className="report-document">
          <header className="report-masthead">
            <div className="report-masthead-top">
              <span className="report-badge">ISSUDESK · SUPPORT OPERATIONS REPORT</span>
              <div className="report-meta-pills">
                <span>Report ID: RPT-2026-12</span>
                <span>Generated: Dec 10, 2026</span>
                <span>Prepared by: {currentUser.name}</span>
              </div>
            </div>
            <h1>Support Operations & SLA Performance Report</h1>
            <p className="report-subtitle">
              Reporting period: <b>{periodLabel}</b> · Area scope:{" "}
              <b>{moduleFilter === "All" ? "All Core Modules" : moduleFilter}</b> · Ticket filter:{" "}
              <b>{scope}</b>
            </p>
          </header>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">01</span>
              <div>
                <h2>Executive Summary</h2>
                <p>Key operational indicators and service-level health overview</p>
              </div>
            </div>

            <div className="report-exec-summary">
              <p>
                During this reporting window, <b>{total}</b> support{" "}
                {total === 1 ? "ticket was" : "tickets were"} recorded across{" "}
                <b>{moduleBreakdown.length}</b> core system{" "}
                {moduleBreakdown.length === 1 ? "module" : "modules"}. Currently,{" "}
                <b>{openTickets.length}</b>{" "}
                {openTickets.length === 1 ? "ticket remains" : "tickets remain"} open (
                {criticalCount} Critical priority), with <b>{pendingTickets.length} pending</b>{" "}
                ({queuedCount} queued and {onHoldCount} on hold), while <b>{resolved.length}</b>{" "}
                {resolved.length === 1 ? "has" : "have"} been resolved or closed (
                <b>{resolutionRate}%</b> resolution rate).{" "}
                {overdue.length > 0
                  ? `${overdue.length} ticket${overdue.length === 1 ? " is" : "s are"} currently past SLA due date and require immediate follow-up.`
                  : "All tickets in scope are currently within SLA deadlines."}{" "}
                {topModule
                  ? `Highest volume was reported in ${topModule.module} (${topModule.total} ticket${topModule.total === 1 ? "" : "s"}, ${topModule.share}% of total).`
                  : ""}
              </p>
            </div>

            <div className="report-kpi-strip report-kpi-strip-6">
              <div className="report-kpi">
                <span>Total tickets</span>
                <strong>{total}</strong>
                <small>In selected scope</small>
              </div>
              <div className="report-kpi">
                <span>Open backlog</span>
                <strong>{openTickets.length}</strong>
                <small>{criticalCount} critical priority</small>
              </div>
              <div className="report-kpi">
                <span>Pending</span>
                <strong className="tone-amber">{pendingTickets.length}</strong>
                <small>
                  {queuedCount} queued · {onHoldCount} on hold
                </small>
              </div>
              <div className="report-kpi">
                <span>Resolution rate</span>
                <strong className="tone-green">{resolutionRate}%</strong>
                <small>{resolved.length} resolved / closed</small>
              </div>
              <div className="report-kpi">
                <span>Overdue (SLA)</span>
                <strong className={overdue.length > 0 ? "tone-red" : ""}>{overdue.length}</strong>
                <small>{overdue.length > 0 ? "Requires escalation" : "On schedule"}</small>
              </div>
              <div className="report-kpi">
                <span>Unassigned</span>
                <strong>{unassigned.length}</strong>
                <small>Awaiting owner</small>
              </div>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">02</span>
              <div>
                <h2>Status & Priority Distribution</h2>
                <p>Workflow stage breakdown and severity mix across all scoped tickets</p>
              </div>
            </div>
            <div className="report-two-col">
              <div className="report-subcard">
                <h3>2.1 Breakdown by Workflow Status</h3>
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Volume</th>
                      <th>Share</th>
                      <th>Distribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {statusCounts.map((item) => (
                      <tr key={item.status}>
                        <td>
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="num-cell">{item.count}</td>
                        <td className="num-cell">{item.share}%</td>
                        <td className="bar-cell">
                          <div className="report-bar-track">
                            <i style={{ width: `${(item.count / maxStatusCount) * 100}%` }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="report-subcard">
                <h3>2.2 Breakdown by Priority Level</h3>
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Priority</th>
                      <th>Total</th>
                      <th>Open</th>
                      <th>Resolved</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityRows.map((row) => (
                      <tr key={row.priority}>
                        <td>
                          <PriorityBadge priority={row.priority} />
                        </td>
                        <td className="num-cell">{row.total}</td>
                        <td className="num-cell">{row.open}</td>
                        <td className="num-cell">{row.done}</td>
                        <td className="num-cell">{row.share}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">03</span>
              <div>
                <h2>Area / Module Breakdown</h2>
                <p>Incident concentration and SLA compliance across system modules</p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Area / Module</th>
                    <th>Total</th>
                    <th>Open</th>
                    <th>Resolved</th>
                    <th>Overdue</th>
                    <th>Share</th>
                    <th>Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {moduleBreakdown.map((row) => (
                    <tr key={row.module}>
                      <td>
                        <span className="report-module-name">
                          <i style={{ background: moduleColor(row.module) }} />
                          {row.module}
                        </span>
                      </td>
                      <td className="num-cell">{row.total}</td>
                      <td className="num-cell">{row.open}</td>
                      <td className="num-cell">{row.done}</td>
                      <td className={`num-cell ${row.late > 0 ? "tone-red-cell" : ""}`}>
                        {row.late}
                      </td>
                      <td className="num-cell">{row.share}%</td>
                      <td className="bar-cell">
                        <div className="report-bar-track">
                          <i
                            style={{
                              width: `${row.share}%`,
                              background: moduleColor(row.module),
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {moduleBreakdown.length === 0 && (
                    <tr>
                      <td colSpan={7} className="report-empty-cell">
                        No tickets match the selected report filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">04</span>
              <div>
                <h2>Agent Workload & Resolution Performance</h2>
                <p>
                  Active assignments, progress, and resolved issues — click any member to view their
                  individual report
                </p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table report-register-table">
                <thead>
                  <tr>
                    <th>Team Member</th>
                    <th>Role</th>
                    <th>Assigned</th>
                    <th>In Progress</th>
                    <th>Resolved</th>
                    <th>Overdue</th>
                    <th>Avg Progress</th>
                    <th>Resolution Rate</th>
                    <th className="no-print" />
                  </tr>
                </thead>
                <tbody>
                  {teamLoad.map(({ user, assigned, inProgress, done, late, rate, avgProgress }) => (
                    <tr
                      key={user.id}
                      className="clickable-row"
                      onClick={() => setSelectedMemberId(user.id)}
                    >
                      <td>
                        <div className="person-cell">
                          <Avatar user={user} size="sm" />
                          <span>{user.name}</span>
                        </div>
                      </td>
                      <td>{roleLabel(user)}</td>
                      <td className="num-cell">{assigned}</td>
                      <td className="num-cell">{inProgress}</td>
                      <td className="num-cell">{done}</td>
                      <td className={`num-cell ${late > 0 ? "tone-red-cell" : ""}`}>{late}</td>
                      <td className="num-cell">{avgProgress}%</td>
                      <td className="num-cell">{rate}%</td>
                      <td className="no-print">
                        <span className="home-link-btn">View report →</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-head">
              <span className="report-section-num">05</span>
              <div>
                <h2>Ticket Register (Appendix)</h2>
                <p>
                  Complete itemised log of tickets included in this report ({scopedTickets.length})
                </p>
              </div>
            </div>
            <div className="report-table-wrap">
              <table className="report-table report-register-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Area / Module</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assignee</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedTickets.map((ticket) => (
                    <tr key={ticket.id} onClick={() => onSelect(ticket)} className="clickable-row">
                      <td className="mono-id">{ticket.id}</td>
                      <td>
                        <b>{ticket.title}</b>
                      </td>
                      <td>{ticket.module}</td>
                      <td>
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td>
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td>{userById(ticket.assigneeId)?.name ?? "Unassigned"}</td>
                      <td className={isOverdue(ticket) ? "tone-red-cell" : ""}>
                        {dateLabel(ticket.dueDate)}
                        {isOverdue(ticket) ? " (Overdue)" : ""}
                      </td>
                    </tr>
                  ))}
                  {scopedTickets.length === 0 && (
                    <tr>
                      <td colSpan={7} className="report-empty-cell">
                        No tickets in this reporting scope.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <footer className="report-doc-footer">
            <span>IssuDesk Support Operations · Workspace Report</span>
            <span>End of report · {total} record(s)</span>
          </footer>
        </article>
      )}
    </div>
  );
}

type SettingsTab = "SLA targets" | "Canned replies" | "Tags" | "Automations";

function SettingsPage({
  settings,
  setSettings,
  tickets,
  canEdit,
}: {
  settings: WorkspaceSettings;
  setSettings: React.Dispatch<React.SetStateAction<WorkspaceSettings>>;
  tickets: Ticket[];
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<SettingsTab>("SLA targets");
  const [replyTitle, setReplyTitle] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [newTag, setNewTag] = useState("");
  const [ruleField, setRuleField] = useState<Rule["field"]>("module");
  const [ruleValue, setRuleValue] = useState("");
  const [ruleAction, setRuleAction] = useState<Rule["action"]>("assign");
  const [ruleTarget, setRuleTarget] = useState("");
  const ruleValues =
    ruleField === "module" ? MODULES : ruleField === "category" ? CATEGORIES : PRIORITIES;
  const ruleTargets =
    ruleAction === "assign"
      ? USERS.filter((user) => user.role !== "Reporter").map((user) => ({
          value: user.id,
          label: user.name,
        }))
      : (ruleAction === "priority" ? PRIORITIES : settings.tags).map((item) => ({
          value: item,
          label: item,
        }));
  const addRule = (event: FormEvent) => {
    event.preventDefault();
    if (!ruleValue || !ruleTarget) return;
    setSettings((current) => ({
      ...current,
      rules: [
        ...current.rules,
        {
          id: crypto.randomUUID(),
          field: ruleField,
          value: ruleValue,
          action: ruleAction,
          target: ruleTarget,
          enabled: true,
        },
      ],
    }));
    setRuleValue("");
    setRuleTarget("");
  };
  const open = tickets.filter((ticket) => !["Resolved", "Closed"].includes(ticket.status));
  const late = tickets.filter(isOverdue);
  const cleanTag = newTag.trim().toLowerCase().replace(/\s+/g, "-");
  const addReply = (event: FormEvent) => {
    event.preventDefault();
    if (!replyTitle.trim() || !replyBody.trim()) return;
    setSettings((current) => ({
      ...current,
      replies: [
        ...current.replies,
        { id: crypto.randomUUID(), title: replyTitle.trim(), body: replyBody.trim() },
      ],
    }));
    setReplyTitle("");
    setReplyBody("");
  };
  const addTag = (event: FormEvent) => {
    event.preventDefault();
    if (!cleanTag || settings.tags.includes(cleanTag)) return;
    setSettings((current) => ({ ...current, tags: [...current.tags, cleanTag].sort() }));
    setNewTag("");
  };
  return (
    <div className="page settings-page">
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "SLA targets" as const, label: "SLA targets", icon: Timer },
            {
              id: "Canned replies" as const,
              label: "Canned replies",
              icon: MessageSquare,
              count: settings.replies.length,
            },
            { id: "Tags" as const, label: "Tags", icon: TagsIcon, count: settings.tags.length },
            {
              id: "Automations" as const,
              label: "Automations",
              icon: Zap,
              count: settings.rules.length,
            },
          ]}
        />
        <div className="tabbar-actions">
          {canEdit ? (
            <button
              className="button"
              onClick={() => {
                if (window.confirm("Reset SLA targets, canned replies, tags and automations to the defaults? Saved views are removed too."))
                  setSettings(DEFAULT_SETTINGS);
              }}
            >
              <RotateCcw size={15} /> Reset defaults
            </button>
          ) : (
            <span className="result-count">
              <Lock size={13} /> Only admins can change settings
            </span>
          )}
        </div>
      </div>

      {tab === "SLA targets" && (
        <>
          <StatStrip
            items={[
              { label: "Open tickets", value: open.length, hint: "Counted against a target" },
              {
                label: "Late right now",
                value: late.length,
                hint: late.length ? "Past their due date" : "Nothing late",
                tone: late.length ? "tone-red" : "",
              },
              {
                label: "Fastest target",
                value: `${Math.min(...Object.values(settings.sla))}d`,
                hint: "Shortest time to resolve",
              },
            ]}
          />
          <div className="table-wrap">
            <table className="data-table settings-table">
              <thead>
                <tr>
                  <th className="col-num" />
                  <th>
                    <Gauge size={15} />
                    Priority
                  </th>
                  <th>
                    <Timer size={15} />
                    Resolve within
                  </th>
                  <th>
                    <LifeBuoy size={15} />
                    Open tickets
                  </th>
                  <th>
                    <AlertCircle size={15} />
                    Late
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...PRIORITIES].reverse().map((priority, index) => {
                  const lateCount = late.filter((ticket) => ticket.priority === priority).length;
                  return (
                    <tr key={priority}>
                      <td className="col-num">{index + 1}</td>
                      <td>
                        <PriorityBadge priority={priority} />
                      </td>
                      <td>
                        <span className="days-input">
                          <input
                            type="number"
                            min={1}
                            max={60}
                            disabled={!canEdit}
                            value={settings.sla[priority]}
                            aria-label={`Days to resolve ${priority} tickets`}
                            onChange={(event) => {
                              const days = Math.min(60, Math.max(1, Number(event.target.value) || 1));
                              setSettings((current) => ({
                                ...current,
                                sla: { ...current.sla, [priority]: days },
                              }));
                            }}
                          />
                          {settings.sla[priority] === 1 ? "day" : "days"}
                        </span>
                      </td>
                      <td className="muted-cell">
                        {open.filter((ticket) => ticket.priority === priority).length}
                      </td>
                      <td className={`muted-cell ${lateCount ? "tone-red" : ""}`}>{lateCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="timeline-hint">
            New tickets get their due date from these targets. Existing tickets keep the date they
            already have.
          </p>
        </>
      )}

      {tab === "Canned replies" && (
        <div className="feed-layout">
          <h3 className="feed-label">Saved replies</h3>
          {settings.replies.length > 0 ? (
            <div className="feed-card">
              {settings.replies.map((item) => (
                <div className="reply-row" key={item.id}>
                  <MessageSquare size={16} strokeWidth={1.75} />
                  <div>
                    <b>{item.title}</b>
                    <p>{item.body}</p>
                  </div>
                  {canEdit && (
                    <button
                      className="icon-button"
                      aria-label={`Delete reply: ${item.title}`}
                      title="Delete reply"
                      onClick={() =>
                        setSettings((current) => ({
                          ...current,
                          replies: current.replies.filter((reply) => reply.id !== item.id),
                        }))
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No canned replies"
              text="Save the answers you type most often and insert them from any ticket."
              icon={MessageSquare}
            />
          )}
          {canEdit && (
            <>
              <h3 className="feed-label">New reply</h3>
              <form className="feed-card settings-form" onSubmit={addReply}>
                <input
                  value={replyTitle}
                  onChange={(event) => setReplyTitle(event.target.value)}
                  placeholder="Name, e.g. Request more details"
                  aria-label="Reply name"
                />
                <textarea
                  value={replyBody}
                  onChange={(event) => setReplyBody(event.target.value)}
                  placeholder="The text that gets inserted into the comment box"
                  aria-label="Reply text"
                />
                <div>
                  <button
                    className="button button-primary"
                    disabled={!replyTitle.trim() || !replyBody.trim()}
                  >
                    <Plus size={15} /> Save reply
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      {tab === "Tags" && (
        <>
          {canEdit && (
            <form className="filterbar" onSubmit={addTag}>
              <label className="select-control tag-input">
                <TagsIcon size={15} />
                <input
                  value={newTag}
                  onChange={(event) => setNewTag(event.target.value)}
                  placeholder="New tag name"
                  aria-label="New tag name"
                />
              </label>
              <button className="button" disabled={!cleanTag || settings.tags.includes(cleanTag)}>
                <Plus size={15} /> Add tag
              </button>
              {cleanTag && settings.tags.includes(cleanTag) && (
                <span className="result-count">“{cleanTag}” already exists</span>
              )}
            </form>
          )}
          <div className="table-wrap">
            <table className="data-table settings-table">
              <thead>
                <tr>
                  <th className="col-num" />
                  <th>
                    <TagsIcon size={15} />
                    Tag
                  </th>
                  <th>
                    <LifeBuoy size={15} />
                    Tickets
                  </th>
                  <th>
                    <CircleDot size={15} />
                    Open
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {settings.tags.map((tag, index) => (
                  <tr key={tag}>
                    <td className="col-num">{index + 1}</td>
                    <td>
                      <TagChip tag={tag} />
                    </td>
                    <td className="muted-cell">
                      {tickets.filter((ticket) => ticket.tags?.includes(tag)).length}
                    </td>
                    <td className="muted-cell">
                      {open.filter((ticket) => ticket.tags?.includes(tag)).length}
                    </td>
                    <td className="col-actions">
                      {canEdit && (
                        <button
                          className="icon-button"
                          aria-label={`Delete tag ${tag}`}
                          title="Delete tag"
                          onClick={() =>
                            setSettings((current) => ({
                              ...current,
                              tags: current.tags.filter((item) => item !== tag),
                            }))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {settings.tags.length === 0 && (
              <EmptyState
                title="No tags yet"
                text="Tags group tickets across modules, such as regression or compliance."
                icon={TagsIcon}
              />
            )}
          </div>
        </>
      )}
      {tab === "Automations" && (
        <>
          {canEdit && (
            <form className="filterbar rule-form" onSubmit={addRule}>
              <span className="rule-word">When</span>
              <label className="select-control">
                <Select
                  value={ruleField}
                  aria-label="Rule field"
                  onChange={(event) => {
                    setRuleField(event.target.value as Rule["field"]);
                    setRuleValue("");
                  }}
                >
                  {(Object.keys(RULE_FIELDS) as Rule["field"][]).map((key) => (
                    <option value={key} key={key}>
                      {RULE_FIELDS[key]}
                    </option>
                  ))}
                </Select>
              </label>
              <span className="rule-word">is</span>
              <label className="select-control">
                <Select
                  value={ruleValue}
                  aria-label="Rule value"
                  onChange={(event) => setRuleValue(event.target.value)}
                >
                  <option value="">Choose</option>
                  {ruleValues.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
              </label>
              <span className="rule-word">then</span>
              <label className="select-control">
                <Select
                  value={ruleAction}
                  aria-label="Rule action"
                  onChange={(event) => {
                    setRuleAction(event.target.value as Rule["action"]);
                    setRuleTarget("");
                  }}
                >
                  {(Object.keys(RULE_ACTIONS) as Rule["action"][]).map((key) => (
                    <option value={key} key={key}>
                      {RULE_ACTIONS[key].toLowerCase()}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="select-control">
                <Select
                  value={ruleTarget}
                  aria-label="Rule target"
                  onChange={(event) => setRuleTarget(event.target.value)}
                >
                  <option value="">Choose</option>
                  {ruleTargets.map((item) => (
                    <option value={item.value} key={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </label>
              <button className="button" disabled={!ruleValue || !ruleTarget}>
                <Plus size={15} /> Add rule
              </button>
            </form>
          )}
          <div className="table-wrap">
            <table className="data-table settings-table">
              <thead>
                <tr>
                  <th className="col-num" />
                  <th>
                    <Zap size={15} />
                    When a new ticket has
                  </th>
                  <th>
                    <ArrowUpRight size={15} />
                    Then
                  </th>
                  <th>
                    <CircleDot size={15} />
                    Enabled
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {settings.rules.map((rule, index) => (
                  <tr key={rule.id} className={rule.enabled ? "" : "rule-off"}>
                    <td className="col-num">{index + 1}</td>
                    <td>
                      <span className="muted-inline">{RULE_FIELDS[rule.field]} is</span>{" "}
                      {rule.value}
                    </td>
                    <td>
                      <span className="muted-inline">{RULE_ACTIONS[rule.action]}</span>{" "}
                      {ruleTargetLabel(rule)}
                    </td>
                    <td>
                      {canEdit ? (
                        <CheckBox
                          checked={rule.enabled}
                          label={`${rule.enabled ? "Disable" : "Enable"} rule ${index + 1}`}
                          onChange={() =>
                            setSettings((current) => ({
                              ...current,
                              rules: current.rules.map((item) =>
                                item.id === rule.id ? { ...item, enabled: !item.enabled } : item,
                              ),
                            }))
                          }
                        />
                      ) : (
                        <span className="muted-cell">{rule.enabled ? "On" : "Off"}</span>
                      )}
                    </td>
                    <td className="col-actions">
                      {canEdit && (
                        <button
                          className="icon-button"
                          aria-label={`Delete rule ${index + 1}`}
                          title="Delete rule"
                          onClick={() =>
                            setSettings((current) => ({
                              ...current,
                              rules: current.rules.filter((item) => item.id !== rule.id),
                            }))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {settings.rules.length === 0 && (
              <EmptyState
                title="No automations yet"
                text="Rules run when a ticket is created, for example assigning Loan tickets to one agent."
                icon={Zap}
              />
            )}
          </div>
          <p className="timeline-hint">
            Rules run once, when a ticket is created. An assign rule never replaces an assignee the
            reporter already chose.
          </p>
        </>
      )}
    </div>
  );
}

function KnowledgePage({
  articles,
  setArticles,
  canEdit,
  currentUser,
  query,
}: {
  articles: Article[];
  setArticles: React.Dispatch<React.SetStateAction<Article[]>>;
  canEdit: boolean;
  currentUser: User;
  query: string;
}) {
  const [category, setCategory] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Article | null>(null);
  const [voted, setVoted] = useState<Record<string, "up" | "down">>({});
  const article = articles.find((item) => item.id === openId);
  const dateLabel = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const shown = articles.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      `${item.title} ${item.category} ${item.body}`.toLowerCase().includes(query.toLowerCase()),
  );
  const startNew = () =>
    setDraft({
      id: "",
      title: "",
      category: category === "All" ? ARTICLE_CATEGORIES[0] : category,
      body: "",
      updatedAt: "",
      authorId: currentUser.id,
      helpful: 0,
      unhelpful: 0,
    });
  const saveDraft = (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !draft.title.trim() || !draft.body.trim()) return;
    const saved: Article = {
      ...draft,
      id: draft.id || crypto.randomUUID(),
      title: draft.title.trim(),
      body: draft.body.trim(),
      updatedAt: new Date().toISOString(),
    };
    setArticles((current) =>
      draft.id ? current.map((item) => (item.id === draft.id ? saved : item)) : [saved, ...current],
    );
    setDraft(null);
    setOpenId(saved.id);
  };
  const vote = (id: string, direction: "up" | "down") => {
    if (voted[id]) return;
    setVoted((current) => ({ ...current, [id]: direction }));
    setArticles((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              helpful: item.helpful + (direction === "up" ? 1 : 0),
              unhelpful: item.unhelpful + (direction === "down" ? 1 : 0),
            }
          : item,
      ),
    );
  };

  if (draft)
    return (
      <div className="page knowledge-page">
        <div className="tabbar">
          <div className="tabbar-lead">
            <button className="button" onClick={() => setDraft(null)}>
              <ArrowLeft size={15} /> Cancel
            </button>
          </div>
        </div>
        <form className="kb-form" onSubmit={saveDraft}>
          <h2>{draft.id ? "Edit article" : "New article"}</h2>
          <label>
            Title
            <input
              autoFocus
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="What question does this answer?"
            />
          </label>
          <label>
            Category
            <Select
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            >
              {ARTICLE_CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
          <label>
            Article
            <textarea
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              placeholder="Leave an empty line between paragraphs."
            />
          </label>
          <footer>
            <button className="button button-primary" disabled={!draft.title.trim() || !draft.body.trim()}>
              <Check size={15} /> {draft.id ? "Save changes" : "Publish article"}
            </button>
          </footer>
        </form>
      </div>
    );

  if (article)
    return (
      <div className="page knowledge-page">
        <div className="tabbar">
          <div className="tabbar-lead">
            <button className="button" onClick={() => setOpenId(null)}>
              <ArrowLeft size={15} /> All articles
            </button>
          </div>
          {canEdit && (
            <div className="tabbar-actions">
              <button className="button" onClick={() => setDraft(article)}>
                <Pencil size={15} /> Edit
              </button>
              <button
                className="icon-button bordered danger"
                aria-label="Delete article"
                title="Delete article"
                onClick={() => {
                  if (!window.confirm(`Delete “${article.title}”? This cannot be undone.`)) return;
                  setArticles((current) => current.filter((item) => item.id !== article.id));
                  setOpenId(null);
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}
        </div>
        <article className="kb-article">
          <span className="kb-category">{article.category}</span>
          <h2>{article.title}</h2>
          <p className="kb-meta">
            Updated {dateLabel(article.updatedAt)} by{" "}
            {userById(article.authorId)?.name ?? "a former member"}
          </p>
          {article.body.split(/\n\s*\n/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          <div className="kb-feedback">
            <span>{voted[article.id] ? "Thanks for the feedback." : "Was this article helpful?"}</span>
            <button
              className={`button ${voted[article.id] === "up" ? "is-active" : ""}`}
              disabled={Boolean(voted[article.id])}
              onClick={() => vote(article.id, "up")}
            >
              <ThumbsUp size={15} /> Yes · {article.helpful}
            </button>
            <button
              className={`button ${voted[article.id] === "down" ? "is-active" : ""}`}
              disabled={Boolean(voted[article.id])}
              onClick={() => vote(article.id, "down")}
            >
              <ThumbsDown size={15} /> No · {article.unhelpful}
            </button>
          </div>
        </article>
      </div>
    );

  return (
    <div className="page knowledge-page">
      <div className="tabbar">
        <Tabs
          value={category}
          onChange={setCategory}
          items={[
            { id: "All", label: "All", count: articles.length },
            ...ARTICLE_CATEGORIES.map((item) => ({
              id: item,
              label: item,
              count: articles.filter((entry) => entry.category === item).length,
            })),
          ]}
        />
        {canEdit && (
          <div className="tabbar-actions">
            <button className="button" onClick={startNew}>
              <Plus size={15} /> New article
            </button>
          </div>
        )}
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>
                <BookOpen size={15} />
                Article
              </th>
              <th>
                <Folder size={15} />
                Category
              </th>
              <th>
                <Clock3 size={15} />
                Updated
              </th>
              <th>
                <ThumbsUp size={15} />
                Helpful
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item, index) => (
              <tr key={item.id} onClick={() => setOpenId(item.id)} className="clickable-row">
                <td className="col-num">{index + 1}</td>
                <td>
                  <button className="kb-title" onClick={() => setOpenId(item.id)}>
                    {item.title}
                  </button>
                </td>
                <td className="muted-cell">{item.category}</td>
                <td className="muted-cell">{dateLabel(item.updatedAt)}</td>
                <td className="muted-cell">
                  {item.helpful + item.unhelpful > 0
                    ? `${Math.round((item.helpful / (item.helpful + item.unhelpful)) * 100)}% of ${item.helpful + item.unhelpful}`
                    : "No votes"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <EmptyState
            title="No articles found"
            text={query ? "Try a different search term or category." : "Nothing in this category yet."}
            icon={BookOpen}
          />
        )}
      </div>
    </div>
  );
}

const SHORTCUTS: [string, string[]][] = [
  ["Create a ticket", ["C"]],
  ["Search", ["/"]],
  ["Search from anywhere", ["⌘", "K"]],
  ["Go to Home", ["G", "H"]],
  ["Go to All tickets", ["G", "T"]],
  ["Go to Inbox", ["G", "I"]],
  ["Go to Knowledge base", ["G", "K"]],
  ["Show this list", ["?"]],
  ["Close a dialog or ticket", ["Esc"]],
];

function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="invite-modal shortcuts-modal"
        role="dialog"
        aria-label="Keyboard shortcuts"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <span>HELP</span>
            <h2>Keyboard shortcuts</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="shortcut-list">
          {SHORTCUTS.map(([label, keys]) => (
            <div className="shortcut-row" key={label}>
              <span>{label}</span>
              <span>
                {keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="shortcut-note">
          <Keyboard size={14} /> Shortcuts are ignored while you are typing in a field.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const [members, setMembers] = useState<User[]>(() => withAccounts(USERS));
  const [sessionId, setSessionId] = useState<string | null>(readSession);
  const user = members.find((item) => item.id === sessionId && item.status !== "Deactivated");
  // The workspace applies the theme itself; the sign-in screen needs it too.
  useEffect(() => {
    if (user) return;
    const mode = localStorage.getItem("issudesk-theme-mode");
    const dark =
      mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.accent = localStorage.getItem("issudesk-theme-accent") ?? "violet";
  }, [user]);
  if (!user)
    return (
      <>
        <AuthScreen
          members={members}
          onCreate={(created) => setMembers((current) => [...current, created])}
          onSignIn={(id, remember) => {
            writeSession(id, remember);
            setSessionId(id);
          }}
        />
        <UiRuntime />
      </>
    );
  return (
    <Workspace
      key={user.id}
      userId={user.id}
      members={members}
      setMembers={setMembers}
      onSignOut={() => {
        writeSession(null);
        setSessionId(null);
        toast("Signed out");
      }}
    />
  );
}

function Workspace({
  userId,
  members,
  setMembers,
  onSignOut,
}: {
  userId: string;
  members: User[];
  setMembers: Dispatch<SetStateAction<User[]>>;
  onSignOut: () => void;
}) {
  const [tickets, setTickets] = useLocalTickets();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(NOTIFICATIONS);
  const [activeInboxId, setActiveInboxId] = useState<string | null>(NOTIFICATIONS[0]?.id ?? null);
  const [filePreviews, setFilePreviews] = useState<Record<string, UploadedFileMeta>>({});
  const [previewFile, setPreviewFile] = useState<{ name: string; ticket: Ticket } | null>(null);
  const registerUploadedFiles = (items: UploadedFileMeta[]) => {
    setFilePreviews((current) => {
      const next = { ...current };
      for (const item of items) next[item.name] = item;
      return next;
    });
  };
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("issudesk-theme-mode");
    return saved === "dark" || saved === "light" || saved === "system" ? saved : "light";
  });
  const [accent, setAccent] = useState<AccentTheme>(() => {
    const saved = localStorage.getItem("issudesk-theme-accent");
    return saved === "blue" ||
      saved === "indigo" ||
      saved === "emerald" ||
      saved === "violet" ||
      saved === "rose"
      ? saved
      : "violet";
  });
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  const resolvedTheme: "light" | "dark" =
    themeMode === "system" ? (systemDark ? "dark" : "light") : themeMode;
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.accent = accent;
    localStorage.setItem("issudesk-theme-mode", themeMode);
    localStorage.setItem("issudesk-theme-accent", accent);
  }, [resolvedTheme, themeMode, accent]);
  const [page, setPage] = useState("home");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingAssignedToMe, setCreatingAssignedToMe] = useState(false);
  const [inviting, setInviting] = useState(false);
  const currentUser = members.find((user) => user.id === userId) ?? USERS[0];
  const selected = tickets.find((ticket) => ticket.id === selectedId);
  const unreadNotificationCount = notifications.filter((item) => item.unread).length;

  const openInboxThread = (notificationId?: string) => {
    if (notificationId) {
      setActiveInboxId(notificationId);
      setNotifications((current) =>
        current.map((item) => (item.id === notificationId ? { ...item, unread: false } : item)),
      );
    } else if (!activeInboxId && notifications[0]) {
      setActiveInboxId(notifications[0].id);
    }
    setPage("inbox");
  };

  const replyToNotification = (notificationId: string, text: string) => {
    const target = notifications.find((item) => item.id === notificationId);
    setNotifications((current) =>
      current.map((item) =>
        item.id === notificationId
          ? {
              ...item,
              unread: false,
              replies: [
                ...item.replies,
                { id: crypto.randomUUID(), authorId: currentUser.id, text, time: "Just now" },
              ],
            }
          : item,
      ),
    );
    if (target?.ticketId) {
      setTickets((current) =>
        current.map((ticket) =>
          ticket.id === target.ticketId
            ? {
                ...ticket,
                history: [
                  ...ticket.history,
                  makeHistory(currentUser.id, `replied from inbox: ${text}`, "comment", 0),
                ],
              }
            : ticket,
        ),
      );
    }
  };
  const [settings, setSettings] = useState<WorkspaceSettings>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("issudesk-settings") ?? "null");
      return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  useEffect(() => localStorage.setItem("issudesk-settings", JSON.stringify(settings)), [settings]);
  const [articles, setArticles] = useState<Article[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("issudesk-articles") ?? "null");
      return Array.isArray(saved) ? saved : SEED_ARTICLES;
    } catch {
      return SEED_ARTICLES;
    }
  });
  useEffect(() => localStorage.setItem("issudesk-articles", JSON.stringify(articles)), [articles]);
  const monitoring = useMonitoring((title, body) =>
    setNotifications((current) => [
      {
        id: crypto.randomUUID(),
        userId: "u1",
        kind: "status",
        title,
        body,
        time: "Just now",
        unread: true,
        replies: [],
      },
      ...current,
    ]),
  );
  const ops = useOperations(
    members.filter((user) => user.role !== "Reporter" && user.status !== "Deactivated").map((user) => user.id),
    (title, body) =>
      setNotifications((current) => [
        { id: crypto.randomUUID(), userId: "u1", kind: "status", title, body, time: "Just now", unread: true, replies: [] },
        ...current,
      ]),
  );
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const pendingGo = useRef(0);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("issudesk-sidebar-collapsed") === "1",
  );
  useEffect(
    () => localStorage.setItem("issudesk-sidebar-collapsed", collapsed ? "1" : "0"),
    [collapsed],
  );
  const goTo = (id: string) => {
    setPage(id);
    setSearch("");
  };
  const focusSearch = () => {
    setSidebarOpen(false);
    searchRef.current?.focus();
    searchRef.current?.select();
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        focusSearch();
        return;
      }
      const element = event.target as HTMLElement;
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) ||
        element.isContentEditable
      )
        return;
      const key = event.key.toLowerCase();
      if (event.key === "Escape") {
        setShortcutsOpen((open) => {
          if (!open) setSelectedId(null);
          return false;
        });
        return;
      }
      if (Date.now() - pendingGo.current < 1200) {
        pendingGo.current = 0;
        const target = { h: "home", t: "tickets", i: "inbox", k: "knowledge" }[key];
        if (target) {
          event.preventDefault();
          setSelectedId(null);
          goTo(target);
        }
        return;
      }
      if (key === "g") pendingGo.current = Date.now();
      else if (event.key === "?") setShortcutsOpen(true);
      else if (event.key === "/") {
        event.preventDefault();
        focusSearch();
      } else if (key === "c") {
        event.preventDefault();
        setCreatingAssignedToMe(false);
        setCreating(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const jumpResults =
    PAGE_SEARCH[page]?.jump && search.trim()
      ? tickets
          .filter((ticket) =>
            `${ticket.id} ${ticket.title} ${ticket.module}`
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
          )
          .slice(0, 6)
      : null;
  const selectedIndex = tickets.findIndex((ticket) => ticket.id === selectedId);
  const nextId = useMemo(
    () =>
      `TKT-${String(Math.max(0, ...tickets.map((ticket) => Number(ticket.id.split("-")[1]))) + 1).padStart(4, "0")}`,
    [tickets],
  );
  const chat = useChat(currentUser.id);
  // Every way of raising a ticket goes through here, so each one arrives with
  // its contact, environment, targets, owner and checklist already filled in.
  const addTicket = (
    base: Ticket,
    source: TicketSource,
    origin: string,
    given: ("category" | "priority" | "module" | "dueDate")[],
  ) => {
    const ticket = enrichTicket(base, { source, origin, reporter: currentUser, settings, tickets, members, given });
    setTickets((items) => [ticket, ...items]);
    return ticket;
  };
  const updateTicket = (updated: Ticket) =>
    setTickets((items) => items.map((item) => (item.id === updated.id ? updated : item)));
  const toggleCompleteTicket = (ticket: Ticket) => {
    const isDone = ["Resolved", "Closed"].includes(ticket.status);
    const nextStatus: Status = isDone ? "In Progress" : "Resolved";
    updateTicket({
      ...ticket,
      status: nextStatus,
      resolution:
        nextStatus === "Resolved" && !ticket.resolution
          ? "Marked resolved from Home tasks."
          : ticket.resolution,
      history: [
        ...ticket.history,
        makeHistory(
          currentUser.id,
          `moved the ticket from ${ticket.status} to ${nextStatus}`,
          "status",
          0,
        ),
      ],
    });
  };
  const inviteMember = (name: string, email: string) => {
    const initials = name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    setMembers((current) => [
      ...current,
      {
        id: `u${current.length + 1}`,
        name,
        email,
        initials,
        role: "Reporter",
        color: "#e5edff",
        team: "Operations",
        lastActive: "Invited now",
        status: "Pending",
      },
    ]);
  };
  const select = (ticket: Ticket) => setSelectedId(ticket.id);
  let content;
  if (page === "home")
    content = (
      <Dashboard
        tickets={tickets}
        onSelect={select}
        currentUser={currentUser}
        onNavigate={goTo}
        onNewTicket={() => {
          setCreatingAssignedToMe(false);
          setCreating(true);
        }}
        onNewTask={() => {
          setCreatingAssignedToMe(true);
          setCreating(true);
        }}
        onInvite={() => setInviting(true)}
        onToggleComplete={toggleCompleteTicket}
      />
    );
  else if (page === "overview")
    content = (
      <OverviewPage tickets={tickets} members={members} onSelect={select} onNavigate={goTo} />
    );
  else if (page === "tickets" || page === "my-tickets" || page === "favorites")
    content = (
      <TicketsPage
        key={page}
        tickets={tickets}
        setTickets={setTickets}
        onSelect={select}
        currentUser={currentUser}
        initialMode={page === "my-tickets" ? "mine" : page === "favorites" ? "favorites" : "all"}
        query={search}
        tagOptions={settings.tags}
        views={settings.views}
        onSaveView={(view) =>
          setSettings((current) => ({ ...current, views: [...current.views, view] }))
        }
        onDeleteView={(id) =>
          setSettings((current) => ({
            ...current,
            views: current.views.filter((view) => view.id !== id),
          }))
        }
      />
    );
  else if (page === "inbox" || page === "notifications")
    content = (
      <NotificationsPage
        key={page}
        inboxMode={page === "inbox"}
        items={notifications}
        setItems={setNotifications}
        selectedId={activeInboxId}
        setSelectedId={setActiveInboxId}
        onOpenInbox={(id) => {
          setSearch("");
          openInboxThread(id);
        }}
        onOpenTicket={(ticketId) => setSelectedId(ticketId)}
        onReply={replyToNotification}
        query={search}
      />
    );
  else if (page === "activity") content = <ActivityPage tickets={tickets} query={search} />;
  else if (page === "timeline")
    content = <TimelinePage tickets={tickets} setTickets={setTickets} query={search} />;
  else if (page === "calendar")
    content = <CalendarPage tickets={tickets} onSelect={select} query={search} />;
  else if (page === "reports")
    content = (
      <ReportsPage
        tickets={tickets}
        members={members}
        currentUser={currentUser}
        onSelect={select}
      />
    );
  else if (page === "users")
    content = (
      <UsersPage
        tickets={tickets}
        setTickets={setTickets}
        members={members}
        setMembers={setMembers}
        onOpenInvite={() => setInviting(true)}
        query={search}
      />
    );
  else if (page === "servers")
    content = (
      <ServersPage
        monitoring={monitoring}
        canEdit={currentUser.role !== "Reporter"}
        query={search}
        onOpenIncidents={() => goTo("incidents")}
      />
    );
  else if (page === "incidents")
    content = (
      <IncidentsPage
        monitoring={monitoring}
        canEdit={currentUser.role !== "Reporter"}
        query={search}
        currentUserName={currentUser.name}
        onOpenTicket={(ticketId) => setSelectedId(ticketId)}
        onCreateTicket={(incident, assigneeId) => {
          const base: Ticket = {
            id: nextId,
            title: incident.title,
            description: `${incident.detail} Raised from incident ${incident.id}.`,
            category: "Other",
            priority: "Critical",
            module: "Infrastructure",
            reporterId: currentUser.id,
            assigneeId,
            createdAt: iso(0),
            dueDate: iso(settings.sla.Critical),
            status: assigneeId ? "Assigned" : "New",
            attachments: [],
            tags: ["incident"],
            history: [
              makeHistory(currentUser.id, `created this ticket from ${incident.id}`, "created", 0),
            ],
          };
          const ticket = addTicket(base, "Incident", incident.id, ["category", "priority", "module", "dueDate"]);
          return ticket.id;
        }}
      />
    );
  else if (page === "healthchecks")
    content = (
      <HealthchecksPage
        monitoring={monitoring}
        canEdit={currentUser.role !== "Reporter"}
        query={search}
      />
    );
  else if (page === "banking" || page === "releases") {
    const OpsPage = page === "banking" ? BankingPage : ReleasesPage;
    content = (
      <OpsPage
        ops={ops}
        currentUser={currentUser}
        members={members}
        tickets={tickets}
        canEdit={currentUser.role !== "Reporter"}
        query={search}
        onOpenTicket={setSelectedId}
        onCreateTicket={(request: OpsTicketRequest) =>
          addTicket(
            {
              id: nextId,
              title: request.title,
              description: request.description,
              category: request.category,
              priority: request.priority,
              module: request.module,
              reporterId: currentUser.id,
              createdAt: new Date().toISOString(),
              dueDate: new Date().toISOString(),
              status: "New",
              attachments: [],
              tags: request.tags,
              history: [makeHistory(currentUser.id, `created this ticket from ${request.origin}`, "created", 0)],
            },
            request.source,
            request.origin,
            ["category", "priority", "module"],
          ).id
        }
      />
    );
  } else if (page === "policies")
    content = (
      <PoliciesPage monitoring={monitoring} canEdit={currentUser.role !== "Reporter"} />
    );
  else if (page === "oncall")
    content = (
      <OnCallPage monitoring={monitoring} canEdit={currentUser.role !== "Reporter"} />
    );
  else if (page === "messages")
    content = (
      <ChatPage
        chat={chat}
        currentUser={currentUser}
        members={members}
        tickets={tickets}
        query={search}
        onOpenTicket={setSelectedId}
        onCreateTicket={(title, description, origin) =>
          addTicket(
            {
              id: nextId,
              title,
              description,
              category: "Other",
              priority: "Medium",
              module: "Unsorted",
              reporterId: currentUser.id,
              createdAt: new Date().toISOString(),
              dueDate: new Date().toISOString(),
              status: "New",
              attachments: [],
              history: [makeHistory(currentUser.id, `created this ticket from a message in ${origin}`, "created", 0)],
            },
            "Chat",
            origin,
            [],
          ).id
        }
      />
    );
  else if (page === "knowledge")
    content = (
      <KnowledgePage
        articles={articles}
        setArticles={setArticles}
        canEdit={currentUser.role !== "Reporter"}
        currentUser={currentUser}
        query={search}
      />
    );
  else if (page === "settings")
    content = (
      <SettingsPage
        settings={settings}
        setSettings={setSettings}
        tickets={tickets}
        canEdit={currentUser.role === "Admin"}
      />
    );
  else
    content = (
      <FilesPage
        tickets={tickets}
        filePreviews={filePreviews}
        onViewFile={(name, ticket) => setPreviewFile({ name, ticket })}
        onSelectTicket={select}
        query={search}
      />
    );
  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        setPage={goTo}
        open={sidebarOpen}
        setOpen={setSidebarOpen}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        onSearch={focusSearch}
        badges={{
          inbox: unreadNotificationCount,
          messages: chat.unread,
          notifications: notifications.length,
          tickets: tickets.length,
          incidents: monitoring.openIncidents.length,
          banking: ops.openAnomalies,
          "my-tickets": tickets.filter(
            (ticket) =>
              ticket.assigneeId === currentUser.id &&
              !["Resolved", "Closed"].includes(ticket.status),
          ).length,
        }}
        resolvedTheme={resolvedTheme}
        onToggleTheme={() => setThemeMode(resolvedTheme === "dark" ? "light" : "dark")}
        onHelp={() => setShortcutsOpen(true)}
        currentUser={currentUser}
        onProfile={() => setProfileOpen(true)}
        onSignOut={onSignOut}
      />
      <div className="app-main">
        <Header
          page={page}
          setSidebarOpen={setSidebarOpen}
          search={search}
          setSearch={setSearch}
          searchRef={searchRef}
          jumpResults={jumpResults}
          onJump={(ticket) => {
            setSearch("");
            searchRef.current?.blur();
            setSelectedId(ticket.id);
          }}
          hasUnread={unreadNotificationCount > 0}
          notifications={notifications}
          onOpenNotification={(id) => {
            setSearch("");
            openInboxThread(id);
          }}
          onMarkAllRead={() =>
            setNotifications((current) => current.map((item) => ({ ...item, unread: false })))
          }
          themeMode={themeMode}
          setThemeMode={setThemeMode}
          accent={accent}
          setAccent={setAccent}
          resolvedTheme={resolvedTheme}
          onNew={() => {
            setCreatingAssignedToMe(false);
            setCreating(true);
          }}
          onNotifications={() => goTo("notifications")}
        />
        <main>{content}</main>
      </div>
      {selected && (
        <TicketDetail
          key={selected.id}
          ticket={selected}
          currentUser={currentUser}
          onClose={() => setSelectedId(null)}
          onUpdate={updateTicket}
          filePreviews={filePreviews}
          onViewFile={(name, ticket) => setPreviewFile({ name, ticket })}
          onUploadFiles={registerUploadedFiles}
          onStep={(direction) => {
            const next = tickets[selectedIndex + direction];
            if (next) setSelectedId(next.id);
          }}
          hasPrev={selectedIndex > 0}
          hasNext={selectedIndex >= 0 && selectedIndex < tickets.length - 1}
          settings={settings}
          tickets={tickets}
          onOpen={setSelectedId}
          onDuplicate={() => {
            const copy: Ticket = {
              ...selected,
              id: nextId,
              title: `${selected.title} (copy)`,
              status: selected.assigneeId ? "Assigned" : "New",
              favorite: false,
              resolution: undefined,
              holdReason: undefined,
              timeLogged: 0,
              createdAt: new Date().toISOString(),
              subtasks: selected.subtasks?.map((step) => ({
                ...step,
                id: crypto.randomUUID(),
                done: false,
              })),
              history: [
                makeHistory(currentUser.id, `duplicated this ticket from ${selected.id}`, "created", 0),
              ],
            };
            setTickets((items) => [copy, ...items]);
            setSelectedId(copy.id);
          }}
          onDelete={() => {
            setTickets((items) => items.filter((item) => item.id !== selected.id));
            setSelectedId(null);
          }}
        />
      )}
      {creating && (
        <NewTicketModal
          currentUser={currentUser}
          onClose={() => setCreating(false)}
          nextId={nextId}
          defaultAssigneeId={creatingAssignedToMe ? currentUser.id : undefined}
          onUploadFiles={registerUploadedFiles}
          settings={settings}
          onCreate={(created) => {
            const ticket = addTicket(created, "Web form", `the ${page} page`, [
              "category",
              "priority",
              "module",
              "dueDate",
            ]);
            setNotifications((current) => [
              {
                id: crypto.randomUUID(),
                userId: currentUser.id,
                ticketId: ticket.id,
                kind: "assignment",
                title: `${currentUser.name} created ${ticket.id}`,
                body: `${ticket.title} · ${ticket.module} (${ticket.priority})`,
                time: "Just now",
                unread: true,
                replies: [],
              },
              ...current,
            ]);
            setCreating(false);
            setSelectedId(ticket.id);
            toast(`${ticket.id} created`);
          }}
        />
      )}
      {previewFile && (
        <FilePreviewModal
          name={previewFile.name}
          ticket={previewFile.ticket}
          meta={filePreviews[previewFile.name]}
          onClose={() => setPreviewFile(null)}
          onOpenTicket={(ticket) => setSelectedId(ticket.id)}
        />
      )}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
      {profileOpen && (
        <ProfileModal
          user={currentUser}
          onClose={() => setProfileOpen(false)}
          onSave={(saved) =>
            setMembers((current) => current.map((item) => (item.id === saved.id ? saved : item)))
          }
        />
      )}
      {page !== "messages" && !profileOpen && !selected && !creating && !inviting && !shortcutsOpen && !previewFile && (
        <QuickActions
          actions={[
            {
              label: "New ticket",
              icon: <Plus size={16} strokeWidth={1.75} />,
              onClick: () => {
                setCreatingAssignedToMe(false);
                setCreating(true);
              },
            },
            {
              label: "Search",
              icon: <Search size={16} strokeWidth={1.75} />,
              onClick: () => document.querySelector<HTMLInputElement>(".topbar-search input")?.focus(),
            },
            {
              label: "Shortcuts",
              icon: <Keyboard size={16} strokeWidth={1.75} />,
              onClick: () => setShortcutsOpen(true),
            },
          ]}
        />
      )}
      <UiRuntime />
      {inviting && (
        <InviteMemberModal onClose={() => setInviting(false)} onInvite={inviteMember} />
      )}
    </div>
  );
}
