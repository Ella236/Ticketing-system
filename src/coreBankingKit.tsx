// What every tab of the core banking console shares: the desk (who is working
// at which credit union, and how a read or a change is sent), a hook that
// reads, and how money, dates and states are written.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Access, ChangeMethod, QueryValue } from "../shared/cuAccess";
import { EmptyState } from "./App";
import { errorText } from "./backend";
import { CalendarDays, CircleAlert, LoaderCircle, RotateCcw } from "./icons";

export type Changing = {
  ticket?: string;
  reason?: string;
  workingAs?: string;
  openedAt: number;
  expiresAt: number;
};

export type Query = Record<string, QueryValue>;

export type ChangeInput = {
  method: ChangeMethod;
  path: string;
  body?: unknown;
  // The line kept on the ticket and in the audit log.
  title: string;
  // A key the credit union remembers, so a repeated send posts once.
  idempotencyKey?: string;
};

export type Desk = {
  code: string;
  name: string;
  access: Access;
  changing: Changing | null;
  // The credit union's user the open session works as.
  workingAs?: string;
  read: <T>(path: string, query?: Query, body?: unknown) => Promise<T>;
  // False, and the window that opens a session, when no session may change things yet.
  ready: () => boolean;
  change: <T>(input: ChangeInput) => Promise<T>;
};

// A refusal that came back in the credit union's own words.
export class Refused extends Error {}

export const why = (failure: unknown) =>
  failure instanceof Refused ? failure.message : errorText(failure);

const DeskContext = createContext<Desk | null>(null);
export const DeskProvider = DeskContext.Provider;
export function useDesk() {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error("No credit union is open.");
  return desk;
}

// Nothing empty is sent: the server reads a missing filter as "all".
export function cleanQuery(query?: Query): Query | undefined {
  if (!query) return undefined;
  const kept = Object.entries(query).filter(
    ([, value]) => value !== undefined && value !== null && value !== "",
  );
  return kept.length ? Object.fromEntries(kept) : undefined;
}

type Loaded<T> = { data: T | null; error: string; loading: boolean };

// Reads from the credit union and reads again when what is asked for changes.
export function useLoad<T>(path: string | null, query?: Query, body?: unknown) {
  const { read } = useDesk();
  const [state, setState] = useState<Loaded<T>>({ data: null, error: "", loading: path !== null });
  const [turn, setTurn] = useState(0);
  const key = path === null ? null : JSON.stringify([path, cleanQuery(query) ?? null, body ?? null]);
  useEffect(() => {
    if (key === null) {
      setState({ data: null, error: "", loading: false });
      return;
    }
    let live = true;
    setState((before) => ({ ...before, loading: true, error: "" }));
    const [askedPath, askedQuery, askedBody] = JSON.parse(key) as [string, Query | null, unknown];
    read<T>(askedPath, askedQuery ?? undefined, askedBody ?? undefined).then(
      (data) => live && setState({ data, error: "", loading: false }),
      (failure) => live && setState({ data: null, error: why(failure), loading: false }),
    );
    return () => {
      live = false;
    };
  }, [key, turn, read]);
  const reload = useCallback(() => setTurn((count) => count + 1), []);
  return { ...state, reload };
}

export type Paged<T> = { items: T[]; next_cursor?: string | null };

// A list the server gives a page at a time: the first page, and the older ones
// as they are asked for. It starts again when what is asked for changes.
export function usePaged<T, P extends Paged<T> = Paged<T>>(path: string, query: Query) {
  const { read } = useDesk();
  const first = useLoad<P>(path, query);
  const key = JSON.stringify(cleanQuery(query) ?? null);
  const [older, setOlder] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    setOlder([]);
    setCursor(undefined);
    setProblem("");
  }, [key, first.data]);
  const next = cursor === undefined ? first.data?.next_cursor : cursor;
  const loadMore = async () => {
    if (!next || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const page = await read<P>(path, { ...query, cursor: next });
      setOlder((before) => [...before, ...page.items]);
      setCursor(page.next_cursor ?? null);
    } catch (failure) {
      setProblem(why(failure));
    }
    setBusy(false);
  };
  return {
    first: first.data,
    rows: [...(first.data?.items ?? []), ...older],
    loading: first.loading && !first.data,
    error: first.error,
    reload: first.reload,
    hasMore: !!next,
    busy,
    problem,
    loadMore,
  };
}

export function More({
  list,
  label,
}: {
  list: { hasMore: boolean; busy: boolean; problem: string; loadMore: () => Promise<void> };
  label: string;
}) {
  if (!list.hasMore) return null;
  return (
    <div className="cu-more">
      {list.problem && <span className="tone-red-cell">{list.problem}</span>}
      <button className="button" disabled={list.busy} onClick={() => void list.loadMore()}>
        {list.busy ? "Reading…" : label}
      </button>
    </div>
  );
}

