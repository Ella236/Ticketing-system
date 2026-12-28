// The Fixes tab of the core banking console: the things support is asked for
// most, done from here through the session that may change things. Each one
// reads what the credit union holds first, and sends only what its API takes.
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { FIX_FORMS, type FixField, type FixForm } from "../shared/cuForms";
import {
  draftOf,
  fieldKey,
  fixPath,
  fixTitle,
  requestKey,
  requestOf,
  unavailableOf,
  type Draft,
} from "../shared/cuFixes";
import { EmptyState, Tabs } from "./App";
import { Pill, Waiting, count, day, dayTime, money, useDesk, useLoad, why, words } from "./coreBankingKit";
import { Check, CircleAlert, Lock, LogOut, Power, RotateCcw, Search, Undo2, X } from "./icons";
import { Select, toast } from "./ui";

type Page<T> = { items: T[]; next_cursor?: string | null };

// ── users ────────────────────────────────────────────────────────────────

type UserRow = {
  id: number;
  username: string;
  first_name?: string | null;
  last_name?: string | null;
  role_name?: string | null;
  branch_code: string;
  branch_name?: string | null;
  status: "active" | "locked" | "deactivated";
  failed_login_attempts: number;
  lockout_end?: string | null;
  last_login_at?: string | null;
  has_active_session: boolean;
  active_session_device?: string | null;
  must_change_password: boolean;
};

const PASSWORD_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

// One nobody has used: long, with no letters that read alike.
function suggestPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  const text = Array.from(bytes, (byte) => PASSWORD_LETTERS[byte % PASSWORD_LETTERS.length]).join("");
  return `${text.slice(0, 5)}-${text.slice(5, 10)}-${text.slice(10)}`;
}

function PasswordModal({
  user,
  onSubmit,
  onClose,
}: {
  user: UserRow;
  onSubmit: (password: string) => Promise<void>;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || password.length < 8) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(password);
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
            <span>USERS</span>
            <h2>New password for {user.username}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          New password
          <span className="secret-field">
            <input
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-label="New password"
            />
            <button type="button" className="button" onClick={() => setPassword(suggestPassword())}>
              Suggest one
            </button>
          </span>
        </label>
        <p className="modal-note">
          They must choose their own at the next sign-in. Give this one by phone or in person. It
          is not written on the ticket or in any log, so note it before you close this window.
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
          <button className="button button-primary" disabled={busy || password.length < 8}>
            {busy ? "Saving…" : "Set the password"}
          </button>
        </footer>
      </form>
    </div>
  );
}

