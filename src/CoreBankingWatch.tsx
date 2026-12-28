// What the console watches at a credit union without changing anything: how
// the application is used and where it fails, what mobile bankers recorded on
// their phones, and the audit trail.
import { useEffect, useState } from "react";
import { StatStrip, Tabs } from "./App";
import {
  DateBox,
  DateRange,
  Pill,
  Waiting,
  count,
  dateBox,
  day,
  dayTime,
  money,
  More,
  useLoad,
  usePaged,
  words,
} from "./coreBankingKit";
import { RotateCcw, Search } from "./icons";
import { Select } from "./ui";

type Page<T> = { items: T[]; next_cursor?: string | null };

const percent = (share?: number | null) =>
  typeof share === "number" && Number.isFinite(share) ? `${(share * 100).toFixed(share < 0.995 && share > 0.005 ? 1 : 0)}%` : "";

const milliseconds = (value?: number | null) =>
  typeof value === "number" && Number.isFinite(value)
    ? value >= 1000
      ? `${(value / 1000).toFixed(1)} s`
      : `${Math.round(value)} ms`
    : "";

const seconds = (value?: number | null) =>
  typeof value === "number" && Number.isFinite(value)
    ? value >= 90
      ? `${Math.round(value / 60)} min`
      : `${Math.round(value)} s`
    : "";

// ── usage and errors ─────────────────────────────────────────────────────

type Figures = {
  people: number;
  sessions: number;
  pageviews: number;
  errors: number;
  server_errors: number;
  rage_clicks: number;
  sessions_with_errors: number;
  error_free_rate: number;
  average_session_seconds: number;
  p95_ms?: number | null;
};

type MonitoringOverview = {
  active_now: number;
  open_issues: number;
  new_issues: number;
  current: Figures;
  previous: Figures;
};

type Issue = {
  id: number;
  kind: string;
  message: string;
  culprit?: string | null;
  source: string;
  status: string;
  last_screen?: string | null;
  occurrences: number;
  period_occurrences: number;
  people: number;
  first_seen_at: string;
  last_seen_at: string;
  last_release?: string | null;
  ticket?: { reference?: string | null; state: string; status?: string | null } | null;
};

type Screen = {
  screen: string;
  views: number;
  people: number;
  sessions: number;
  errors: number;
  rage_clicks: number;
  dead_clicks: number;
  average_seconds?: number | null;
  exit_rate: number;
};

type Person = {
  user_id: number;
  username?: string | null;
  role?: string | null;
  branch_code?: string | null;
  sessions: number;
  pageviews: number;
  errors: number;
  last_seen_at: string;
  app_version?: string | null;
  platform?: string | null;
};

type RouteSpeed = {
  name: string;
  calls: number;
  p50_ms: number;
  p95_ms: number;
  max_ms: number;
  server_errors: number;
  client_errors: number;
  error_rate: number;
};

type UsageView = "errors" | "screens" | "people" | "speed";

const against = (now: number, before: number) =>
  before === now ? "Same as the period before" : `${count(before)} in the period before`;

