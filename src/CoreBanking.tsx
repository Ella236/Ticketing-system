// Core banking: the list of credit unions, and the console that opens on one.
//
// The console reads a credit union's core banking through this workspace's own
// server. Looking needs nothing more than the permission. Changing anything
// needs a session opened with a ticket, a reason and the password again; it
// lasts an hour and every change is written on the ticket.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { MIN_REASON, reasonProblem, type Access } from "../shared/cuAccess";
import { EmptyState, Tabs } from "./App";
import { errorText } from "./backend";
import { FixesTab } from "./CoreBankingFixes";
import { EntriesTab, OverviewTab, TraceTab } from "./CoreBankingDesk";
import { AuditTrailTab, BankersTab, UsageTab } from "./CoreBankingWatch";
import {
  DeskProvider,
  Pill,
  Refused,
  cleanQuery,
  dayTime,
  timeLeft,
  why,
  type ChangeInput,
  type Changing,
  type Desk,
  type Query,
} from "./coreBankingKit";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  CircleAlert,
  Eye,
  Landmark,
  Lock,
  LoaderCircle,
  Pencil,
  Power,
  ScrollText,
  Search,
  Smartphone,
  X,
} from "./icons";
import { Select, toast } from "./ui";

type Listed = {
  code: string;
  name: string;
  active: boolean;
  ready: boolean;
  appReady: boolean;
  lastSeenAt?: number;
  changing: Changing | null;
};

type TicketChoice = { id: string; title: string; status: string };

const OTHER_TICKET = "__other__";

// ── the window that asks for a ticket, a reason and the password ──────────

function ChangeModal({
  name,
  tickets,
  purpose,
  onSubmit,
  onClose,
}: {
  name: string;
  tickets: TicketChoice[];
  // "session": changes from this console. "app": the credit union's own application.
  purpose: "session" | "app";
  onSubmit: (input: { ticket: string; reason: string; password: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(tickets[0]?.id ?? OTHER_TICKET);
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ticket = picked === OTHER_TICKET ? typed.trim() : picked;
  const problem = reason.trim() || ticket ? reasonProblem(ticket, reason) : "";
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || problem || !ticket || !password) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit({ ticket, reason, password });
      onClose();
    } catch (failure) {
      setError(why(failure));
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <form className="invite-modal cu-modal" onSubmit={submit}>
        <header>
          <div>
            <span>CORE BANKING</span>
            <h2>
              {purpose === "app" ? `Open ${name}'s application to make changes` : `Make changes at ${name}`}
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Ticket this work is for
          <Select value={picked} onChange={(event) => setPicked(event.target.value)} aria-label="Ticket">
            {tickets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} · {item.title}
              </option>
            ))}
            <option value={OTHER_TICKET}>Another ticket…</option>
          </Select>
        </label>
        {picked === OTHER_TICKET && (
          <label>
            Ticket number
            <input
              autoFocus
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="The number of an open ticket"
              maxLength={60}
            />
          </label>
        )}
        <label>
          Why the change is needed
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="What is wrong and what you will change"
            maxLength={300}
            rows={3}
          />
          <small>
            {MIN_REASON} characters or more. The credit union reads this, with your name and the
            ticket number, beside everything you change.
          </small>
        </label>
        <label>
          Your password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <p className={`modal-note${problem ? " warn" : ""}`}>
          {problem && <CircleAlert size={13} />}
          {problem ||
            (purpose === "app"
              ? "The application opens signed in as the credit union's support user, as a full administrator, for one hour."
              : "The session works as the credit union's support user, as a full administrator, for one hour. It cannot be made longer: open another when it ends.")}
        </p>
        {error && (
          <p className="auth-error" role="alert">
            <CircleAlert size={13} /> {error}
          </p>
        )}
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary" disabled={busy || !!problem || !ticket || !password}>
            {busy ? "Opening…" : purpose === "app" ? "Get the link" : "Open the session"}
          </button>
        </footer>
      </form>
    </div>
  );
}

// ── open the credit union's own application ───────────────────────────────

const LINK_SECONDS = 90;