// ── how things are written ──────────────────────────────────────────────

const two = (value: number) => String(value).padStart(2, "0");

export function day(value?: string | number | null) {
  if (value === null || value === undefined || value === "") return "";
  // A plain date is written as it is, so no time zone can move it a day.
  const plain = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function dayTime(value?: string | number | null) {
  if (value === null || value === undefined || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${day(date.getTime())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function money(value?: string | number | null) {
  if (value === null || value === undefined || value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return number.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const count = (value?: number | null) =>
  typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("en-GH") : "0";

// The date a browser's date box holds, counted back from today.
export function dateBox(daysBack = 0) {
  const date = new Date();
  date.setDate(date.getDate() - daysBack);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function timeLeft(until: number, now: number) {
  const minutes = Math.max(0, Math.ceil((until - now) / 60000));
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min left`;
  return `${minutes} min left`;
}

// "LOAN_REPAYMENT" → "Loan repayment".
export function words(code?: string | null) {
  const text = (code ?? "").replace(/[_-]+/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}

export type Tone = "good" | "warn" | "bad" | "plain";

const TONES: [RegExp, Tone][] = [
  [/^(ok|active|posted|approved|success|completed|sent|resolved|reconciled|up|on)$/i, "good"],
  [/^(pending|submitted|waiting|warning|open|locked|late|requested|processing|held)$/i, "warn"],
  [/^(failed|blocked|rejected|reversed|error|critical|deactivated|down|cancelled|refused)$/i, "bad"],
];

export const toneOf = (state?: string | null): Tone =>
  TONES.find(([pattern]) => pattern.test((state ?? "").trim()))?.[1] ?? "plain";

export function Pill({ text, tone }: { text?: string | null; tone?: Tone }) {
  if (!text) return null;
  return (
    <span className={`cu-pill ${tone ?? toneOf(text)}`}>
      <i />
      {words(text)}
    </span>
  );
}

// What a tab shows while it reads, when the read failed, or when there is nothing.
export function Waiting({
  loading,
  error,
  empty,
  reload,
  children,
}: {
  loading: boolean;
  error: string;
  empty?: { title: string; text: string } | false;
  reload?: () => void;
  children: ReactNode;
}) {
  if (error)
    return (
      <div className="cu-note bad" role="alert">
        <CircleAlert size={16} />
        <p>{error}</p>
        {reload && (
          <button className="button" onClick={reload}>
            <RotateCcw size={14} /> Try again
          </button>
        )}
      </div>
    );
  if (loading)
    return (
      <div className="cu-wait" role="status">
        <LoaderCircle size={16} className="spin" /> Reading from the credit union…
      </div>
    );
  if (empty) return <EmptyState title={empty.title} text={empty.text} />;
  return <>{children}</>;
}

// The parts of an answer the credit union's database could not give.
export function Missing({ parts }: { parts?: string[] | null }) {
  if (!parts?.length) return null;
  return (
    <div className="cu-note">
      <CircleAlert size={16} />
      <p>
        This credit union's database could not give: {parts.map(words).join(", ")}. The rest is
        complete.
      </p>
    </div>
  );
}

// "28/12/2026" as the date a request carries, or null when it is no real day.
export function parseDay(text: string) {
  const parts = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(text.trim());
  if (!parts) return null;
  const [dayOf, month, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(year, month - 1, dayOf);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== dayOf) return null;
  return `${year}-${two(month)}-${two(dayOf)}`;
}

// A date typed and shown as day/month/year on every computer, with the
// browser's own calendar behind the button.
export function DateBox({
  value,
  onChange,
  min,
  max,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  label: string;
}) {
  const [text, setText] = useState(day(value));
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => setText(day(value)), [value]);
  const commit = () => {
    const parsed = parseDay(text);
    if (parsed && (!min || parsed >= min) && (!max || parsed <= max)) onChange(parsed);
    else setText(day(value));
  };
  return (
    <span className="cu-date">
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit();
        }}
        placeholder="DD/MM/YYYY"
        inputMode="numeric"
        maxLength={10}
        aria-label={label}
      />
      <button
        type="button"
        aria-label={`Pick ${label.toLowerCase()} from a calendar`}
        onClick={() => picker.current?.showPicker?.()}
      >
        <CalendarDays size={14} />
      </button>
      <input
        ref={picker}
        className="cu-date-picker"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        min={min}
        max={max}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />
    </span>
  );
}

export function DateRange({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}) {
  return (
    <span className="cu-range">
      <label>
        From
        <DateBox value={from} max={to || undefined} label="First day" onChange={(next) => onChange(next, to)} />
      </label>
      <label>
        To
        <DateBox value={to} min={from || undefined} label="Last day" onChange={(next) => onChange(from, next)} />
      </label>
    </span>
  );
}