function IssuesTable({ from, to }: { from: string; to: string }) {
  const [status, setStatus] = useState("OPEN");
  const issues = useLoad<Page<Issue>>("/v1/monitoring/issues", {
    status,
    date_from: from,
    date_to: to,
    sort: "last_seen",
    limit: 100,
  });
  const rows = issues.data?.items ?? [];
  return (
    <>
      <div className="filterbar">
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Which errors">
          <option value="OPEN">Open</option>
          <option value="RESOLVED">Resolved</option>
          <option value="IGNORED">Ignored</option>
          <option value="">All</option>
        </Select>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "error" : "errors"}
          {issues.data?.next_cursor ? " shown, more exist" : ""}
        </span>
      </div>
      <Waiting
        loading={issues.loading && !issues.data}
        error={issues.error}
        reload={issues.reload}
        empty={
          issues.data && rows.length === 0
            ? { title: "No errors", text: "Nothing of this kind was caught in these days." }
            : false
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Error</th>
                <th>Where</th>
                <th>Times</th>
                <th>People</th>
                <th>First seen</th>
                <th>Last seen</th>
                <th>Status</th>
                <th>Ticket</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="cu-wrap">
                    {row.message}
                    <span className="cell-sub">{[row.kind, row.culprit].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td>
                    {words(row.source)}
                    {row.last_screen && <span className="cell-sub">{row.last_screen}</span>}
                  </td>
                  <td className="cu-num">
                    {count(row.period_occurrences)}
                    <span className="cell-sub">{count(row.occurrences)} ever</span>
                  </td>
                  <td className="cu-num">{count(row.people)}</td>
                  <td className="muted-cell">{dayTime(row.first_seen_at)}</td>
                  <td className="muted-cell">{dayTime(row.last_seen_at)}</td>
                  <td>
                    <Pill text={row.status} tone={row.status === "OPEN" ? "bad" : "plain"} />
                  </td>
                  <td className="mono-id">{row.ticket?.reference ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Waiting>
    </>
  );
}

function ScreensTable({ from, to }: { from: string; to: string }) {
  const screens = useLoad<Page<Screen>>("/v1/monitoring/screens", { date_from: from, date_to: to });
  const rows = screens.data?.items ?? [];
  return (
    <Waiting
      loading={screens.loading && !screens.data}
      error={screens.error}
      reload={screens.reload}
      empty={
        screens.data && rows.length === 0
          ? { title: "No screens used", text: "Nobody opened the application in these days, or capture is off." }
          : false
      }
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Screen</th>
              <th>Views</th>
              <th>People</th>
              <th>Visits</th>
              <th>Errors</th>
              <th>Angry clicks</th>
              <th>Clicks on nothing</th>
              <th>Time on it</th>
              <th>Left from here</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.screen}>
                <td className="mono-id">{row.screen}</td>
                <td className="cu-num">{count(row.views)}</td>
                <td className="cu-num">{count(row.people)}</td>
                <td className="cu-num">{count(row.sessions)}</td>
                <td className={`cu-num${row.errors ? " tone-red-cell" : ""}`}>{count(row.errors)}</td>
                <td className="cu-num">{count(row.rage_clicks)}</td>
                <td className="cu-num">{count(row.dead_clicks)}</td>
                <td className="cu-num">{seconds(row.average_seconds)}</td>
                <td className="cu-num">{percent(row.exit_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Waiting>
  );
}

function PeopleTable({ from, to }: { from: string; to: string }) {
  const people = useLoad<Page<Person>>("/v1/monitoring/people", { date_from: from, date_to: to, limit: 100 });
  const rows = people.data?.items ?? [];
  return (
    <Waiting
      loading={people.loading && !people.data}
      error={people.error}
      reload={people.reload}
      empty={
        people.data && rows.length === 0
          ? { title: "Nobody used it", text: "No member of staff opened the application in these days." }
          : false
      }
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Branch</th>
              <th>Visits</th>
              <th>Screen views</th>
              <th>Errors</th>
              <th>Last seen</th>
              <th>Version</th>
              <th>On</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.user_id}>
                <td className="mono-id">{row.username ?? `User ${row.user_id}`}</td>
                <td>{row.role ?? ""}</td>
                <td className="muted-cell">{row.branch_code ?? ""}</td>
                <td className="cu-num">{count(row.sessions)}</td>
                <td className="cu-num">{count(row.pageviews)}</td>
                <td className={`cu-num${row.errors ? " tone-red-cell" : ""}`}>{count(row.errors)}</td>
                <td className="muted-cell">{dayTime(row.last_seen_at)}</td>
                <td className="muted-cell">{row.app_version ?? ""}</td>
                <td className="muted-cell">{row.platform ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Waiting>
  );
}

function SpeedTable({ from, to }: { from: string; to: string }) {
  const routes = useLoad<{ items: RouteSpeed[] }>("/v1/monitoring/performance/routes", {
    date_from: from,
    date_to: to,
  });
  const rows = routes.data?.items ?? [];
  return (
    <Waiting
      loading={routes.loading && !routes.data}
      error={routes.error}
      reload={routes.reload}
      empty={
        routes.data && rows.length === 0
          ? { title: "No requests", text: "The server answered nothing in these days, or capture is off." }
          : false
      }
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Request</th>
              <th>Calls</th>
              <th>Usual</th>
              <th>Slow (1 in 20)</th>
              <th>Slowest</th>
              <th>Server errors</th>
              <th>Refused</th>
              <th>Failing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className="mono-id">{row.name}</td>
                <td className="cu-num">{count(row.calls)}</td>
                <td className="cu-num">{milliseconds(row.p50_ms)}</td>
                <td className="cu-num">{milliseconds(row.p95_ms)}</td>
                <td className="cu-num">{milliseconds(row.max_ms)}</td>
                <td className={`cu-num${row.server_errors ? " tone-red-cell" : ""}`}>{count(row.server_errors)}</td>
                <td className="cu-num">{count(row.client_errors)}</td>
                <td className="cu-num">{percent(row.error_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Waiting>
  );
}

export function UsageTab() {
  const [from, setFrom] = useState(dateBox(6));
  const [to, setTo] = useState(dateBox());
  const [view, setView] = useState<UsageView>("errors");
  const overview = useLoad<MonitoringOverview>("/v1/monitoring/overview", { date_from: from, date_to: to });
  const now = overview.data?.current;
  const before = overview.data?.previous;
  return (
    <>
      <div className="filterbar">
        <DateRange
          from={from}
          to={to}
          onChange={(nextFrom, nextTo) => {
            setFrom(nextFrom);
            setTo(nextTo);
          }}
        />
        <button className="button" onClick={overview.reload}>
          <RotateCcw size={14} /> Read again
        </button>
      </div>
      <Waiting loading={overview.loading && !overview.data} error={overview.error} reload={overview.reload}>
        {now && before && overview.data && (
          <StatStrip
            items={[
              {
                label: "Using it now",
                value: count(overview.data.active_now),
                hint: `${count(now.people)} people in these days`,
              },
              { label: "Visits", value: count(now.sessions), hint: against(now.sessions, before.sessions) },
              { label: "Screen views", value: count(now.pageviews), hint: against(now.pageviews, before.pageviews) },
              {
                label: "Errors",
                value: count(now.errors),
                hint: against(now.errors, before.errors),
                tone: now.errors > before.errors ? "tone-red" : "",
              },
              {
                label: "Visits without an error",
                value: percent(now.error_free_rate),
                hint: `${count(now.sessions_with_errors)} visits hit one`,
              },
              {
                label: "Open errors",
                value: count(overview.data.open_issues),
                hint: `${count(overview.data.new_issues)} new in these days`,
                tone: overview.data.new_issues ? "tone-amber" : "",
              },
              {
                label: "Slow requests take",
                value: milliseconds(now.p95_ms) || "No data",
                hint: `${count(now.server_errors)} server errors`,
              },
            ]}
          />
        )}
      </Waiting>
      <div className="tabbar cu-subtabs">
        <Tabs
          value={view}
          onChange={setView}
          items={[
            { id: "errors" as const, label: "Errors" },
            { id: "screens" as const, label: "Screens" },
            { id: "people" as const, label: "People" },
            { id: "speed" as const, label: "Speed" },
          ]}
        />
      </div>
      {view === "errors" && <IssuesTable from={from} to={to} />}
      {view === "screens" && <ScreensTable from={from} to={to} />}
      {view === "people" && <PeopleTable from={from} to={to} />}
      {view === "speed" && <SpeedTable from={from} to={to} />}
    </>
  );
}

// ── mobile bankers ───────────────────────────────────────────────────────

type Banker = {
  field_officer_id: number;
  full_name: string | null;
  username: string | null;
  branch_name: string | null;
  branch_code: string | null;
  phone: string | null;
  active: boolean;
  phone_sign_in: boolean;
  has_password: boolean;
  ledger: string | null;
  ledger_name: string | null;
  assigned_members: number;
};

type BankerTotals = {
  items: number;
  deposits: number;
  collected: string;
  withdrawals: number;
  withdrawn: string;
  net_cash: string;
  pending: number;
  pending_amount: string;
  approved: number;
  rejected: number;
  unreconciled: number;
  last_at: string | null;
};

type BankerDay = { banker: Banker; totals: BankerTotals };

type PhoneItem = {
  item_id: number;
  source: string;
  label: string;
  transaction_type: string;
  direction: string;
  amount: string;
  status: string;
  member_code: string | null;
  member_name: string | null;
  account: string | null;
  banker_name: string | null;
  reference: string | null;
  captured_at: string | null;
  transaction_date: string | null;
  description: string | null;
};

type PendingItem = {
  block: { code: string; message: string } | null;
  item: {
    item_id: number;
    source: string;
    label: string;
    amount: string;
    member_code: string | null;
    member_name: string | null;
    member_found: boolean;
    reference: string | null;
    created_at: string | null;
    possible_repeat: string | null;
    banker: { name: string; ledger: string | null; postable: boolean };
  };
};

type BankerView = "day" | "waiting" | "recorded";

const bankerName = (banker: Banker) =>
  banker.full_name?.trim() || banker.username || `Banker ${banker.field_officer_id}`;

function BankerDayTable({ on }: { on: string }) {
  const daily = useLoad<BankerDay[]>("/v1/mobile-banking/daily", { on });
  const rows = daily.data ?? [];
  const sum = (pick: (totals: BankerTotals) => string | number) =>
    rows.reduce((total, row) => total + Number(pick(row.totals) || 0), 0);
  return (
    <Waiting
      loading={daily.loading && !daily.data}
      error={daily.error}
      reload={daily.reload}
      empty={
        daily.data && rows.length === 0
          ? { title: "No mobile bankers", text: "This credit union has not set up any mobile banker." }
          : false
      }
    >
      <StatStrip
        items={[
          {
            label: "Bankers who recorded",
            value: `${rows.filter((row) => row.totals.items > 0).length} of ${rows.length}`,
            hint: `on ${day(on)}`,
          },
          { label: "Collected", value: `GHS ${money(sum((totals) => totals.collected))}`, hint: `${count(sum((totals) => totals.deposits))} deposits` },
          { label: "Paid out", value: `GHS ${money(sum((totals) => totals.withdrawn))}`, hint: `${count(sum((totals) => totals.withdrawals))} withdrawals` },
          {
            label: "Waiting for approval",
            value: count(sum((totals) => totals.pending)),
            hint: `GHS ${money(sum((totals) => totals.pending_amount))}`,
            tone: sum((totals) => totals.pending) ? "tone-amber" : "",
          },
          {
            label: "Rejected",
            value: count(sum((totals) => totals.rejected)),
            hint: `${count(sum((totals) => totals.unreconciled))} not yet checked`,
            tone: sum((totals) => totals.rejected) ? "tone-red" : "",
          },
        ]}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Banker</th>
              <th>Branch</th>
              <th>Phone sign-in</th>
              <th>Cash ledger</th>
              <th>Members</th>
              <th>Entries</th>
              <th>Collected</th>
              <th>Paid out</th>
              <th>Waiting</th>
              <th>Rejected</th>
              <th>Last entry</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ banker, totals }) => (
              <tr key={banker.field_officer_id} className={banker.active ? "" : "member-deactivated-row"}>
                <td>
                  {bankerName(banker)}
                  {banker.username && <span className="cell-sub mono-id">{banker.username}</span>}
                </td>
                <td className="muted-cell">{banker.branch_name ?? banker.branch_code ?? ""}</td>
                <td>
                  {!banker.active ? (
                    <Pill text="Not active" tone="plain" />
                  ) : banker.phone_sign_in && banker.has_password ? (
                    <Pill text="Ready" tone="good" />
                  ) : (
                    <Pill text={banker.has_password ? "Switched off" : "No password set"} tone="warn" />
                  )}
                </td>
                <td>
                  {banker.ledger ? (
                    <>
                      <span className="mono-id">{banker.ledger}</span>
                      {banker.ledger_name && <span className="cell-sub">{banker.ledger_name}</span>}
                    </>
                  ) : (
                    <Pill text="None given" tone="bad" />
                  )}
                </td>
                <td className="cu-num">{count(banker.assigned_members)}</td>
                <td className="cu-num">{count(totals.items)}</td>
                <td className="cu-num">{money(totals.collected)}</td>
                <td className="cu-num">{money(totals.withdrawn)}</td>
                <td className={`cu-num${totals.pending ? " tone-amber-cell" : ""}`}>
                  {totals.pending > 0 ? `${count(totals.pending)} (${money(totals.pending_amount)})` : "0"}
                </td>
                <td className={`cu-num${totals.rejected ? " tone-red-cell" : ""}`}>{count(totals.rejected)}</td>
                <td className="muted-cell">{dayTime(totals.last_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Waiting>
  );
}

function WaitingItems({ onTrace }: { onTrace: (text: string) => void }) {
  const pending = useLoad<PendingItem[]>("/v1/mobile-banking/items/pending");
  const rows = pending.data ?? [];
  return (
    <Waiting
      loading={pending.loading && !pending.data}
      error={pending.error}
      reload={pending.reload}
      empty={
        pending.data && rows.length === 0
          ? { title: "Nothing is waiting", text: "Every entry bankers recorded has been approved or rejected." }
          : false
      }
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Entry</th>
              <th>Member</th>
              <th>Amount</th>
              <th>Banker</th>
              <th>Recorded</th>
              <th>Can it be approved?</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, block }) => (
              <tr key={`${item.source}-${item.item_id}`}>
                <td>
                  {item.label}
                  {item.reference && <span className="cell-sub mono-id">{item.reference}</span>}
                </td>
                <td>
                  {item.member_name ?? ""}
                  {item.member_code && <span className="cell-sub">{item.member_code}</span>}
                  {!item.member_found && <span className="cell-sub tone-red-cell">member not found</span>}
                </td>
                <td className="cu-num">{money(item.amount)}</td>
                <td>{item.banker.name}</td>
                <td className="muted-cell">{dayTime(item.created_at)}</td>
                <td className="cu-wrap">
                  {block ? (
                    <span className="tone-red-cell">{block.message}</span>
                  ) : item.possible_repeat ? (
                    <span className="tone-amber-cell">{item.possible_repeat}</span>
                  ) : (
                    <Pill text="Yes" tone="good" />
                  )}
                </td>
                <td className="col-actions">
                  {item.reference && (
                    <button className="button" onClick={() => onTrace(item.reference!)}>
                      <Search size={14} /> Trace
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Waiting>
  );
}

function RecordedItems({ on, onTrace }: { on: string; onTrace: (text: string) => void }) {
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const activity = useLoad<PhoneItem[]>("/v1/mobile-banking/activity", {
    date_from: on,
    date_to: on,
    status,
    search,
    limit: 200,
  });
  const rows = activity.data ?? [];
  return (
    <>
      <div className="filterbar">
        <span className="cu-search">
          <Search size={14} />
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Member, account or reference"
            aria-label="Find an entry"
          />
        </span>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status">
          <option value="">Every status</option>
          <option value="PENDING">Waiting</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "entry" : "entries"}
          {rows.length === 200 ? " shown; narrow the search for the rest" : ""}
        </span>
      </div>
      <Waiting
        loading={activity.loading && !activity.data}
        error={activity.error}
        reload={activity.reload}
        empty={
          activity.data && rows.length === 0
            ? { title: "Nothing recorded", text: `No banker recorded an entry like this on ${day(on)}.` }
            : false
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Recorded</th>
                <th>Entry</th>
                <th>Member</th>
                <th>Account</th>
                <th>Amount</th>
                <th>Banker</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.source}-${row.item_id}`}>
                  <td className="muted-cell">{dayTime(row.captured_at ?? row.transaction_date)}</td>
                  <td>
                    {row.label}
                    {row.reference && <span className="cell-sub mono-id">{row.reference}</span>}
                  </td>
                  <td>
                    {row.member_name ?? ""}
                    {row.member_code && <span className="cell-sub">{row.member_code}</span>}
                  </td>
                  <td className="mono-id">{row.account ?? ""}</td>
                  <td className="cu-num">{money(row.amount)}</td>
                  <td>{row.banker_name ?? ""}</td>
                  <td>
                    <Pill text={row.status} />
                  </td>
                  <td className="col-actions">
                    {row.reference && (
                      <button className="button" onClick={() => onTrace(row.reference!)}>
                        <Search size={14} /> Trace
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Waiting>
    </>
  );
}

export function BankersTab({ onTrace }: { onTrace: (text: string) => void }) {
  const [on, setOn] = useState(dateBox());
  const [view, setView] = useState<BankerView>("day");
  return (
    <>
      <div className="filterbar">
        <span className="cu-range">
          <label>
            Day
            <DateBox value={on} max={dateBox()} label="Day" onChange={setOn} />
          </label>
        </span>
        <div className="chip-buttons cu-chips">
          {(
            [
              ["day", "Each banker's day"],
              ["waiting", "Waiting for approval"],
              ["recorded", "Recorded on the phone"],
            ] as [BankerView, string][]
          ).map(([id, label]) => (
            <button key={id} className={view === id ? "active" : ""} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {view === "day" && <BankerDayTable on={on} />}
      {view === "waiting" && <WaitingItems onTrace={onTrace} />}
      {view === "recorded" && <RecordedItems on={on} onTrace={onTrace} />}
    </>
  );
}

// ── the audit trail ──────────────────────────────────────────────────────

type TrailItem = {
  id: number;
  at: string;
  kind: string;
  action: string | null;
  description: string | null;
  module: string | null;
  member_code: string | null;
  member_name: string | null;
  amount?: string | null;
  reference: string | null;
  branch_name: string | null;
  branch_code: string | null;
  outcome: "failed" | "blocked" | "warning" | "ok";
  is_backdated: boolean;
  who: { name: string; username: string | null };
};

const TRAIL_VIEWS: [string, string][] = [
  ["actions", "What people did"],
  ["money", "Money"],
  ["change", "Changes to records"],
  ["security", "Sign-ins and security"],
  ["all", "Everything"],
];

export function AuditTrailTab({ onTrace }: { onTrace: (text: string) => void }) {
  const [from, setFrom] = useState(dateBox());
  const [to, setTo] = useState(dateBox());
  const [view, setView] = useState("actions");
  const [problems, setProblems] = useState(false);
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const trail = usePaged<TrailItem>("/v1/audit/trail", {
    view,
    from_date: from,
    to_date: to,
    search,
    problems_only: problems ? true : undefined,
    limit: 100,
  });
  const rows = trail.rows;
  return (
    <>
      <div className="filterbar">
        <DateRange
          from={from}
          to={to}
          onChange={(nextFrom, nextTo) => {
            setFrom(nextFrom);
            setTo(nextTo);
          }}
        />
        <Select value={view} onChange={(event) => setView(event.target.value)} aria-label="Which records">
          {TRAIL_VIEWS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
        <span className="cu-search">
          <Search size={14} />
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="User, member, reference or words"
            aria-label="Search the audit trail"
          />
        </span>
        <label className="cu-check">
          <input type="checkbox" checked={problems} onChange={(event) => setProblems(event.target.checked)} />
          Problems only
        </label>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "record" : "records"}
        </span>
      </div>
      <Waiting
        loading={trail.loading}
        error={trail.error}
        reload={trail.reload}
        empty={
          trail.first && rows.length === 0
            ? { title: "Nothing recorded", text: "No record matches in these days. Widen the dates or the kind." }
            : false
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Where</th>
                <th>Member</th>
                <th>Amount</th>
                <th>Branch</th>
                <th>Result</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="muted-cell">{dayTime(row.at)}</td>
                  <td>
                    {row.who.name}
                    {row.who.username && row.who.username !== row.who.name && (
                      <span className="cell-sub mono-id">{row.who.username}</span>
                    )}
                  </td>
                  <td className="cu-wrap">
                    {row.description || words(row.action)}
                    {row.reference && <span className="cell-sub mono-id">{row.reference}</span>}
                    {row.is_backdated && <span className="cell-sub tone-amber-cell">backdated</span>}
                  </td>
                  <td className="muted-cell">{words(row.module)}</td>
                  <td>
                    {row.member_name ?? ""}
                    {row.member_code && <span className="cell-sub">{row.member_code}</span>}
                  </td>
                  <td className="cu-num">{money(row.amount)}</td>
                  <td className="muted-cell">{row.branch_name ?? row.branch_code ?? ""}</td>
                  <td>
                    <Pill text={row.outcome === "ok" ? "Done" : row.outcome} tone={row.outcome === "ok" ? "good" : undefined} />
                  </td>
                  <td className="col-actions">
                    {row.reference && (
                      <button className="button" onClick={() => onTrace(row.reference!)}>
                        <Search size={14} /> Trace
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <More list={trail} label="Show older records" />
      </Waiting>
    </>
  );
}