function UsersFix() {
  const desk = useDesk();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const users = useLoad<Page<UserRow>>("/v1/users", { search, status, limit: 100 });
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const rows = users.data?.items ?? [];
  const supportUser = desk.workingAs?.toLowerCase();
  const send = async (user: UserRow, title: string, path: string, done: string) => {
    if (!desk.ready() || !window.confirm(`${title}?`)) return;
    setBusy(user.id);
    try {
      await desk.change({ method: "POST", path: `/v1/users/${user.id}/${path}`, title });
      toast(done);
      users.reload();
    } catch (failure) {
      toast(why(failure), "error");
    }
    setBusy(null);
  };
  return (
    <>
      <div className="filterbar">
        <span className="cu-search">
          <Search size={14} />
          <input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Username, name or email"
            aria-label="Find a user"
          />
        </span>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status">
          <option value="">Every status</option>
          <option value="active">Active</option>
          <option value="locked">Locked</option>
          <option value="deactivated">Deactivated</option>
        </Select>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "user" : "users"}
          {users.data?.next_cursor ? " shown; type to narrow" : ""}
        </span>
      </div>
      <Waiting
        loading={users.loading && !users.data}
        error={users.error}
        reload={users.reload}
        empty={users.data && rows.length === 0 ? { title: "No user matches", text: "Try part of the username." } : false}
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Name</th>
                <th>Role</th>
                <th>Branch</th>
                <th>Status</th>
                <th>Last signed in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => {
                const self = !!supportUser && user.username.toLowerCase() === supportUser;
                const idle = busy !== null;
                return (
                  <tr key={user.id} className={user.status === "deactivated" ? "member-deactivated-row" : ""}>
                    <td className="mono-id">
                      {user.username}
                      {self && <span className="cell-sub">you work as this user</span>}
                    </td>
                    <td>{[user.first_name, user.last_name].filter(Boolean).join(" ")}</td>
                    <td>{user.role_name ?? ""}</td>
                    <td>{user.branch_name ?? user.branch_code}</td>
                    <td>
                      <Pill text={user.status} />
                      {user.failed_login_attempts > 0 && (
                        <span className="cell-sub tone-red-cell">
                          {user.failed_login_attempts} wrong {user.failed_login_attempts === 1 ? "password" : "passwords"}
                        </span>
                      )}
                      {user.must_change_password && <span className="cell-sub">must change password</span>}
                    </td>
                    <td className="muted-cell">
                      {dayTime(user.last_login_at) || "Never"}
                      {user.has_active_session && (
                        <span className="cell-sub online-text">
                          signed in now{user.active_session_device ? ` · ${user.active_session_device}` : ""}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="cu-row-actions">
                      {(user.status === "locked" || user.failed_login_attempts > 0) && (
                        <button
                          className="button"
                          disabled={idle}
                          onClick={() =>
                            void send(user, `Unlock user ${user.username}`, "unlock", `${user.username} unlocked`)
                          }
                        >
                          <Lock size={14} /> Unlock
                        </button>
                      )}
                      {!self && user.status !== "deactivated" && (
                        <button
                          className="icon-button bordered"
                          title="Reset password"
                          aria-label={`Reset the password of ${user.username}`}
                          disabled={idle}
                          onClick={() => desk.ready() && setResetting(user)}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                      {!self && user.has_active_session && (
                        <button
                          className="icon-button bordered"
                          title="Sign out"
                          aria-label={`Sign out ${user.username}`}
                          disabled={idle}
                          onClick={() =>
                            void send(
                              user,
                              `Sign out user ${user.username}`,
                              "sessions/end",
                              `${user.username} signed out`,
                            )
                          }
                        >
                          <LogOut size={15} />
                        </button>
                      )}
                      {!self &&
                        (user.status === "deactivated" ? (
                          <button
                            className="button"
                            disabled={idle}
                            onClick={() =>
                              void send(
                                user,
                                `Activate user ${user.username}`,
                                "activate",
                                `${user.username} activated`,
                              )
                            }
                          >
                            <Power size={14} /> Activate
                          </button>
                        ) : (
                          <button
                            className="icon-button bordered"
                            title="Deactivate"
                            aria-label={`Deactivate ${user.username}`}
                            disabled={idle}
                            onClick={() =>
                              void send(
                                user,
                                `Deactivate user ${user.username}`,
                                "deactivate",
                                `${user.username} deactivated`,
                              )
                            }
                          >
                            <Power size={15} />
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Waiting>
      {resetting && (
        <PasswordModal
          user={resetting}
          onClose={() => setResetting(null)}
          onSubmit={async (password) => {
            await desk.change({
              method: "POST",
              path: `/v1/users/${resetting.id}/password/reset`,
              body: { new_password: password },
              title: `Reset the password of user ${resetting.username}`,
            });
            toast(`Password of ${resetting.username} reset`);
            users.reload();
          }}
        />
      )}
    </>
  );
}

// ── products and settings: forms written from the API's own description ───

// Codes the core banking keeps short, in full.
const CHOICE_WORDS: Record<string, string> = {
  MIN: "Minimum balance",
  AVE: "Average balance",
  BAL: "End-of-day balance",
};

function FieldInput({
  field,
  value,
  disabled,
  changed,
  onChange,
}: {
  field: FixField;
  value: string | boolean;
  disabled: boolean;
  changed: boolean;
  onChange: (value: string | boolean) => void;
}) {
  const hint = disabled ? "This credit union's database has no column for this." : field.help;
  if (field.kind === "flag")
    return (
      <label className={`cu-field flag${changed ? " changed" : ""}`}>
        <span>
          <input
            type="checkbox"
            checked={value === true}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
          />
          {field.label}
        </span>
        {hint && <small>{hint}</small>}
      </label>
    );
  const text = typeof value === "string" ? value : "";
  return (
    <label className={`cu-field${changed ? " changed" : ""}${field.kind === "list" ? " wide" : ""}`}>
      <span>
        {field.label}
        {field.required && <em> (needed)</em>}
      </span>
      {field.kind === "choice" ? (
        <Select value={text} disabled={disabled} onChange={(event) => onChange(event.target.value)} aria-label={field.label}>
          {(!field.required || !text) && <option value="">{field.nullable ? "Not set" : "Leave as it is"}</option>}
          {text && !field.choices?.includes(text) && <option value={text}>{text} (as stored, not a choice)</option>}
          {field.choices?.map((choice) => (
            <option key={choice} value={choice}>
              {CHOICE_WORDS[choice] ?? words(choice)}
            </option>
          ))}
        </Select>
      ) : field.kind === "list" ? (
        <textarea
          value={text}
          disabled={disabled}
          rows={3}
          placeholder="One on each line"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          value={text}
          disabled={disabled}
          maxLength={field.max}
          inputMode={field.kind === "whole" ? "numeric" : field.kind === "decimal" ? "decimal" : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function FormPanel({
  form,
  read,
  itemKey,
  heading,
  onSaved,
}: {
  form: FixForm;
  read: unknown;
  itemKey?: string;
  heading: string;
  onSaved: () => void;
}) {
  const desk = useDesk();
  const before = useMemo(() => draftOf(form, read), [form, read]);
  const [draft, setDraft] = useState<Draft>(before);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDraft(before);
    setProblem("");
  }, [before]);
  const unavailable = useMemo(() => unavailableOf(read), [read]);
  const inputs = form.fields.filter((field) => field.kind !== "flag");
  const flags = form.fields.filter((field) => field.kind === "flag");
  const changes = form.fields.filter((field) => draft[fieldKey(field)] !== before[fieldKey(field)]).length;
  const save = async () => {
    const request = requestOf(form, read, draft);
    if (!request.ok) {
      setProblem(request.problem);
      return;
    }
    setProblem("");
    if (!desk.ready()) return;
    const title = fixTitle(form, itemKey, request.changed);
    if (!window.confirm(`Save this at ${desk.name}?\n\n${title}`)) return;
    setBusy(true);
    try {
      await desk.change({ method: form.method, path: fixPath(form, itemKey), body: request.body, title });
      toast("Saved at the credit union");
      onSaved();
    } catch (failure) {
      setProblem(why(failure));
    }
    setBusy(false);
  };
  return (
    <section className="cu-form">
      <header>
        <div>
          <h3>{heading}</h3>
          <p>
            {form.summary}.{" "}
            {form.send === "whole"
              ? "Every value shown is saved, changed or not."
              : "Only what you change is sent."}
          </p>
        </div>
        <div className="cu-actions">
          <span className="result-count">
            {changes} {changes === 1 ? "change" : "changes"}
          </span>
          <button className="button" disabled={!changes || busy} onClick={() => setDraft(before)}>
            <Undo2 size={14} /> Undo
          </button>
          <button className="button button-primary" disabled={!changes || busy} onClick={() => void save()}>
            <Check size={14} /> {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </header>
      {problem && (
        <p className="auth-error" role="alert">
          <CircleAlert size={13} /> {problem}
        </p>
      )}
      {[inputs, flags].map(
        (group, index) =>
          group.length > 0 && (
            <div className={`cu-fields${index ? " flags" : ""}`} key={index}>
              {group.map((field) => {
                const key = fieldKey(field);
                return (
                  <FieldInput
                    key={key}
                    field={field}
                    value={draft[key] ?? ""}
                    disabled={busy || (!field.under && unavailable.has(field.name))}
                    changed={draft[key] !== before[key]}
                    onChange={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                  />
                );
              })}
            </div>
          ),
      )}
    </section>
  );
}

type ProductRow = Record<string, unknown> & { code?: unknown };

const productName = (row: ProductRow) =>
  String(row.name ?? row.description ?? row.product_name ?? "").trim();

function ProductsFix({ form }: { form: FixForm }) {
  const list = useLoad<ProductRow[]>(form.list ?? null);
  const [picked, setPicked] = useState<string | null>(null);
  const rows = list.data ?? [];
  const current = rows.find((row) => String(row.code) === picked) ?? null;
  return (
    <Waiting
      loading={list.loading && !list.data}
      error={list.error}
      reload={list.reload}
      empty={
        list.data && rows.length === 0
          ? { title: "None set up", text: "This credit union has none of these yet. Open its application to add one." }
          : false
      }
    >
      <div className="cu-split">
        <nav className="cu-picker" aria-label={form.title}>
          {rows.map((row) => {
            const code = String(row.code);
            const off = row.is_active === false || row.active === false;
            return (
              <button
                key={code}
                className={picked === code ? "active" : ""}
                onClick={() => setPicked(code)}
              >
                <strong>{productName(row) || code}</strong>
                <span>
                  {code}
                  {off ? " · not active" : ""}
                </span>
              </button>
            );
          })}
        </nav>
        {current ? (
          <FormPanel
            form={form}
            read={current}
            itemKey={String(current.code)}
            heading={`${productName(current) || current.code} (${current.code})`}
            onSaved={list.reload}
          />
        ) : (
          <EmptyState title="Pick one to change" text="Its values are read from the credit union as they stand now." />
        )}
      </div>
    </Waiting>
  );
}

function SettingsFix({ form }: { form: FixForm }) {
  const settings = useLoad<Record<string, unknown>>(form.read ?? null);
  const updated = settings.data
    ? [settings.data.updated_by, dayTime(settings.data.updated_at as string | null)].filter(Boolean).join(", ")
    : "";
  return (
    <Waiting loading={settings.loading && !settings.data} error={settings.error} reload={settings.reload}>
      {settings.data && (
        <FormPanel
          form={form}
          read={settings.data}
          heading={`${form.title}${updated ? ` · last changed by ${updated}` : ""}`}
          onSaved={settings.reload}
        />
      )}
    </Waiting>
  );
}

function FormsFix({ group }: { group: FixForm["group"] }) {
  const forms = useMemo(() => FIX_FORMS.filter((form) => form.group === group), [group]);
  const [formId, setFormId] = useState(forms[0].id);
  const form = forms.find((item) => item.id === formId) ?? forms[0];
  return (
    <>
      <div className="filterbar">
        <div className="chip-buttons cu-chips">
          {forms.map((item) => (
            <button
              key={item.id}
              className={item.id === form.id ? "active" : ""}
              onClick={() => setFormId(item.id)}
            >
              {item.title}
            </button>
          ))}
        </div>
      </div>
      {form.list ? <ProductsFix key={form.id} form={form} /> : <SettingsFix key={form.id} form={form} />}
    </>
  );
}

// ── reverse a receipt or a journal ────────────────────────────────────────

type Reversibility = {
  receipt_no: string;
  transaction_type: string;
  amount: string;
  can_request: boolean;
  reasons: string[];
  days_old: number;
  max_age_days: number;
  past_deadline: boolean;
  requires_approval?: boolean;
};

type Journal = {
  journal_id: number;
  voucher_no: string;
  journal_date: string;
  description: string | null;
  total_debit: string;
  status: string;
  is_reversed: boolean;
  source_module: string | null;
  branch_name: string | null;
  posted_by: string | null;
};

function ReceiptReversal({ onApprovals }: { onApprovals: () => void }) {
  const desk = useDesk();
  const [number, setNumber] = useState("");
  const [found, setFound] = useState<Reversibility | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<{ approval_id: string; receipt_no: string } | null>(null);
  const key = useRef(requestKey());
  const check = async (event: FormEvent) => {
    event.preventDefault();
    const receipt = number.trim();
    if (!receipt || busy) return;
    setBusy(true);
    setError("");
    setFound(null);
    setAsked(null);
    key.current = requestKey();
    try {
      setFound(
        await desk.read<Reversibility>(`/v1/teller/transactions/${encodeURIComponent(receipt)}/reversibility`),
      );
    } catch (failure) {
      setError(why(failure));
    }
    setBusy(false);
  };
  const ask = async () => {
    if (!found || busy || reason.trim().length < 5 || !desk.ready()) return;
    if (
      !window.confirm(
        `Ask for receipt ${found.receipt_no} (${words(found.transaction_type)}, GHS ${money(found.amount)}) to be reversed?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const answer = await desk.change<{ approval_id: string; receipt_no: string }>({
        method: "POST",
        path: `/v1/teller/transactions/${encodeURIComponent(found.receipt_no)}/reversal`,
        body: { reason: reason.trim() },
        title: `Ask to reverse receipt ${found.receipt_no}`,
        idempotencyKey: key.current,
      });
      setAsked(answer);
      setFound(null);
      setReason("");
      toast("Reversal asked for");
    } catch (failure) {
      setError(why(failure));
    }
    setBusy(false);
  };
  return (
    <section className="cu-card">
      <h3>Reverse a receipt</h3>
      <p>
        A deposit, withdrawal, loan repayment or share entry posted at the counter. The reversal
        goes to the credit union's approval queue; approving it posts the opposite entries.
      </p>
      <form className="cu-inline" onSubmit={check}>
        <input
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          placeholder="Receipt number"
          aria-label="Receipt number"
          maxLength={60}
        />
        <button className="button" disabled={busy || !number.trim()}>
          <Search size={14} /> Check
        </button>
      </form>
      {error && (
        <p className="auth-error" role="alert">
          <CircleAlert size={13} /> {error}
        </p>
      )}
      {found && (
        <>
          <dl className="cu-facts">
            <div>
              <dt>Receipt</dt>
              <dd className="mono-id">{found.receipt_no}</dd>
            </div>
            <div>
              <dt>Kind</dt>
              <dd>{words(found.transaction_type)}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>GHS {money(found.amount)}</dd>
            </div>
            <div>
              <dt>Age</dt>
              <dd>
                {count(found.days_old)} {found.days_old === 1 ? "day" : "days"} (limit {found.max_age_days})
              </dd>
            </div>
          </dl>
          {found.can_request ? (
            <>
              {found.past_deadline && (
                <p className="cu-hint">It is past the usual limit. The credit union allows it with approval.</p>
              )}
              <label className="cu-field wide">
                <span>Why it is being reversed</span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={300} />
              </label>
              <div className="cu-actions">
                <button
                  className="button button-primary"
                  disabled={busy || reason.trim().length < 5}
                  onClick={() => void ask()}
                >
                  <Undo2 size={14} /> Ask for the reversal
                </button>
              </div>
            </>
          ) : (
            <div className="cu-note bad">
              <CircleAlert size={16} />
              <p>This receipt cannot be reversed: {found.reasons.join(" ") || "the credit union gave no reason."}</p>
            </div>
          )}
        </>
      )}
      {asked && (
        <div className="cu-note good">
          <Check size={16} />
          <p>
            The reversal of receipt {asked.receipt_no} waits for approval (item {asked.approval_id}).
          </p>
          <button className="button" onClick={onApprovals}>
            Go to approvals
          </button>
        </div>
      )}
    </section>
  );
}

function JournalReversal() {
  const desk = useDesk();
  const [number, setNumber] = useState("");
  const [rows, setRows] = useState<Journal[] | null>(null);
  const [picked, setPicked] = useState<Journal | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ voucher_no: string; reversal_voucher_no: string } | null>(null);
  const key = useRef(requestKey());
  const find = async (event: FormEvent) => {
    event.preventDefault();
    const voucher = number.trim();
    if (!voucher || busy) return;
    setBusy(true);
    setError("");
    setRows(null);
    setPicked(null);
    setDone(null);
    key.current = requestKey();
    try {
      const page = await desk.read<Page<Journal>>("/v1/gl/journals", { voucher_no: voucher, limit: 20 });
      setRows(page.items);
      if (page.items.length === 1) setPicked(page.items[0]);
    } catch (failure) {
      setError(why(failure));
    }
    setBusy(false);
  };
  const reverse = async () => {
    if (!picked || busy || reason.trim().length < 5 || !desk.ready()) return;
    if (
      !window.confirm(
        `Reverse journal ${picked.voucher_no} of ${day(picked.journal_date)} (GHS ${money(picked.total_debit)})? The opposite journal is posted at once.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const answer = await desk.change<{ voucher_no: string; reversal_voucher_no: string }>({
        method: "POST",
        path: `/v1/gl/journals/${picked.journal_id}/reverse`,
        body: { reason: reason.trim() },
        title: `Reverse journal ${picked.voucher_no}`,
        idempotencyKey: key.current,
      });
      setDone(answer);
      setRows(null);
      setPicked(null);
      setReason("");
      toast("Journal reversed");
    } catch (failure) {
      setError(why(failure));
    }
    setBusy(false);
  };
  return (
    <section className="cu-card">
      <h3>Reverse a journal</h3>
      <p>A posted general ledger journal. The reversal posts an opposite journal on today's date.</p>
      <form className="cu-inline" onSubmit={find}>
        <input
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          placeholder="Voucher number"
          aria-label="Voucher number"
          maxLength={60}
        />
        <button className="button" disabled={busy || !number.trim()}>
          <Search size={14} /> Find
        </button>
      </form>
      {error && (
        <p className="auth-error" role="alert">
          <CircleAlert size={13} /> {error}
        </p>
      )}
      {rows && rows.length === 0 && <p className="cu-hint">No journal has that voucher number.</p>}
      {rows && rows.length > 0 && (
        <div className="table-wrap cu-framed">
          <table className="data-table">
            <thead>
              <tr>
                <th />
                <th>Voucher</th>
                <th>Date</th>
                <th>Description</th>
                <th>Amount</th>
                <th>From</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const open = row.status === "POSTED" && !row.is_reversed;
                return (
                  <tr key={row.journal_id}>
                    <td>
                      <input
                        type="radio"
                        name="journal"
                        aria-label={`Pick ${row.voucher_no}`}
                        disabled={!open}
                        checked={picked?.journal_id === row.journal_id}
                        onChange={() => setPicked(row)}
                      />
                    </td>
                    <td className="mono-id">{row.voucher_no}</td>
                    <td>{day(row.journal_date)}</td>
                    <td className="cu-wrap">{row.description ?? ""}</td>
                    <td className="cu-num">{money(row.total_debit)}</td>
                    <td className="muted-cell">{words(row.source_module) || "Journal"}</td>
                    <td>
                      <Pill text={row.is_reversed ? "Reversed" : row.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {picked && (
        <>
          <label className="cu-field wide">
            <span>Why it is being reversed</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={300} />
          </label>
          <div className="cu-actions">
            <button
              className="button button-primary"
              disabled={busy || reason.trim().length < 5}
              onClick={() => void reverse()}
            >
              <Undo2 size={14} /> Reverse journal {picked.voucher_no}
            </button>
          </div>
        </>
      )}
      {done && (
        <div className="cu-note good">
          <Check size={16} />
          <p>
            Journal {done.voucher_no} is reversed by journal {done.reversal_voucher_no}.
          </p>
        </div>
      )}
    </section>
  );
}

// ── the approval queue ───────────────────────────────────────────────────

type Approval = {
  approval_id: string;
  item_id: string;
  item_type: string;
  item_type_description?: string | null;
  reference?: string | null;
  member_code?: string | null;
  member_name?: string | null;
  amount?: string | null;
  branch_code?: string | null;
  submitted_by?: string | null;
  submitted_at?: string | null;
  status: string;
  is_open: boolean;
  may_decide: boolean;
  why_not_message?: string | null;
  decided_by?: string | null;
  decided_at?: string | null;
};

function ApprovalsFix() {
  const desk = useDesk();
  const [view, setView] = useState("OPEN");
  const [busy, setBusy] = useState<string | null>(null);
  const queue = useLoad<Page<Approval>>("/v1/approvals", { status: view, limit: 100 });
  // One key for each item, kept so that a second try of the same decision posts once.
  const keys = useRef(new Map<string, string>());
  const keyFor = (id: string, decision: string) => {
    const name = `${id}:${decision}`;
    if (!keys.current.has(name)) keys.current.set(name, requestKey());
    return keys.current.get(name)!;
  };
  const rows = queue.data?.items ?? [];
  const named = (row: Approval) =>
    `${row.item_type_description ?? words(row.item_type)}${row.reference ? ` ${row.reference}` : ""}`;
  const decide = async (row: Approval, decision: "approve" | "reject") => {
    if (!desk.ready()) return;
    let body: Record<string, string>;
    if (decision === "reject") {
      const reason = window.prompt(`Why is ${named(row)} rejected? The person who raised it is told.`)?.trim();
      if (!reason) return;
      body = { reason };
    } else {
      const amount = row.amount ? ` for GHS ${money(row.amount)}` : "";
      if (!window.confirm(`Approve ${named(row)}${amount}? It posts at once.`)) return;
      body = {};
    }
    setBusy(row.approval_id);
    try {
      await desk.change({
        method: "POST",
        path: `/v1/approvals/${encodeURIComponent(row.approval_id)}/${decision}`,
        body,
        title: `${decision === "approve" ? "Approve" : "Reject"} ${named(row)}`,
        idempotencyKey: keyFor(row.approval_id, decision),
      });
      toast(decision === "approve" ? "Approved and posted" : "Rejected");
      queue.reload();
    } catch (failure) {
      toast(why(failure), "error");
    }
    setBusy(null);
  };
  return (
    <>
      <div className="filterbar">
        <Select value={view} onChange={(event) => setView(event.target.value)} aria-label="Which items">
          <option value="OPEN">Waiting for a decision</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="ALL">All</option>
        </Select>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "item" : "items"}
          {queue.data?.next_cursor ? " shown, more exist" : ""}
        </span>
        <button className="button" onClick={queue.reload}>
          <RotateCcw size={14} /> Read again
        </button>
      </div>
      <Waiting
        loading={queue.loading && !queue.data}
        error={queue.error}
        reload={queue.reload}
        empty={
          queue.data && rows.length === 0
            ? { title: "Nothing here", text: "No item of this kind is in the credit union's queue." }
            : false
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Member</th>
                <th>Amount</th>
                <th>Branch</th>
                <th>Raised by</th>
                <th>Raised</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.approval_id}>
                  <td>
                    {row.item_type_description ?? words(row.item_type)}
                    {row.reference && <span className="cell-sub mono-id">{row.reference}</span>}
                  </td>
                  <td>
                    {row.member_name ?? ""}
                    {row.member_code && <span className="cell-sub">{row.member_code}</span>}
                  </td>
                  <td className="cu-num">{money(row.amount)}</td>
                  <td className="muted-cell">{row.branch_code ?? ""}</td>
                  <td>{row.submitted_by ?? ""}</td>
                  <td className="muted-cell">{dayTime(row.submitted_at)}</td>
                  <td>
                    <Pill text={row.status} />
                    {!row.is_open && row.decided_by && <span className="cell-sub">by {row.decided_by}</span>}
                  </td>
                  <td>
                    <div className="cu-row-actions">
                    {row.is_open && (
                      <>
                        <button
                          className="button"
                          disabled={busy !== null}
                          onClick={() => void decide(row, "approve")}
                        >
                          <Check size={14} /> Approve
                        </button>
                        <button
                          className="button"
                          disabled={busy !== null}
                          onClick={() => void decide(row, "reject")}
                        >
                          <X size={14} /> Reject
                        </button>
                      </>
                    )}
                    </div>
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

// ── the tab ──────────────────────────────────────────────────────────────

type FixTab = "users" | "products" | "settings" | "reverse" | "approvals";

export function FixesTab() {
  const desk = useDesk();
  const [tab, setTab] = useState<FixTab>("users");
  return (
    <>
      <div className="tabbar cu-subtabs">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "users" as const, label: "Users" },
            { id: "products" as const, label: "Products" },
            { id: "settings" as const, label: "Settings" },
            { id: "reverse" as const, label: "Reverse an entry" },
            { id: "approvals" as const, label: "Approvals" },
          ]}
        />
      </div>
      {desk.access !== "change" ? (
        <div className="cu-note">
          <CircleAlert size={16} />
          <p>Your workspace permission lets you look here. It does not let you change anything.</p>
        </div>
      ) : (
        !desk.changing && (
          <div className="cu-note">
            <Lock size={16} />
            <p>
              You are looking only. The first change you make asks for a ticket, a reason and your
              password, then stays open for an hour.
            </p>
          </div>
        )
      )}
      {tab === "users" && <UsersFix />}
      {tab === "products" && <FormsFix key="Products" group="Products" />}
      {tab === "settings" && <FormsFix key="Settings" group="Settings" />}
      {tab === "reverse" && (
        <div className="cu-pad cu-two">
          <ReceiptReversal onApprovals={() => setTab("approvals")} />
          <JournalReversal />
        </div>
      )}
      {tab === "approvals" && <ApprovalsFix />}
    </>
  );
}