function OpenAppTab({
  code,
  name,
  access,
  appReady,
  tickets,
}: {
  code: string;
  name: string;
  access: Access;
  appReady: boolean;
  tickets: TicketChoice[];
}) {
  const openApp = useAction(api.cuAccess.openApp);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ url: string; lookOnly: boolean; until: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!link) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [link]);
  const ask = async (input?: { ticket: string; reason: string; password: string }) => {
    const answer = await openApp({ code, ...(input ?? {}) });
    setLink({ ...answer, until: Date.now() + LINK_SECONDS * 1000 });
    setNow(Date.now());
  };
  const look = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await ask();
    } catch (failure) {
      toast(why(failure), "error");
    }
    setBusy(false);
  };
  const seconds = link ? Math.max(0, Math.ceil((link.until - now) / 1000)) : 0;
  if (!appReady)
    return (
      <div className="cu-note">
        <CircleAlert size={16} />
        <p>
          Set the application address of {name} in Settings › Integrations first. It is the address
          its staff open the core banking application at.
        </p>
      </div>
    );
  return (
    <div className="cu-pad">
      <section className="cu-card">
        <h3>Open {name}'s own application</h3>
        <p>
          For anything this console has no screen for. The application opens in a new tab already
          signed in as the credit union's support user: no password of theirs is needed. Its
          pages look as they do for anyone else, so check the credit union's name before you
          change anything. Sign out there when you finish. The visit is listed in the credit
          union's Settings › Support access.
        </p>
        <div className="cu-actions">
          <button className="button" onClick={() => void look()} disabled={busy}>
            <Eye size={15} /> {busy ? "Getting the link…" : "Open to look"}
          </button>
          {access === "change" && (
            <button className="button button-primary" onClick={() => setAsking(true)}>
              <Pencil size={15} /> Open to make changes
            </button>
          )}
        </div>
        {link &&
          (seconds > 0 ? (
            <div className="cu-link">
              <a
                className="button button-primary"
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setLink(null)}
              >
                <ArrowUpRight size={15} /> Open the application
                {link.lookOnly ? " (looking only)" : " (may change things)"}
              </a>
              <span>This link works once, for {seconds} more seconds.</span>
            </div>
          ) : (
            <p className="cu-hint">That link has run out. Ask for another.</p>
          ))}
      </section>
      {asking && (
        <ChangeModal
          name={name}
          tickets={tickets}
          purpose="app"
          onSubmit={(input) => ask(input)}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}

// ── who worked here, and what they changed ────────────────────────────────

function AccessLogTab({ code }: { code: string }) {
  const log = useQuery(api.cuAccess.log, { code });
  if (!log)
    return (
      <div className="cu-wait" role="status">
        <LoaderCircle size={16} /> Reading the log…
      </div>
    );
  return (
    <div className="cu-pad">
      <h3 className="cu-heading">Changes sent from this workspace</h3>
      <div className="table-wrap cu-framed">
        <table className="data-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>Ticket</th>
              <th>What</th>
              <th>Answer</th>
            </tr>
          </thead>
          <tbody>
            {log.changes.map((row) => (
              <tr key={row.id}>
                <td>{dayTime(row.at)}</td>
                <td>{row.who}</td>
                <td className="mono-id">{row.ticket}</td>
                <td>
                  {row.title ?? `${row.method} ${row.path}`}
                  {row.title && <span className="cell-sub">{`${row.method} ${row.path}`}</span>}
                </td>
                <td>
                  <Pill
                    text={row.status < 300 ? "Done" : `Refused (${row.status})`}
                    tone={row.status < 300 ? "good" : "bad"}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {log.changes.length === 0 && (
          <EmptyState title="No changes yet" text="Nothing has been changed at this credit union from here." />
        )}
      </div>
      <h3 className="cu-heading">Sessions</h3>
      <div className="table-wrap cu-framed">
        <table className="data-table">
          <thead>
            <tr>
              <th>Opened</th>
              <th>Who</th>
              <th>Where</th>
              <th>Kind</th>
              <th>Ticket</th>
              <th>Reason</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {log.sessions.map((row) => (
              <tr key={row.id}>
                <td>{dayTime(row.openedAt)}</td>
                <td>{row.who}</td>
                <td>{row.kind === "APP" ? "Their application" : "This console"}</td>
                <td>{row.lookOnly ? "Looking" : "Changing"}</td>
                <td className="mono-id">{row.ticket ?? ""}</td>
                <td className="cu-wrap">{row.reason ?? ""}</td>
                <td>
                  {row.live ? (
                    <Pill text="Open" tone="warn" />
                  ) : (
                    <span className="muted-cell">
                      {row.endedAt ? `Ended ${dayTime(row.endedAt)}` : `Ran out ${dayTime(row.expiresAt)}`}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {log.sessions.length === 0 && (
          <EmptyState title="No sessions yet" text="Nobody has opened this credit union from here." />
        )}
      </div>
    </div>
  );
}

// ── the console ──────────────────────────────────────────────────────────

type ConsoleTab = "overview" | "entries" | "trace" | "audit" | "usage" | "bankers" | "fixes" | "app" | "log";

function Console({
  code,
  isAdmin,
  onBack,
  onOpenTicket,
}: {
  code: string;
  isAdmin: boolean;
  onBack: () => void;
  onOpenTicket: (id: string) => void;
}) {
  const info = useQuery(api.cuAccess.session, { code });
  const enter = useAction(api.cuAccess.enter);
  const readAction = useAction(api.cuAccess.read);
  const changeAction = useAction(api.cuAccess.change);
  const openChange = useAction(api.cuAccess.openChange);
  const end = useAction(api.cuAccess.end);
  const [tab, setTab] = useState<ConsoleTab>("overview");
  const [entered, setEntered] = useState<"wait" | "ok" | { error: string }>("wait");
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(Date.now());
  // Where the Trace tab starts when another tab asks for the story of an entry.
  const [traced, setTraced] = useState("");
  const ready = info?.ready ?? false;
  const changing = info?.changing && info.changing.expiresAt > now ? info.changing : null;
  const changingRef = useRef<Changing | null>(null);
  changingRef.current = changing;
  const access = info?.access ?? "none";

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 20000);
    return () => window.clearInterval(timer);
  }, []);

  const connect = useCallback(() => {
    setEntered("wait");
    enter({ code }).then(
      () => setEntered("ok"),
      (failure) => setEntered({ error: errorText(failure) }),
    );
  }, [code, enter]);
  useEffect(() => {
    if (ready) connect();
  }, [ready, connect]);

  const read = useCallback(
    async <T,>(path: string, query?: Query, body?: unknown): Promise<T> => {
      const answer = await readAction({
        code,
        path,
        ...(cleanQuery(query) ? { query: cleanQuery(query) } : {}),
        ...(body !== undefined ? { body } : {}),
      });
      if (!answer.ok) throw new Refused(detailOf(answer.body));
      return answer.body as T;
    },
    [code, readAction],
  );
  const isReady = useCallback(() => {
    if (access !== "change") {
      toast("Your workspace permission lets you look, not make changes.", "error");
      return false;
    }
    if (changingRef.current) return true;
    setAsking(true);
    return false;
  }, [access]);
  const change = useCallback(
    async <T,>(input: ChangeInput): Promise<T> => {
      const answer = await changeAction({
        code,
        method: input.method,
        path: input.path,
        title: input.title,
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      });
      if (!answer.ok) throw new Refused(detailOf(answer.body));
      return answer.body as T;
    },
    [code, changeAction],
  );
  const desk = useMemo<Desk | null>(
    () =>
      info
        ? { code, name: info.name, access, changing, workingAs: info.workingAs, read, ready: isReady, change }
        : null,
    // `changing` is a new object on every tick; its end time says whether it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, info?.name, info?.workingAs, access, changing?.expiresAt, changing?.ticket, read, isReady, change],
  );

  const endSession = async () => {
    if (!window.confirm("End the session that may change things? Looking stays open.")) return;
    try {
      await end({ code });
      toast("Session ended");
    } catch (failure) {
      toast(errorText(failure), "error");
    }
  };
  const trace = useCallback((text: string) => {
    setTraced(text);
    setTab("trace");
  }, []);

  if (info === undefined)
    return (
      <div className="page cu-page">
        <div className="cu-wait" role="status">
          <LoaderCircle size={16} /> Opening…
        </div>
      </div>
    );
  if (info === null || !desk)
    return (
      <div className="page cu-page">
        <div className="tabbar">
          <div className="tabbar-lead">
            <button className="button" onClick={onBack}>
              <ArrowLeft size={15} /> All credit unions
            </button>
          </div>
        </div>
        <EmptyState
          title="Credit union unavailable"
          text="It was removed, or your workspace permission does not reach core banking."
          icon={Landmark}
        />
      </div>
    );

  const tabs: { id: ConsoleTab; label: string; icon?: typeof Activity }[] = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "entries", label: "Entries" },
    { id: "trace", label: "Trace", icon: Search },
    { id: "audit", label: "Audit trail", icon: ScrollText },
    { id: "usage", label: "Usage & errors" },
    { id: "bankers", label: "Mobile bankers", icon: Smartphone },
    { id: "fixes", label: "Fixes", icon: Pencil },
    { id: "app", label: "Open the app", icon: ArrowUpRight },
    ...(isAdmin ? [{ id: "log" as const, label: "Access log" }] : []),
  ];

  let body;
  if (!info.active)
    body = (
      <div className="cu-note">
        <Power size={16} />
        <p>{info.name} is switched off in Settings › Integrations. Switch it on to work here.</p>
      </div>
    );
  else if (!ready)
    body = (
      <div className="cu-note">
        <CircleAlert size={16} />
        <p>
          Set the API address and the tenant name of {info.name} in Settings › Integrations first.
          Without them there is nowhere to send a request.
        </p>
      </div>
    );
  else if (tab === "log") body = <AccessLogTab code={code} />;
  else if (tab === "app")
    body = (
      <OpenAppTab code={code} name={info.name} access={access} appReady={info.appReady} tickets={info.tickets} />
    );
  else if (entered === "wait")
    body = (
      <div className="cu-wait" role="status">
        <LoaderCircle size={16} /> Connecting to {info.name}…
      </div>
    );
  else if (entered !== "ok")
    body = (
      <div className="cu-note bad" role="alert">
        <CircleAlert size={16} />
        <p>{entered.error}</p>
        <button className="button" onClick={connect}>
          Try again
        </button>
      </div>
    );
  else if (tab === "overview") body = <OverviewTab />;
  else if (tab === "entries") body = <EntriesTab onTrace={trace} />;
  else if (tab === "trace") body = <TraceTab start={traced} onTrace={trace} />;
  else if (tab === "audit") body = <AuditTrailTab onTrace={trace} />;
  else if (tab === "usage") body = <UsageTab />;
  else if (tab === "bankers") body = <BankersTab onTrace={trace} />;
  else body = <FixesTab />;

  return (
    <DeskProvider value={desk}>
      <div className="page cu-page">
        <div className="tabbar">
          <div className="tabbar-lead">
            <button className="button" onClick={onBack}>
              <ArrowLeft size={15} /> All credit unions
            </button>
            <strong className="server-name">{info.name}</strong>
            <span className="mono-id">{code}</span>
          </div>
          <div className="tabbar-actions">
            {changing ? (
              <>
                <span className="cu-session changing" title={changing.reason}>
                  <Pencil size={13} /> Changing · ticket{" "}
                  <button className="cu-ticket" onClick={() => changing.ticket && onOpenTicket(changing.ticket)}>
                    {changing.ticket}
                  </button>{" "}
                  · {timeLeft(changing.expiresAt, now)}
                </span>
                <button className="button" onClick={() => void endSession()}>
                  <Lock size={15} /> End session
                </button>
              </>
            ) : (
              <>
                <span className="cu-session">
                  <Eye size={13} /> Looking only
                </span>
                {access === "change" && ready && info.active && (
                  <button className="button button-primary" onClick={() => setAsking(true)}>
                    <Pencil size={15} /> Make a change
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        <div className="tabbar cu-tabs">
          <Tabs value={tab} onChange={setTab} items={tabs} />
        </div>
        <div className="cu-body">{body}</div>
        {asking && (
          <ChangeModal
            name={info.name}
            tickets={info.tickets}
            purpose="session"
            onSubmit={async (input) => {
              await openChange({ code, ...input });
              toast("Session open for one hour");
            }}
            onClose={() => setAsking(false)}
          />
        )}
      </div>
    </DeskProvider>
  );
}

const detailOf = (body: unknown) => {
  const detail = (body as { detail?: unknown } | null)?.detail;
  return typeof detail === "string" && detail ? detail : "The credit union refused that.";
};

// ── the list ─────────────────────────────────────────────────────────────

const heard = (at?: number) => (at ? dayTime(at) : "Never");

export function CoreBankingPage({
  isAdmin,
  query,
  onOpenTicket,
}: {
  isAdmin: boolean;
  query: string;
  onOpenTicket: (id: string) => void;
}) {
  const data = useQuery(api.cuAccess.overview, {});
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  if (openCode)
    return (
      <Console
        key={openCode}
        code={openCode}
        isAdmin={isAdmin}
        onBack={() => setOpenCode(null)}
        onOpenTicket={onOpenTicket}
      />
    );
  if (data && data.access === "none")
    return (
      <div className="page cu-page">
        <EmptyState
          title="Core banking is not open to your role"
          text="An administrator can change this in Settings › Permissions, under Core Banking."
          icon={Lock}
        />
      </div>
    );
  const rows: Listed[] = (data?.creditUnions ?? []).filter((row) =>
    `${row.code} ${row.name}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="page cu-page">
      <div className="filterbar">
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "credit union" : "credit unions"}
        </span>
        <span className="cu-hint">
          {data?.access === "change"
            ? "Open one to look. Changing anything asks for a ticket, a reason and your password."
            : "Your permission lets you look. It does not let you change anything."}
        </span>
      </div>
      {data && !data.configured && (
        <div className="cu-note">
          <CircleAlert size={16} />
          <p>
            The server is not set up to reach core banking. Set <code>CORE_BANKING_MASTER_SECRET</code>{" "}
            on the Convex deployment. Until then no credit union can be opened.
          </p>
        </div>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>CU code</th>
              <th>Name</th>
              <th>Connection</th>
              <th>Last heard from</th>
              <th>Your session</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const live = row.changing && row.changing.expiresAt > now ? row.changing : null;
              return (
                <tr
                  key={row.code}
                  className={`cu-row${row.active ? "" : " member-deactivated-row"}`}
                  onClick={() => setOpenCode(row.code)}
                >
                  <td className="col-num">{index + 1}</td>
                  <td className="mono-id">{row.code}</td>
                  <td>{row.name}</td>
                  <td>
                    {!row.active ? (
                      <Pill text="Switched off" tone="plain" />
                    ) : row.ready ? (
                      <Pill text="Ready" tone="good" />
                    ) : (
                      <Pill text="Needs its API address" tone="warn" />
                    )}
                  </td>
                  <td className="muted-cell">{heard(row.lastSeenAt)}</td>
                  <td>
                    {live ? (
                      <span className="cu-session changing">
                        <Pencil size={13} /> Changing · {live.ticket} · {timeLeft(live.expiresAt, now)}
                      </span>
                    ) : (
                      <span className="muted-cell">None</span>
                    )}
                  </td>
                  <td className="col-actions">
                    <button
                      className="button"
                      aria-label={`Open ${row.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenCode(row.code);
                      }}
                    >
                      Open <ArrowUpRight size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data && rows.length === 0 && (
          <EmptyState
            title={query.trim() ? "No credit union matches" : "No credit unions yet"}
            text={
              query.trim()
                ? "Try the CU code or part of the name."
                : "Add each credit union in Settings › Integrations, with its API address and tenant name."
            }
            icon={Landmark}
          />
        )}
      </div>
    </div>
  );
}
