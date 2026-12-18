import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CircleHelp,
  Clock3,
  Command,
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
  Home,
  Inbox,
  LayoutDashboard,
  List,
  Lock,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  MoreHorizontal,
  Palette,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  TicketCheck,
  Timeline as TimelineIcon,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  Users,
  X,
} from "lucide-react";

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

type User = {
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
};

const USERS: User[] = [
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

const SEED_TICKETS: Ticket[] = [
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

const NAV_MAIN = [
  { id: "home", label: "Home", icon: Home },
  { id: "inbox", label: "Inbox", icon: Inbox, badge: 4 },
  { id: "tickets", label: "All tickets", icon: TicketCheck, badge: 10 },
  { id: "favorites", label: "Favorites", icon: Star },
  { id: "notifications", label: "Notifications", icon: Bell, badge: 6 },
];

const NAV_WORKSPACE = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "my-tickets", label: "My tickets", icon: UserRound },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "reports", label: "Reports", icon: FileText },
  { id: "timeline", label: "Timeline", icon: TimelineIcon },
  { id: "users", label: "Users", icon: Users },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "files", label: "Files", icon: Folder },
];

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
        return ticket;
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

function Avatar({ user, size = "md" }: { user?: User; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`avatar avatar-${size}`} style={{ background: user?.color }}>
      {user?.initials ?? "—"}
    </span>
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
    <span className={`status status-${status.toLowerCase().replaceAll(" ", "-")}`}>{status}</span>
  );
}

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
  onHelp,
  ticketCount,
  unreadCount,
  notificationCount,
  resolvedTheme,
  onToggleTheme,
}: {
  page: string;
  setPage: (page: string) => void;
  open: boolean;
  setOpen: (value: boolean) => void;
  onHelp: () => void;
  ticketCount: number;
  unreadCount: number;
  notificationCount: number;
  resolvedTheme: "light" | "dark";
  onToggleTheme: () => void;
}) {
  const navigate = (id: string) => {
    setPage(id);
    setOpen(false);
  };
  return (
    <>
      {open && (
        <button className="sidebar-scrim" onClick={() => setOpen(false)} aria-label="Close menu" />
      )}
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <TicketCheck size={18} />
          </div>
          <span>IssuDesk</span>
          <button className="icon-button sidebar-close" onClick={() => setOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav>
          <div className="nav-section">
            {NAV_MAIN.map((item) => {
              const badge =
                item.id === "tickets"
                  ? ticketCount
                  : item.id === "inbox"
                    ? unreadCount || undefined
                    : item.id === "notifications"
                      ? notificationCount
                      : item.badge;
              return (
                <button
                  key={item.id}
                  className={`nav-item ${page === item.id ? "active" : ""}`}
                  onClick={() => navigate(item.id)}
                >
                  <item.icon size={17} strokeWidth={1.9} />
                  <span>{item.label}</span>
                  {badge !== undefined && <b>{badge}</b>}
                </button>
              );
            })}
          </div>
          <div className="nav-label">
            Workspace <Plus size={14} />
          </div>
          <div className="workspace-name">
            <div className="workspace-icon">I</div>
            <span>Support workspace</span>
            <ChevronDown size={14} />
          </div>
          <div className="nav-section workspace-links">
            {NAV_WORKSPACE.map((item) => (
              <button
                key={item.id}
                className={`nav-item ${page === item.id ? "active" : ""}`}
                onClick={() => navigate(item.id)}
              >
                <item.icon size={17} strokeWidth={1.9} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
        <div className="sidebar-footer">
          <button className="nav-item" onClick={onToggleTheme}>
            {resolvedTheme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            <span>{resolvedTheme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
          <button className="nav-item" onClick={onHelp}>
            <CircleHelp size={17} />
            <span>Help & support</span>
          </button>
          <div className="storage">
            <div>
              <span>Workspace storage</span>
              <b>64%</b>
            </div>
            <div className="storage-track">
              <span />
            </div>
            <small>3.2 GB of 5 GB used</small>
          </div>
        </div>
      </aside>
    </>
  );
}

function Header({
  currentUser,
  setCurrentUser,
  setSidebarOpen,
  onNew,
  onSearch,
  onNotifications,
  hasUnread,
  themeMode,
  setThemeMode,
  accent,
  setAccent,
  resolvedTheme,
}: {
  currentUser: User;
  setCurrentUser: (id: string) => void;
  setSidebarOpen: (value: boolean) => void;
  onNew: () => void;
  onSearch: () => void;
  onNotifications: () => void;
  hasUnread: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  accent: AccentTheme;
  setAccent: (accent: AccentTheme) => void;
  resolvedTheme: "light" | "dark";
}) {
  const [themeOpen, setThemeOpen] = useState(false);
  return (
    <header className="topbar">
      <button className="icon-button menu-button" onClick={() => setSidebarOpen(true)}>
        <Menu size={20} />
      </button>
      <button className="global-search" onClick={onSearch}>
        <Search size={17} />
        <span>Search or jump to...</span>
        <kbd>
          <Command size={12} />K
        </kbd>
      </button>
      <div className="topbar-actions">
        <div className="theme-control">
          <button
            type="button"
            className="icon-button"
            title="Theme & appearance"
            aria-label="Theme & appearance"
            onClick={() => setThemeOpen((open) => !open)}
          >
            {resolvedTheme === "dark" ? <Moon size={18} /> : <Palette size={18} />}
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
        <button className="icon-button notification-button" onClick={onNotifications}>
          <Bell size={19} />
          {hasUnread && <i />}
        </button>
        <button className="button button-primary" onClick={onNew}>
          <Plus size={17} /> New ticket
        </button>
        <label className="user-switcher" title="Switch demo user">
          <Avatar user={currentUser} size="md" />
          <span>
            <b>{currentUser.name}</b>
            <small>{currentUser.role === "Agent" ? "User" : currentUser.role}</small>
          </span>
          <ChevronDown size={14} />
          <select
            value={currentUser.id}
            onChange={(event) => setCurrentUser(event.target.value)}
            aria-label="Switch demo user"
          >
            {USERS.map((user) => (
              <option value={user.id} key={user.id}>
                {user.name} — {user.role === "Agent" ? "User" : user.role}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
}

function MetricCard({
  label,
  value,
  trend,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  trend: string;
  icon: typeof TicketCheck;
  tone: string;
}) {
  return (
    <div className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <Icon size={19} />
      </div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{trend}</small>
      </div>
    </div>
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
      <div className="page-heading home-heading">
        <div>
          <h1>Good morning, {currentUser.name.split(" ")[0]}</h1>
          <p>Thursday, December 10 · Here’s what’s happening across your workspace.</p>
        </div>
        <div className="home-header-actions">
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

      <section className="home-metrics-strip">
        <div className="home-metric">
          <div className="home-metric-label">
            <Folder size={14} /> Active tickets
          </div>
          <strong>{active.length}</strong>
          <small>{atRisk.length} at risk</small>
        </div>
        <div className="home-metric">
          <div className="home-metric-label">
            <CircleDashed size={14} /> Open tasks
          </div>
          <strong>{tickets.length}</strong>
          <small>{myAssigned.length} assigned to you</small>
        </div>
        <div className="home-metric">
          <div className="home-metric-label">
            <CheckCircle2 size={14} /> Completed
          </div>
          <strong>{completed.length}</strong>
          <small className="tone-green">this week</small>
        </div>
        <div className="home-metric">
          <div className="home-metric-label">
            <AlertCircle size={14} /> Overdue
          </div>
          <strong className="tone-red">{overdue.length}</strong>
          <small className="tone-red">need attention</small>
        </div>
      </section>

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
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE ANALYTICS & SLA HEALTH</span>
          <h1>Workspace overview</h1>
          <p>System-wide ticket pipeline, team capacity, and module hotspots.</p>
        </div>
        <div className="home-header-actions">
          <label className="button range-select">
            <CalendarDays size={16} />
            <select value={range} onChange={(event) => setRange(event.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="all">All time</option>
            </select>
            <ChevronDown size={14} />
          </label>
          <button className="button" onClick={() => onNavigate("reports")}>
            <FileText size={15} /> Full report
          </button>
        </div>
      </div>

      <div className="metrics">
        <MetricCard
          label="Open backlog"
          value={active.length}
          trend={`${scoped.length} total in period`}
          icon={TicketCheck}
          tone="blue"
        />
        <MetricCard
          label="SLA compliance"
          value={`${slaRate}%`}
          trend={`${overdue.length} overdue right now`}
          icon={CheckCircle2}
          tone="green"
        />
        <MetricCard
          label="Resolution rate"
          value={`${resolutionRate}%`}
          trend={`${resolved.length} resolved or closed`}
          icon={Check}
          tone="violet"
        />
        <MetricCard
          label="Critical & overdue"
          value={criticalOrOverdue.length}
          trend="Requires immediate triage"
          icon={AlertCircle}
          tone="red"
        />
      </div>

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
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
  compact?: boolean;
}) {
  return (
    <div className="table-wrap">
      <table className="ticket-table">
        <thead>
          <tr>
            <th>Ticket</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Assignee</th>
            {!compact && <th>Category</th>}
            <th>Due date</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id} onClick={() => onSelect(ticket)}>
              <td>
                <span className="ticket-id">{ticket.id}</span>
                <b>{ticket.title}</b>
                <small>{ticket.module}</small>
              </td>
              <td>
                <StatusBadge status={ticket.status} />
              </td>
              <td>
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td>
                <div className="person-cell">
                  <Avatar user={userById(ticket.assigneeId)} size="sm" />
                  <span>{userById(ticket.assigneeId)?.name ?? "Unassigned"}</span>
                </div>
              </td>
              {!compact && <td>{ticket.category}</td>}
              <td>
                <span className={isOverdue(ticket) ? "overdue-date" : ""}>
                  {isOverdue(ticket) && <Clock3 size={13} />}
                  {dateLabel(ticket.dueDate)}
                </span>
              </td>
            </tr>
          ))}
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
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  onSelect: (ticket: Ticket) => void;
  currentUser: User;
  initialMode?: "all" | "mine" | "favorites";
}) {
  const [view, setView] = useState<"list" | "board">("list");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [priority, setPriority] = useState("All");
  const filtered = tickets.filter((ticket) => {
    if (initialMode === "mine" && ticket.assigneeId !== currentUser.id) return false;
    if (initialMode === "favorites" && !ticket.favorite) return false;
    return (
      (status === "All" || ticket.status === status) &&
      (priority === "All" || ticket.priority === priority) &&
      `${ticket.id} ${ticket.title} ${ticket.module}`.toLowerCase().includes(query.toLowerCase())
    );
  });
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
  const title =
    initialMode === "mine"
      ? "My tickets"
      : initialMode === "favorites"
        ? "Favorites"
        : "All tickets";
  const subtitle =
    initialMode === "mine"
      ? "Everything currently assigned to you."
      : initialMode === "favorites"
        ? "The tickets you’re keeping a close eye on."
        : "Track, assign, and resolve every support request.";
  return (
    <div className="page tickets-page">
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="view-toggle">
          <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
            <List size={15} /> List
          </button>
          <button className={view === "board" ? "active" : ""} onClick={() => setView("board")}>
            <LayoutDashboard size={15} /> Board
          </button>
        </div>
      </div>
      <div className="toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tickets..."
          />
        </div>
        <label className="select-control">
          <Filter size={15} />
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option>All</option>
            {STATUSES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="select-control">
          <select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="All">All priorities</option>
            {PRIORITIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <span className="result-count">{filtered.length} tickets</span>
      </div>
      {view === "list" ? (
        <section className="panel table-panel">
          <TicketTable tickets={filtered} onSelect={onSelect} />
        </section>
      ) : (
        <div className="kanban">
          {STATUSES.map((column) => (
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

function NotificationsPage({
  inboxMode = false,
  items,
  setItems,
  selectedId,
  setSelectedId,
  onOpenInbox,
  onOpenTicket,
  onReply,
}: {
  inboxMode?: boolean;
  items: NotificationItem[];
  setItems: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  onOpenInbox: (id?: string) => void;
  onOpenTicket: (ticketId: string) => void;
  onReply: (notificationId: string, text: string) => void;
}) {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [tab, setTab] = useState("All");
  const [reply, setReply] = useState("");
  const tabbed = items.filter((item) => {
    if (tab === "Mentions") return item.kind === "mention";
    if (tab === "Assignments") return item.kind === "assignment";
    if (tab === "Comments") return item.kind === "comment";
    return true;
  });
  const shown = unreadOnly ? tabbed.filter((item) => item.unread) : tabbed;
  const unreadCount = items.filter((item) => item.unread).length;
  const selectedItem = shown.find((item) => item.id === selectedId) ?? items.find((item) => item.id === selectedId) ?? null;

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
      <div className="page-heading">
        <div>
          <h1>
            {inboxMode ? "Inbox" : "Notifications"}{" "}
            <span className="unread-pill">{unreadCount} unread</span>
          </h1>
          <p>
            {inboxMode
              ? "Updates and conversations synced directly from your notifications."
              : "Click any notification to open and reply to its conversation in Inbox."}
          </p>
        </div>
        <div className="notification-actions">
          <div className="view-toggle">
            <button className={!unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(false)}>
              All
            </button>
            <button className={unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(true)}>
              Unread
            </button>
          </div>
          {!inboxMode && (
            <button className="button button-primary" onClick={() => onOpenInbox()}>
              <Inbox size={16} /> Open Inbox
            </button>
          )}
          <button
            className="button"
            onClick={() =>
              setItems((current) => current.map((item) => ({ ...item, unread: false })))
            }
          >
            <Check size={16} /> Mark all as read
          </button>
        </div>
      </div>
      {inboxMode && (
        <div className="inbox-tabs">
          {[
            ["All", items.length],
            ["Mentions", items.filter((item) => item.kind === "mention").length],
            ["Assignments", items.filter((item) => item.kind === "assignment").length],
            ["Comments", items.filter((item) => item.kind === "comment").length],
          ].map(([label, count]) => (
            <button
              className={tab === label ? "active" : ""}
              onClick={() => {
                setTab(String(label));
                setSelectedId(null);
              }}
              key={label}
            >
              {label} <b>{count}</b>
            </button>
          ))}
        </div>
      )}
      <div className={inboxMode ? "inbox-layout" : ""}>
        <section className="notification-list">
          {shown.map((item) => {
            const user = userById(item.userId);
            return (
              <button
                className={`notification-row ${item.unread ? "unread" : ""} ${selectedId === item.id ? "selected" : ""}`}
                key={item.id}
                onClick={() => openNotification(item)}
              >
                {item.unread && <i className="unread-dot" />}
                <Avatar user={user} />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                  <span>
                    {item.time}
                    {item.replies.length > 0 && ` · ${item.replies.length} ${item.replies.length === 1 ? "reply" : "replies"}`}
                  </span>
                </div>
                {inboxMode ? (
                  <MessageSquare size={16} />
                ) : (
                  <span className="notif-inbox-pill">
                    Reply in Inbox <ArrowUpRight size={14} />
                  </span>
                )}
              </button>
            );
          })}
          {shown.length === 0 && (
            <EmptyState
              title="You're all caught up"
              text="No notifications match the current filter."
              icon={inboxMode ? Inbox : Bell}
            />
          )}
        </section>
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
                  <div style={{ flex: 1 }}>
                    <h2>{selectedItem.title}</h2>
                    <p>{selectedItem.time}</p>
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

function ActivityPage({ tickets }: { tickets: Ticket[] }) {
  const [filter, setFilter] = useState("All");
  const activity = tickets
    .flatMap((ticket) => ticket.history.map((item) => ({ ...item, ticket })))
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .filter((item) => {
      if (filter === "Status changes") return item.kind === "status";
      if (filter === "Comments") return item.kind === "comment";
      if (filter === "Assignments") return item.kind === "assignment";
      return true;
    })
    .slice(0, 16);
  return (
    <div className="page activity-page">
      <div className="page-heading">
        <div>
          <h1>Activity</h1>
          <p>Everything that’s changed across the workspace.</p>
        </div>
      </div>
      <div className="filter-tabs">
        {["All", "Status changes", "Comments", "Assignments"].map((item) => (
          <button
            className={filter === item ? "active" : ""}
            onClick={() => setFilter(item)}
            key={item}
          >
            {item}
          </button>
        ))}
      </div>
      <h3 className="date-group">RECENT</h3>
      <div className="activity-feed">
        {activity.map((item) => (
          <div className="activity-item" key={item.id}>
            <Avatar user={userById(item.authorId)} size="sm" />
            <div>
              <b>{userById(item.authorId)?.name}</b> <span>{item.text}</span> on{" "}
              <strong>{item.ticket.title}</strong>
            </div>
            <time>{fullDate(item.at)}</time>
          </div>
        ))}
      </div>
    </div>
  );
}

function TimelinePage({
  tickets,
  setTickets,
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
}) {
  const [query, setQuery] = useState("");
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
      <div className="page-heading">
        <div>
          <h1>Timeline</h1>
          <p>Schedules, due dates, and progress across support tickets.</p>
        </div>
      </div>
      <div className="timeline-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tickets"
          />
        </div>
        <label className="button range-select">
          <Filter size={15} />
          <select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option>All</option>
            {PRIORITIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <div className="view-toggle">
          {(["Weeks", "Months"] as const).map((item) => (
            <button
              className={scale === item ? "active" : ""}
              onClick={() => setScale(item)}
              key={item}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="button range-select">
          Group:{" "}
          <select defaultValue="Workspace">
            <option>Workspace</option>
            <option>Priority</option>
            <option>Assignee</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <button
          className="button"
          onClick={() => {
            setQuery("");
            setPriority("All");
          }}
        >
          <Clock3 size={15} /> Today
        </button>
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
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
}) {
  const [month, setMonth] = useState(new Date("2026-12-01T00:00:00"));
  const [mode, setMode] = useState<"Month" | "Week">("Month");
  const [query, setQuery] = useState("");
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
      <div className="page-heading">
        <div>
          <h1>Calendar</h1>
          <p>Deadlines and ticket activity across your workspace.</p>
        </div>
      </div>
      <div className="calendar-summary">
        <div><span>Due today</span><strong>{dueToday}</strong></div>
        <div><span>Overdue</span><strong className="summary-danger">{overdue}</strong></div>
        <div><span>Unassigned</span><strong>{unassigned}</strong></div>
        <div><span>Resolved</span><strong className="summary-success">{resolved}</strong></div>
      </div>
      <div className="calendar-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tickets"
          />
        </div>
        <label className="button range-select">
          <Filter size={15} />
          <select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option>All</option>
            {PRIORITIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="calendar-nav">
        <div className="calendar-controls">
          <button className="button" onClick={() => setMonth(new Date("2026-12-01T00:00:00"))}>
            Today
          </button>
          <button
            className="icon-button"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            ‹
          </button>
          <button
            className="icon-button"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            ›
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
        <div className="view-toggle">
          {(["Month", "Week"] as const).map((item) => (
            <button
              className={mode === item ? "active" : ""}
              onClick={() => setMode(item)}
              key={item}
            >
              {item}
            </button>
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
}: {
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  members: User[];
  setMembers: React.Dispatch<React.SetStateAction<User[]>>;
  onOpenInvite: () => void;
}) {
  const [tab, setTab] = useState<"Members" | "Roles & permissions">("Members");
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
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
      <div className="page-heading members-heading">
        <div>
          <h1>Members</h1>
          <p>
            {members.length} people in IssuDesk ·{" "}
            {members.filter((user) => user.status === "Pending").length} pending ·{" "}
            {members.filter((user) => user.status === "Deactivated").length} deactivated
          </p>
        </div>
        <button className="button button-primary" onClick={onOpenInvite}>
          <UserPlus size={16} /> Invite member
        </button>
      </div>
      <div className="members-tabs">
        {(["Members", "Roles & permissions"] as const).map((item) => (
          <button className={tab === item ? "active" : ""} onClick={() => setTab(item)} key={item}>
            {item}
          </button>
        ))}
      </div>
      {tab === "Members" && (
        <>
          <div className="members-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name or email"
              />
            </div>
            <div className="filter-tabs member-filters">
              {["All", "Owner", "Admin", "User", "Reporter"].map((item) => (
                <button
                  className={filter === item ? "active" : ""}
                  onClick={() => setFilter(item)}
                  key={item}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="members-table-wrap">
            <table className="members-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Active tickets</th>
                  <th>Total</th>
                  <th>Last active</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => {
                  const active = tickets.filter(
                    (ticket) => ticket.assigneeId === user.id && ticket.status !== "Closed",
                  ).length;
                  const total = tickets.filter((ticket) => ticket.assigneeId === user.id).length;
                  return (
                    <tr
                      key={user.id}
                      className={user.status === "Deactivated" ? "member-deactivated-row" : ""}
                    >
                      <td>
                        <Avatar user={user} />
                        <div>
                          <b>
                            {user.name}
                            {user.id === "u1" && <span> (you)</span>}
                          </b>
                          <small>{user.email}</small>
                        </div>
                      </td>
                      <td>
                        {user.id === "u1" ? (
                          <span className="owner-role">
                            <Crown size={15} /> Owner
                          </span>
                        ) : (
                          <select
                            value={displayRole(user)}
                            onChange={(event) => updateRole(user.id, event.target.value)}
                          >
                            <option value="Reporter">Reporter</option>
                            <option value="User">User</option>
                            <option value="Admin">Admin</option>
                          </select>
                        )}
                      </td>
                      <td>{active}</td>
                      <td>{total}</td>
                      <td className={user.lastActive === "Online" ? "online-text" : ""}>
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

function FilesPage({
  tickets,
  filePreviews,
  onViewFile,
  onSelectTicket,
}: {
  tickets: Ticket[];
  filePreviews: Record<string, UploadedFileMeta>;
  onViewFile: (name: string, ticket: Ticket) => void;
  onSelectTicket: (ticket: Ticket) => void;
}) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | "Images" | "Documents" | "Spreadsheets">(
    "All",
  );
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
      <div className="page-heading">
        <div>
          <h1>Files</h1>
          <p>View, inspect, and download attachments shared across support tickets.</p>
        </div>
        <div className="files-summary-pills">
          <span>{allFiles.length} total files</span>
          <span>{allFiles.filter((f) => f.category === "image").length} images</span>
          <span>{allFiles.filter((f) => f.category === "document").length} documents</span>
          <span>{allFiles.filter((f) => f.category === "spreadsheet").length} spreadsheets</span>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search files or ticket ID..."
          />
        </div>
        <div className="segmented-tabs">
          {(["All", "Images", "Documents", "Spreadsheets"] as const).map((item) => (
            <button
              key={item}
              className={typeFilter === item ? "active" : ""}
              onClick={() => setTypeFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <span className="result-count">{shown.length} files</span>
      </div>

      <section className="panel files-list">
        {shown.map(({ name, ticket, category, ext, meta, seed }) => {
          const Icon =
            category === "image"
              ? FileImage
              : category === "spreadsheet"
                ? FileSpreadsheet
                : FileText;
          return (
            <div
              className="file-row file-row-clickable"
              key={`${ticket.id}-${name}`}
              onClick={() => onViewFile(name, ticket)}
            >
              <div className={`file-icon type-${category}`}>
                <Icon size={20} />
              </div>
              <div className="file-main-info">
                <div className="file-title-line">
                  <b>{name}</b>
                  <span className="file-ext-pill">{ext}</span>
                </div>
                <span>
                  Attached to{" "}
                  <button
                    type="button"
                    className="file-ticket-link"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectTicket(ticket);
                    }}
                  >
                    {ticket.id}
                  </button>{" "}
                  · {ticket.title} · {ticket.module}
                </span>
              </div>
              <span className="file-size-meta">
                {meta ? formatBytes(meta.size) : seed?.size ?? "Attachment"}
              </span>
              <span className="file-date-meta">{dateLabel(ticket.createdAt)}</span>
              <div className="file-row-actions" onClick={(event) => event.stopPropagation()}>
                <button
                  type="button"
                  className="button"
                  onClick={() => onViewFile(name, ticket)}
                >
                  <Eye size={15} /> View
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title={`Download ${name}`}
                  onClick={() => downloadAttachment(name, meta)}
                >
                  <Download size={17} />
                </button>
              </div>
            </div>
          );
        })}
        {shown.length === 0 && (
          <EmptyState
            title="No matching files"
            text="Attach screenshots, PDFs, or CSV files to a ticket to see them here."
            icon={Folder}
          />
        )}
      </section>
    </div>
  );
}

function EmptyState({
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

function TicketDetail({
  ticket,
  currentUser,
  onClose,
  onUpdate,
  filePreviews,
  onViewFile,
  onUploadFiles,
}: {
  ticket: Ticket;
  currentUser: User;
  onClose: () => void;
  onUpdate: (ticket: Ticket) => void;
  filePreviews: Record<string, UploadedFileMeta>;
  onViewFile: (name: string, ticket: Ticket) => void;
  onUploadFiles: (items: UploadedFileMeta[]) => void;
}) {
  const [comment, setComment] = useState("");
  const [internal, setInternal] = useState(false);
  const [resolution, setResolution] = useState(ticket.resolution ?? "");
  const canManage = currentUser.role === "Admin";
  const canWork = currentUser.role !== "Reporter";
  const updateStatus = (status: Status) => {
    let holdReason = ticket.holdReason;
    if (status === "On Hold" && !holdReason) {
      holdReason = window.prompt("Reason for placing this ticket on hold:")?.trim();
      if (!holdReason) return;
    }
    if (status === "Resolved" && !resolution.trim()) return;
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
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside className="ticket-detail">
        <header>
          <div>
            <span>{ticket.id}</span>
            <StatusBadge status={ticket.status} />
          </div>
          <button className="icon-button" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="detail-scroll">
          <h2>{ticket.title}</h2>
          <p className="ticket-description">{ticket.description}</p>
          <div className="workflow-stepper">
            {STATUSES.map((status, index) => {
              const active = STATUSES.indexOf(ticket.status) >= index;
              return (
                <div className={active ? "done" : ""} key={status}>
                  <i>{active ? <Check size={11} /> : index + 1}</i>
                  <span>{status}</span>
                </div>
              );
            })}
          </div>
          <div className="detail-grid">
            <label>
              Status
              <select
                value={ticket.status}
                onChange={(event) => updateStatus(event.target.value as Status)}
                disabled={!canWork && !["Resolved", "Closed"].includes(ticket.status)}
              >
                {STATUSES.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={ticket.priority}
                disabled={!canManage}
                onChange={(event) =>
                  onUpdate({ ...ticket, priority: event.target.value as Priority })
                }
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority}>{priority}</option>
                ))}
              </select>
            </label>
            <label>
              Assignee
              <select
                value={ticket.assigneeId ?? ""}
                disabled={!canWork}
                onChange={(event) => {
                  const assignee = userById(event.target.value);
                  onUpdate({
                    ...ticket,
                    assigneeId: event.target.value || undefined,
                    status:
                      event.target.value && ticket.status === "New" ? "Assigned" : ticket.status,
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
              </select>
            </label>
            <label>
              Due date
              <input
                type="date"
                disabled={!canManage}
                value={ticket.dueDate.slice(0, 10)}
                onChange={(event) =>
                  onUpdate({
                    ...ticket,
                    dueDate: new Date(`${event.target.value}T17:00:00`).toISOString(),
                  })
                }
              />
            </label>
            <label>
              Category<span>{ticket.category}</span>
            </label>
            <label>
              Module<span>{ticket.module}</span>
            </label>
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
          {(canWork || ticket.resolution) && (
            <div className="resolution-box">
              <label>
                Resolution summary{" "}
                {ticket.status !== "Closed" && <small>required to resolve</small>}
              </label>
              <textarea
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
                readOnly={!canWork}
                placeholder="Describe what was fixed and how it was verified..."
              />
              <button
                className="text-button"
                onClick={() => onUpdate({ ...ticket, resolution })}
                disabled={!resolution.trim()}
              >
                Save summary
              </button>
            </div>
          )}
          {ticket.attachments.length > 0 && (
            <>
              <div className="section-heading">
                <h3>Attachments</h3>
                <span>{ticket.attachments.length}</span>
              </div>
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
                        <Icon size={15} />
                        <span>{name}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title={`View ${name}`}
                        onClick={() => onViewFile(name, ticket)}
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        title={`Download ${name}`}
                        onClick={() => downloadAttachment(name, filePreviews[name])}
                      >
                        <Download size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <div className="section-heading">
            <h3>Activity</h3>
            <span>{ticket.history.length}</span>
          </div>
          <div className="ticket-history">
            {ticket.history
              .filter((item) => !item.internal || canWork)
              .slice()
              .reverse()
              .map((item) => (
                <div key={item.id}>
                  <Avatar user={userById(item.authorId)} size="sm" />
                  <div>
                    <p>
                      <b>{userById(item.authorId)?.name}</b> {item.text}
                    </p>
                    <span>
                      {fullDate(item.at)} {item.internal && <em>Internal</em>}
                    </span>
                  </div>
                </div>
              ))}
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
            <label className="icon-button attachment-button" title="Attach a file">
              <Paperclip size={17} />
              <input
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  readUploadedFiles(event.target.files, (loaded) => {
                    onUploadFiles(loaded);
                  });
                  onUpdate({
                    ...ticket,
                    attachments: [...ticket.attachments, file.name],
                    history: [
                      ...ticket.history,
                      makeHistory(currentUser.id, `attached ${file.name}`, "file", 0),
                    ],
                  });
                }}
              />
            </label>
            <button className="button button-primary">Send</button>
          </div>
        </form>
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
}: {
  currentUser: User;
  onClose: () => void;
  onCreate: (ticket: Ticket) => void;
  nextId: string;
  defaultAssigneeId?: string;
  onUploadFiles: (items: UploadedFileMeta[]) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState<Priority>("Medium");
  const [module, setModule] = useState(MODULES[0]);
  const [files, setFiles] = useState<string[]>([]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const dueDays = { Low: 10, Medium: 5, High: 2, Critical: 1 }[priority];
    onCreate({
      id: nextId,
      title,
      description,
      category,
      priority,
      module,
      reporterId: currentUser.id,
      assigneeId: defaultAssigneeId,
      createdAt: new Date().toISOString(),
      dueDate: new Date(Date.now() + dueDays * 86400000).toISOString(),
      status: defaultAssigneeId ? "Assigned" : "New",
      attachments: files,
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
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as Priority)}
              >
                {PRIORITIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Area / module
              <select value={module} onChange={(event) => setModule(event.target.value)}>
                {MODULES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Reporter
              <input value={currentUser.name} disabled />
            </label>
          </div>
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
          <span>Due date will be set automatically from priority.</span>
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
      <div className="report-toolbar no-print">
        <div className="report-filter-group">
          <label className="select-control">
            <UserRound size={15} />
            <select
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
            </select>
          </label>
          <label className="select-control">
            <CalendarDays size={15} />
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="all">All time</option>
            </select>
          </label>
          <label className="select-control">
            <Filter size={15} />
            <select value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}>
              <option value="All">All areas / modules</option>
              {MODULES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented-tabs">
            {(["All", "Open", "Resolved"] as const).map((item) => (
              <button
                key={item}
                className={scope === item ? "active" : ""}
                onClick={() => setScope(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="report-export-actions">
          {selectedPerson && (
            <button className="button" onClick={() => setSelectedMemberId("all")}>
              ← Back to workspace report
            </button>
          )}
          <button className="button" onClick={() => window.print()}>
            <Printer size={16} /> Print / PDF
          </button>
          <button className="button button-primary" onClick={exportCsv}>
            <Download size={16} /> Export CSV
          </button>
        </div>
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

export default function App() {
  const [tickets, setTickets] = useLocalTickets();
  const [members, setMembers] = useState(USERS);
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
      : "blue";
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
  const [userId, setUserId] = useState("u1");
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
  const searchTickets = () => {
    const query = window.prompt("Search IssuDesk tickets by ID or title:");
    if (!query?.trim()) return;
    const result = tickets.find((ticket) =>
      `${ticket.id} ${ticket.title}`.toLowerCase().includes(query.toLowerCase()),
    );
    if (result) setSelectedId(result.id);
    else window.alert(`No ticket matched “${query}”.`);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchTickets();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });
  const nextId = useMemo(
    () =>
      `TKT-${String(Math.max(...tickets.map((ticket) => Number(ticket.id.split("-")[1]))) + 1).padStart(4, "0")}`,
    [tickets],
  );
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
  let content;
  if (page === "home")
    content = (
      <Dashboard
        tickets={tickets}
        onSelect={(ticket) => setSelectedId(ticket.id)}
        currentUser={currentUser}
        onNavigate={setPage}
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
      <OverviewPage
        tickets={tickets}
        members={members}
        onSelect={(ticket) => setSelectedId(ticket.id)}
        onNavigate={setPage}
      />
    );
  else if (page === "tickets")
    content = (
      <TicketsPage
        tickets={tickets}
        setTickets={setTickets}
        onSelect={(ticket) => setSelectedId(ticket.id)}
        currentUser={currentUser}
      />
    );
  else if (page === "my-tickets")
    content = (
      <TicketsPage
        tickets={tickets}
        setTickets={setTickets}
        onSelect={(ticket) => setSelectedId(ticket.id)}
        currentUser={currentUser}
        initialMode="mine"
      />
    );
  else if (page === "favorites")
    content = (
      <TicketsPage
        tickets={tickets}
        setTickets={setTickets}
        onSelect={(ticket) => setSelectedId(ticket.id)}
        currentUser={currentUser}
        initialMode="favorites"
      />
    );
  else if (page === "inbox")
    content = (
      <NotificationsPage
        inboxMode
        items={notifications}
        setItems={setNotifications}
        selectedId={activeInboxId}
        setSelectedId={setActiveInboxId}
        onOpenInbox={openInboxThread}
        onOpenTicket={(ticketId) => setSelectedId(ticketId)}
        onReply={replyToNotification}
      />
    );
  else if (page === "notifications")
    content = (
      <NotificationsPage
        items={notifications}
        setItems={setNotifications}
        selectedId={activeInboxId}
        setSelectedId={setActiveInboxId}
        onOpenInbox={openInboxThread}
        onOpenTicket={(ticketId) => setSelectedId(ticketId)}
        onReply={replyToNotification}
      />
    );
  else if (page === "activity") content = <ActivityPage tickets={tickets} />;
  else if (page === "timeline")
    content = <TimelinePage tickets={tickets} setTickets={setTickets} />;
  else if (page === "calendar")
    content = <CalendarPage tickets={tickets} onSelect={(ticket) => setSelectedId(ticket.id)} />;
  else if (page === "reports")
    content = (
      <ReportsPage
        tickets={tickets}
        members={members}
        currentUser={currentUser}
        onSelect={(ticket) => setSelectedId(ticket.id)}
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
      />
    );
  else
    content = (
      <FilesPage
        tickets={tickets}
        filePreviews={filePreviews}
        onViewFile={(name, ticket) => setPreviewFile({ name, ticket })}
        onSelectTicket={(ticket) => setSelectedId(ticket.id)}
      />
    );
  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        setPage={setPage}
        open={sidebarOpen}
        setOpen={setSidebarOpen}
        ticketCount={tickets.length}
        unreadCount={unreadNotificationCount}
        notificationCount={notifications.length}
        resolvedTheme={resolvedTheme}
        onToggleTheme={() => setThemeMode(resolvedTheme === "dark" ? "light" : "dark")}
        onHelp={() =>
          window.alert("IssuDesk help: create a ticket or contact your workspace administrator.")
        }
      />
      <div className="app-main">
        <Header
          currentUser={currentUser}
          setCurrentUser={setUserId}
          setSidebarOpen={setSidebarOpen}
          hasUnread={unreadNotificationCount > 0}
          themeMode={themeMode}
          setThemeMode={setThemeMode}
          accent={accent}
          setAccent={setAccent}
          resolvedTheme={resolvedTheme}
          onNew={() => {
            setCreatingAssignedToMe(false);
            setCreating(true);
          }}
          onSearch={searchTickets}
          onNotifications={() => setPage("notifications")}
        />
        <main>{content}</main>
      </div>
      {selected && (
        <TicketDetail
          ticket={selected}
          currentUser={currentUser}
          onClose={() => setSelectedId(null)}
          onUpdate={updateTicket}
          filePreviews={filePreviews}
          onViewFile={(name, ticket) => setPreviewFile({ name, ticket })}
          onUploadFiles={registerUploadedFiles}
        />
      )}
      {creating && (
        <NewTicketModal
          currentUser={currentUser}
          onClose={() => setCreating(false)}
          nextId={nextId}
          defaultAssigneeId={creatingAssignedToMe ? currentUser.id : undefined}
          onUploadFiles={registerUploadedFiles}
          onCreate={(ticket) => {
            setTickets((items) => [ticket, ...items]);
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
      {inviting && (
        <InviteMemberModal onClose={() => setInviting(false)} onInvite={inviteMember} />
      )}
    </div>
  );
}
