// The three reads the core banking server keeps for support: one credit union
// at a glance, every money entry from every channel in one list, and one entry
// followed from where it was entered to the ledger.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { EmptyState, StatStrip } from "./App";
import {
  DateRange,
  Missing,
  More,
  Pill,
  Waiting,
  count,
  dateBox,
  day,
  dayTime,
  money,
  useLoad,
  usePaged,
  words,
  type Paged,
  type Tone,
} from "./coreBankingKit";
import { Check, CircleAlert, Info, RotateCcw, Search, TriangleAlert } from "./icons";
import { Select } from "./ui";

// ── one credit union at a glance ─────────────────────────────────────────

type Counter = {
  transactions: number;
  deposits: number;
  deposit_amount: string;
  withdrawals: number;
  withdrawal_amount: string;
  loan_repayments: number;
  loan_repayment_amount: string;
};

type DeskDay = {
  date: string;
  counter: Counter | null;
  mobile_banker: { entries: number; amount: string; waiting_approval: number } | null;
  journals_posted: number | null;
  journals_posted_amount: string | null;
  members_opened: number | null;
  users_signed_in: number | null;
  users_active: number | null;
};

type EndOfDay = {
  state: "UP_TO_DATE" | "BEHIND" | "LOCKED" | "NEVER_RUN";
  last_closed: string | null;
  days_behind: number | null;
  automatic: boolean;
  eod_locks: number;
  other_locks: number;
  last_check_date: string | null;
  last_check_balanced: boolean | null;
  last_check_status: string | null;
  last_check_at: string | null;
};

type Attention = { severity: "info" | "warning" | "critical"; code: string; title: string; detail: string };

type Overview = {
  business_date: string;
  identity: {
    organisation_name: string | null;
    credit_union_code: string | null;
    branches: number | null;
    api_version: string;
    schema_level: string | null;
  };
  today: DeskDay;
  yesterday: DeskDay;
  waiting: {
    approvals: { count: number; oldest_minutes: number | null } | null;
    mobile_banker_entries: { count: number; amount: string; oldest_minutes: number | null } | null;
  };
  health: {
    open_errors: number | null;
    outbox_waiting: number | null;
    outbox_oldest_seconds: number | null;
    end_of_day: EndOfDay | null;
    sms_failed_today: number | null;
    failed_jobs_24h: number | null;
  };
  attention: Attention[];
  missing: string[];
};

const UNREAD = "Not readable";

const figure = (value: number | null | undefined) =>
  value === null || value === undefined ? UNREAD : count(value);

const waited = (minutes: number | null | undefined) => {
  if (minutes === null || minutes === undefined) return "";
  if (minutes < 60) return `oldest ${minutes} min`;
  if (minutes < 2880) return `oldest ${Math.round(minutes / 60)} h`;
  return `oldest ${Math.round(minutes / 1440)} days`;
};

const yesterdayHint = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : `${count(value)} yesterday`;

const EOD: Record<EndOfDay["state"], [string, Tone]> = {
  UP_TO_DATE: ["Up to date", "good"],
  BEHIND: ["Behind", "warn"],
  LOCKED: ["Posting is locked", "bad"],
  NEVER_RUN: ["Never run", "warn"],
};

const SEVERITY = {
  critical: { tone: "bad", icon: CircleAlert },
  warning: { tone: "", icon: TriangleAlert },
  info: { tone: "plain", icon: Info },
} as const;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function OverviewTab() {
  const overview = useLoad<Overview>("/v1/support/overview");
  const data = overview.data;
  const closing = data?.health.end_of_day ?? null;
  return (
    <Waiting loading={overview.loading && !data} error={overview.error} reload={overview.reload}>
      {data && (
        <>
          <div className="filterbar">
            <span className="cu-identity">
              <strong>{data.identity.organisation_name ?? "Name not set"}</strong>
              {data.identity.credit_union_code && <span className="mono-id">{data.identity.credit_union_code}</span>}
              {data.identity.branches !== null && (
                <span>
                  {count(data.identity.branches)} {data.identity.branches === 1 ? "branch" : "branches"}
                </span>
              )}
              <span>Posting on {day(data.business_date)}</span>
              <span>Server {data.identity.api_version}</span>
              {data.identity.schema_level && <span>Database update {data.identity.schema_level}</span>}
            </span>
            <button className="button" onClick={overview.reload} disabled={overview.loading}>
              <RotateCcw size={14} /> {overview.loading ? "Reading…" : "Read again"}
            </button>
          </div>
          <Missing parts={data.missing} />
          <StatStrip
            items={[
              {
                label: "Counter receipts today",
                value: figure(data.today.counter?.transactions),
                hint: yesterdayHint(data.yesterday.counter?.transactions),
              },
              {
                label: "Deposits",
                value: data.today.counter ? `GHS ${money(data.today.counter.deposit_amount)}` : UNREAD,
                hint: data.today.counter ? `${count(data.today.counter.deposits)} receipts` : "",
              },
              {
                label: "Withdrawals",
                value: data.today.counter ? `GHS ${money(data.today.counter.withdrawal_amount)}` : UNREAD,
                hint: data.today.counter ? `${count(data.today.counter.withdrawals)} receipts` : "",
              },
              {
                label: "Loan repayments",
                value: data.today.counter ? `GHS ${money(data.today.counter.loan_repayment_amount)}` : UNREAD,
                hint: data.today.counter ? `${count(data.today.counter.loan_repayments)} receipts` : "",
              },
              {
                label: "Mobile banker entries",
                value: figure(data.today.mobile_banker?.entries),
                hint: data.today.mobile_banker ? `GHS ${money(data.today.mobile_banker.amount)}` : "",
                tone: data.today.mobile_banker?.waiting_approval ? "tone-amber" : "",
              },
              {
                label: "Journals posted",
                value: figure(data.today.journals_posted),
                hint: data.today.journals_posted_amount ? `GHS ${money(data.today.journals_posted_amount)}` : "",
              },
              {
                label: "People working",
                value: figure(data.today.users_active),
                hint: yesterdayHint(data.yesterday.users_active),
              },
            ]}
          />
          <div className="cu-pad">
            <section className="cu-card">
              <h3>Look at first</h3>
              {data.attention.length === 0 ? (
                <p className="cu-clear">
                  <Check size={15} /> Nothing needs attention right now.
                </p>
              ) : (
                <ul className="cu-attention">
                  {data.attention.map((item) => {
                    const look = SEVERITY[item.severity] ?? SEVERITY.info;
                    return (
                      <li key={item.code} className={`cu-note ${look.tone}`}>
                        <look.icon size={16} />
                        <p>
                          <strong>{item.title}</strong>
                          {item.detail}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <div className="cu-two">
              <section className="cu-card">
                <h3>Waiting on a person</h3>
                <dl className="cu-facts two">
                  <Fact label="Approvals">
                    {data.waiting.approvals ? (
                      <>
                        {count(data.waiting.approvals.count)}
                        <small>{waited(data.waiting.approvals.oldest_minutes)}</small>
                      </>
                    ) : (
                      UNREAD
                    )}
                  </Fact>
                  <Fact label="Mobile banker entries">
                    {data.waiting.mobile_banker_entries ? (
                      <>
                        {count(data.waiting.mobile_banker_entries.count)}
                        <small>
                          {[
                            `GHS ${money(data.waiting.mobile_banker_entries.amount)}`,
                            waited(data.waiting.mobile_banker_entries.oldest_minutes),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </>
                    ) : (
                      UNREAD
                    )}
                  </Fact>
                  <Fact label="Members opened today">{figure(data.today.members_opened)}</Fact>
                  <Fact label="Signed in to the server today">{figure(data.today.users_signed_in)}</Fact>
                </dl>
              </section>
              <section className="cu-card">
                <h3>Health</h3>
                <dl className="cu-facts two">
                  <Fact label="End of day">
                    {closing ? (
                      <>
                        <Pill text={EOD[closing.state][0]} tone={EOD[closing.state][1]} />
                        <small>
                          {[
                            closing.last_closed ? `last closed ${day(closing.last_closed)}` : "no day closed yet",
                            closing.days_behind ? `${count(closing.days_behind)} days behind` : "",
                            closing.automatic ? "closes automatically" : "closed by hand",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </>
                    ) : (
                      UNREAD
                    )}
                  </Fact>
                  <Fact label="Locks on posting">
                    {closing ? (
                      <>
                        {count(closing.eod_locks + closing.other_locks)}
                        <small>
                          {closing.last_check_date
                            ? `last check ${day(closing.last_check_date)}: ${
                                closing.last_check_balanced === null
                                  ? words(closing.last_check_status).toLowerCase() || "no result"
                                  : closing.last_check_balanced
                                    ? "balanced"
                                    : "not balanced"
                              }`
                            : "no check recorded"}
                        </small>
                      </>
                    ) : (
                      UNREAD
                    )}
                  </Fact>
                  <Fact label="Open application errors">{figure(data.health.open_errors)}</Fact>
                  <Fact label="Text messages failed today">{figure(data.health.sms_failed_today)}</Fact>
                  <Fact label="Messages waiting to go out">
                    {figure(data.health.outbox_waiting)}
                    {!!data.health.outbox_oldest_seconds && (
                      <small>oldest {Math.max(1, Math.round(data.health.outbox_oldest_seconds / 60))} min</small>
                    )}
                  </Fact>
                  <Fact label="Scheduled jobs failed, last 24 hours">{figure(data.health.failed_jobs_24h)}</Fact>
                </dl>
              </section>
            </div>
          </div>
        </>
      )}
    </Waiting>
  );
}

// ── every money entry, from every channel ────────────────────────────────

type Entry = {
  kind: string;
  id: string;
  reference: string | null;
  channel: "COUNTER" | "MOBILE_BANKER" | "BACK_OFFICE" | null;
  dated: string | null;
  value_date: string | null;
  branch_code: string | null;
  member_code: string | null;
  member_name: string | null;
  description: string | null;
  amount: string;
  direction: "IN" | "OUT" | "NONE";
  status: string;
  recorded_status: string | null;
  entry_type: string;
  entered_by: string | null;
};

type EntriesPage = Paged<Entry> & { date_from: string; date_to: string; missing: string[] };

const CHANNEL: Record<string, string> = {
  COUNTER: "Counter",
  MOBILE_BANKER: "Mobile banker",
  BACK_OFFICE: "Back office",
};

const STATUS_TONE: Record<string, Tone> = {
  DRAFT: "plain",
  WAITING_APPROVAL: "warn",
  APPROVED: "good",
  POSTED: "good",
  REJECTED: "bad",
  REVERSAL_REQUESTED: "warn",
  REVERSED: "bad",
  CANCELLED: "plain",
  OTHER: "plain",
};

const entryStatus = (entry: { status: string; recorded_status: string | null }) =>
  entry.status === "OTHER" ? entry.recorded_status || "Other" : entry.status;

// The text the trace knows an entry by.
const traceKey = (entry: { reference: string | null; id: string }) => entry.reference || entry.id;

export function EntriesTab({ onTrace }: { onTrace: (text: string) => void }) {
  const [from, setFrom] = useState(dateBox());
  const [to, setTo] = useState(dateBox());
  const [channel, setChannel] = useState("");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const entries = usePaged<Entry, EntriesPage>("/v1/support/entries", {
    date_from: from,
    date_to: to,
    channel,
    q: search,
    limit: 100,
  });
  const rows = entries.rows;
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
        <Select value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="Channel">
          <option value="">Every channel</option>
          <option value="COUNTER">Counter</option>
          <option value="MOBILE_BANKER">Mobile bankers</option>
          <option value="BACK_OFFICE">Back office</option>
        </Select>
        <span className="cu-search">
          <Search size={14} />
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Reference, account, member number or name"
            aria-label="Find an entry"
          />
        </span>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "entry" : "entries"}
          {entries.hasMore ? " shown, older ones below" : ""}
        </span>
      </div>
      <Missing parts={entries.first?.missing} />
      <Waiting
        loading={entries.loading}
        error={entries.error}
        reload={entries.reload}
        empty={
          entries.first && rows.length === 0
            ? { title: "No entries", text: "Nothing was entered on these days that matches." }
            : false
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Entered</th>
                <th>Reference</th>
                <th>Channel</th>
                <th>Kind</th>
                <th>Member</th>
                <th>Money in</th>
                <th>Money out</th>
                <th>Status</th>
                <th>Entered by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td className="muted-cell">
                    {dayTime(row.dated) || day(row.value_date)}
                    {row.value_date && row.dated && day(row.value_date) !== day(row.dated) && (
                      <span className="cell-sub">for {day(row.value_date)}</span>
                    )}
                  </td>
                  <td className="mono-id">{row.reference ?? row.id}</td>
                  <td>{CHANNEL[row.channel ?? ""] ?? ""}</td>
                  <td className="cu-wrap">
                    {words(row.entry_type)}
                    {row.description && <span className="cell-sub">{row.description}</span>}
                  </td>
                  <td>
                    {row.member_name ?? ""}
                    {row.member_code && <span className="cell-sub">{row.member_code}</span>}
                  </td>
                  <td className="cu-num">{row.direction === "IN" ? money(row.amount) : ""}</td>
                  <td className="cu-num">
                    {row.direction === "OUT" ? money(row.amount) : ""}
                    {row.direction === "NONE" && <span className="muted-cell">{money(row.amount)}</span>}
                  </td>
                  <td>
                    <Pill text={entryStatus(row)} tone={STATUS_TONE[row.status]} />
                  </td>
                  <td>{row.entered_by ?? ""}</td>
                  <td className="col-actions">
                    <button className="button" onClick={() => onTrace(traceKey(row))}>
                      <Search size={14} /> Trace
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <More list={entries} label="Show older entries" />
      </Waiting>
    </>
  );
}

// ── one entry, end to end ────────────────────────────────────────────────

type Step = {
  at: string | null;
  stage: string;
  title: string;
  by: string | null;
  detail: string | null;
  reference: string | null;
};

type LedgerLine = {
  gl_code: string;
  account_name: string | null;
  debit: string;
  credit: string;
  reference: string;
  posted_at: string | null;
  branch_code: string | null;
  source_module: string | null;
  status: string | null;
};

type Match = Entry & {
  matched_on: string;
  related: { kind: string; id: string; reference: string | null }[];
  steps: Step[];
  ledger: LedgerLine[];
};

type Trace = { query: string; matches: Match[]; truncated: boolean; missing: string[] };

const STAGE_TONE: Record<string, Tone> = {
  ENTERED: "plain",
  APPROVAL_REQUESTED: "warn",
  APPROVED: "good",
  REJECTED: "bad",
  POSTED: "good",
  LEDGER: "good",
  MESSAGE: "plain",
  REVERSED: "bad",
  AUDIT: "plain",
};

const KIND: Record<string, string> = {
  RECEIPT: "Receipt",
  PAYMENT_VOUCHER: "Payment voucher",
  MOBILE_SAVINGS: "Mobile banker savings entry",
  MOBILE_SHARES: "Mobile banker shares entry",
  MOBILE_LOAN: "Mobile banker loan entry",
  JOURNAL: "Journal",
  APPROVAL_REQUEST: "Approval request",
  GL_POSTING: "Ledger posting",
};

// In pesewas, so that a long list of lines adds up exactly.
const sum = (lines: LedgerLine[], side: "debit" | "credit") =>
  lines.reduce((total, line) => total + Math.round(Number(line[side] || 0) * 100), 0);

function MatchCard({ match, onTrace }: { match: Match; onTrace: (text: string) => void }) {
  const debit = sum(match.ledger, "debit");
  const credit = sum(match.ledger, "credit");
  return (
    <section className="cu-card cu-match">
      <header>
        <div>
          <h3>
            {KIND[match.kind] ?? words(match.kind)} <span className="mono-id">{match.reference ?? match.id}</span>
          </h3>
          <p>
            Found as {words(match.matched_on).toLowerCase()}
            {match.channel ? ` · ${CHANNEL[match.channel]}` : ""}
          </p>
        </div>
        <Pill text={entryStatus(match)} tone={STATUS_TONE[match.status]} />
      </header>
      <dl className="cu-facts">
        <Fact label={match.direction === "OUT" ? "Paid out" : match.direction === "IN" ? "Received" : "Amount"}>
          GHS {money(match.amount)}
        </Fact>
        <Fact label="Kind">{words(match.entry_type)}</Fact>
        <Fact label="Member">
          {match.member_name ?? "None"}
          {match.member_code && <small>{match.member_code}</small>}
        </Fact>
        <Fact label="Entered">
          {dayTime(match.dated) || "No time recorded"}
          {match.entered_by && <small>by {match.entered_by}</small>}
        </Fact>
        <Fact label="Counts for">{day(match.value_date) || "Not recorded"}</Fact>
        <Fact label="Branch">{match.branch_code ?? "Not recorded"}</Fact>
        {match.description && (
          <div className="wide">
            <dt>Description</dt>
            <dd>{match.description}</dd>
          </div>
        )}
      </dl>
      {match.related.length > 0 && (
        <div className="cu-actions">
          <span className="cu-hint">Written for the same entry:</span>
          {match.related.map((item) => (
            <button key={`${item.kind}-${item.id}`} className="button" onClick={() => onTrace(item.reference ?? item.id)}>
              {KIND[item.kind] ?? words(item.kind)} {item.reference ?? item.id}
            </button>
          ))}
        </div>
      )}
      <h4 className="cu-heading">What happened, in order</h4>
      {match.steps.length === 0 ? (
        <p className="cu-hint">The records hold no step for this entry.</p>
      ) : (
        <ol className="cu-steps">
          {match.steps.map((step, index) => (
            <li key={index}>
              <span className="cu-step-when">{dayTime(step.at) || "No time"}</span>
              <Pill text={step.stage} tone={STAGE_TONE[step.stage]} />
              <div>
                <strong>{step.title}</strong>
                {step.by && <span> · {step.by}</span>}
                {step.reference && <span className="mono-id"> · {step.reference}</span>}
                {step.detail && <p>{step.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      <h4 className="cu-heading">Ledger lines</h4>
      {match.ledger.length === 0 ? (
        <p className="cu-hint">
          {match.status === "POSTED" || match.status === "APPROVED"
            ? "No ledger line carries this entry's reference. If it should have posted, that is the fault to look into."
            : "Nothing is in the ledger for this entry, as expected for its status."}
        </p>
      ) : (
        <div className="table-wrap cu-framed">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ledger</th>
                <th>Account</th>
                <th>Debit</th>
                <th>Credit</th>
                <th>Reference</th>
                <th>Posted</th>
                <th>By module</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {match.ledger.map((line, index) => (
                <tr key={index}>
                  <td className="mono-id">{line.gl_code}</td>
                  <td>{line.account_name ?? ""}</td>
                  <td className="cu-num">{Number(line.debit) ? money(line.debit) : ""}</td>
                  <td className="cu-num">{Number(line.credit) ? money(line.credit) : ""}</td>
                  <td className="mono-id">{line.reference}</td>
                  <td className="muted-cell">{dayTime(line.posted_at)}</td>
                  <td className="muted-cell">{words(line.source_module)}</td>
                  <td>
                    <Pill text={line.status} />
                  </td>
                </tr>
              ))}
              <tr className="cu-total">
                <td colSpan={2}>{debit === credit ? "Debits equal credits" : "Debits and credits differ"}</td>
                <td className="cu-num">{money(debit / 100)}</td>
                <td className="cu-num">{money(credit / 100)}</td>
                <td colSpan={4}>
                  {debit !== credit && (
                    <span className="tone-red-cell">out by {money(Math.abs(debit - credit) / 100)}</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function TraceTab({ start, onTrace }: { start: string; onTrace: (text: string) => void }) {
  const [typed, setTyped] = useState(start);
  const [asked, setAsked] = useState(start.trim().length >= 3 ? start.trim() : "");
  useEffect(() => {
    setTyped(start);
    if (start.trim().length >= 3) setAsked(start.trim());
  }, [start]);
  const trace = useLoad<Trace>(asked ? "/v1/support/trace" : null, { q: asked });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (text.length < 3) return;
    if (text === asked) trace.reload();
    else setAsked(text);
  };
  return (
    <>
      <form className="filterbar" onSubmit={submit}>
        <span className="cu-search wide">
          <Search size={14} />
          <input
            autoFocus
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Receipt, voucher or journal number, a mobile banker's reference, an approval or ledger reference"
            aria-label="What to trace"
            maxLength={100}
          />
        </span>
        <button className="button button-primary" disabled={typed.trim().length < 3}>
          Trace
        </button>
      </form>
      {!asked ? (
        <EmptyState
          title="Follow one entry from start to finish"
          text="Type the number on the receipt or voucher, or press Trace on any row of Entries, Mobile bankers or the Audit trail."
          icon={Search}
        />
      ) : (
        <Waiting loading={trace.loading} error={trace.error} reload={trace.reload}>
          {trace.data && (
            <div className="cu-pad">
              <Missing parts={trace.data.missing} />
              {trace.data.truncated && (
                <div className="cu-note">
                  <CircleAlert size={16} />
                  <p>More records match than are shown. Type the whole number to narrow it.</p>
                </div>
              )}
              {trace.data.matches.length === 0 ? (
                <EmptyState
                  title={`Nothing is recorded as ${trace.data.query}`}
                  text="Check the number. A member's number or name is not traced here: find the entry in Entries first."
                  icon={Search}
                />
              ) : (
                trace.data.matches.map((match) => (
                  <MatchCard key={`${match.kind}-${match.id}`} match={match} onTrace={onTrace} />
                ))
              )}
            </div>
          )}
        </Waiting>
      )}
    </>
  );
}
