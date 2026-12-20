// Sign in, sign up, password reset, and the profile menu.
//
// This app has no server. Accounts live in this browser's storage and the
// password check runs here, so it keeps the screens honest for a demo but is
// not real security. Every screen that depends on that says so.
import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowLeft,
  ChevronsUpDown,
  Eye,
  EyeOff,
  FlaskConical,
  HeartPulse,
  Keyboard,
  LifeBuoy,
  LogOut,
  PhoneCall,
  Settings as SettingsIcon,
  Ticket as TicketIcon,
  UserRound,
  X,
} from "lucide-react";
import { Avatar, type User } from "./App";
import { IconSwap, Select, shake, toast } from "./ui";

// ───────────────────────── Accounts ─────────────────────────
type Account = { userId: string; name: string; email: string; salt: string; hash: string };
const ACCOUNTS_KEY = "issudesk-accounts";
const SESSION_KEY = "issudesk-session";
export const DEMO_PASSWORD = "demo1234";
const MIN_PASSWORD = 8;

const loadAccounts = (): Account[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};
const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
async function digest(password: string, salt: string) {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const buffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function storePassword(user: { id: string; name: string; email: string }, password: string) {
  const salt = crypto.randomUUID();
  const account = { userId: user.id, name: user.name, email: user.email, salt, hash: await digest(password, salt) };
  const others = loadAccounts().filter((item) => item.userId !== user.id);
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...others, account]));
}
// Seeded members have no stored password until they change it; they use the
// demo password shown on the sign-in screen.
async function passwordMatches(user: User, password: string) {
  const account = loadAccounts().find((item) => item.userId === user.id);
  if (!account) return password === DEMO_PASSWORD;
  return (await digest(password, account.salt)) === account.hash;
}
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// Members who signed up in this browser, added back after a reload.
export function withAccounts(seed: User[]): User[] {
  const extra = loadAccounts()
    .filter((account) => !seed.some((user) => user.id === account.userId))
    .map(
      (account): User => ({
        id: account.userId,
        name: account.name,
        email: account.email,
        initials: initialsOf(account.name),
        role: "Reporter",
        color: "#e5edff",
        team: "Operations",
        lastActive: "Online",
        status: "Active",
      }),
    );
  return [...seed, ...extra];
}
export const readSession = () => localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
export function writeSession(userId: string | null, remember = true) {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  if (userId) (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, userId);
}

// ───────────────────────── Sign-in screens ─────────────────────────
type Mode = "signin" | "signup" | "reset";

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  action,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="auth-field">
      <span>
        {label}
        {action}
      </span>
      <span className="auth-password">
        <input
          type={visible ? "text" : "password"}
          required
          value={value}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          <IconSwap swapKey={String(visible)}>{visible ? <EyeOff size={15} /> : <Eye size={15} />}</IconSwap>
        </button>
      </span>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function AuthScreen({
  members,
  onSignIn,
  onCreate,
}: {
  members: User[];
  onSignIn: (userId: string, remember: boolean) => void;
  onCreate: (user: User) => void;
}) {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState<User | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [stored] = useState(loadAccounts);
  const demo = members.filter((user) => user.status === "Active" && !stored.some((account) => account.userId === user.id)).slice(0, 5);

  const go = (next: Mode) => {
    setMode(next);
    setError("");
    setPassword("");
    setResetFor(null);
  };
  const fail = (message: string, field: "name" | "email" | "password") => {
    setError(message);
    shake(form.current?.querySelector(`[data-field="${field}"] input`));
    setBusy(false);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    const found = members.find((user) => sameEmail(user.email, email));
    if (mode === "signin") {
      if (!found || !(await passwordMatches(found, password)))
        return fail("That email and password do not match an account.", "password");
      if (found.status === "Deactivated")
        return fail("This account has been deactivated. Ask a workspace admin to restore it.", "email");
      toast(`Signed in as ${found.name}`);
      onSignIn(found.id, remember);
    } else if (mode === "signup") {
      if (name.trim().length < 2) return fail("Enter your full name.", "name");
      if (found) return fail("An account with this email already exists. Sign in instead.", "email");
      if (password.length < MIN_PASSWORD)
        return fail(`Use at least ${MIN_PASSWORD} characters for the password.`, "password");
      const user: User = {
        id: `u${Date.now().toString(36)}`,
        name: name.trim(),
        email: email.trim(),
        initials: initialsOf(name),
        role: "Reporter",
        color: "#e5edff",
        team: "Operations",
        lastActive: "Online",
        status: "Active",
      };
      await storePassword(user, password);
      onCreate(user);
      toast(`Welcome, ${user.name.split(" ")[0]}`);
      onSignIn(user.id, true);
    } else if (!resetFor) {
      if (!found) return fail("No account uses that email.", "email");
      setResetFor(found);
      setBusy(false);
    } else {
      if (password.length < MIN_PASSWORD)
        return fail(`Use at least ${MIN_PASSWORD} characters for the password.`, "password");
      await storePassword(resetFor, password);
      toast("Password updated. Sign in with the new one.");
      go("signin");
      setBusy(false);
    }
  };

  const title =
    mode === "signin" ? "Sign in to IssuDesk" : mode === "signup" ? "Create your account" : "Reset your password";
  const lead =
    mode === "signin"
      ? "Welcome back. Enter your details to open the workspace."
      : mode === "signup"
        ? "You join as a reporter. An admin can change your role later."
        : resetFor
          ? `Choose a new password for ${resetFor.email}.`
          : "Enter the email you sign in with.";
  return (
    <div className="auth">
      <aside className="auth-side">
        <div className="auth-brand">
          <i className="brand-mark" />
          IssuDesk
        </div>
        <div>
          <h2>Tickets, incidents and on-call in one desk.</h2>
          <ul>
            <li>
              <TicketIcon size={16} strokeWidth={1.75} />
              Track every request from report to resolution, with targets and automations.
            </li>
            <li>
              <HeartPulse size={16} strokeWidth={1.75} />
              Watch servers and scheduled jobs, and open an incident when one goes quiet.
            </li>
            <li>
              <PhoneCall size={16} strokeWidth={1.75} />
              Page whoever is on call, and escalate when nobody answers.
            </li>
          </ul>
        </div>
        <p className="auth-foot">
          <LifeBuoy size={14} strokeWidth={1.75} /> Need help getting in? Ask your workspace admin.
        </p>
      </aside>
      <main className="auth-main">
        <form className="auth-card" ref={form} onSubmit={submit}>
          {mode !== "signin" && (
            <button type="button" className="auth-back" onClick={() => go("signin")}>
              <ArrowLeft size={14} /> Back to sign in
            </button>
          )}
          <h1>{title}</h1>
          <p className="auth-lead">{lead}</p>

          {mode === "signup" && (
            <label className="auth-field" data-field="name">
              <span>Full name</span>
              <input
                required
                autoFocus
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          {!(mode === "reset" && resetFor) && (
            <label className="auth-field" data-field="email">
              <span>{mode === "signup" ? "Work email" : "Email"}</span>
              <input
                type="email"
                required
                autoFocus={mode !== "signup"}
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}
          {(mode !== "reset" || resetFor) && (
            <div data-field="password">
              <PasswordField
                label={mode === "signin" ? "Password" : mode === "signup" ? "Create a password" : "New password"}
                value={password}
                onChange={setPassword}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                hint={mode === "signin" ? undefined : `At least ${MIN_PASSWORD} characters.`}
                action={
                  mode === "signin" && (
                    <button type="button" className="auth-link" onClick={() => go("reset")}>
                      Forgot password?
                    </button>
                  )
                }
              />
            </div>
          )}
          {mode === "signin" && (
            <label className="auth-check">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              Keep me signed in on this browser
            </label>
          )}
          {error && (
            <p className="auth-error" role="alert">
              <AlertCircle size={14} strokeWidth={1.75} /> {error}
            </p>
          )}
          <button className="button button-primary auth-submit" disabled={busy}>
            {mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : resetFor
                  ? "Save new password"
                  : "Continue"}
          </button>
          {mode === "signin" && (
            <p className="auth-switch">
              New to IssuDesk?{" "}
              <button type="button" className="auth-link" onClick={() => go("signup")}>
                Create an account
              </button>
            </p>
          )}

          {mode === "signin" && (
            <div className="auth-demo">
              <p>
                <FlaskConical size={13} strokeWidth={1.75} /> Demo accounts, password <code>{DEMO_PASSWORD}</code>
              </p>
              <div>
                {demo.map((user) => (
                  <button
                    type="button"
                    key={user.id}
                    onClick={() => {
                      setEmail(user.email);
                      setPassword(DEMO_PASSWORD);
                      setError("");
                    }}
                  >
                    <Avatar user={user} size="sm" />
                    <b>{user.name}</b>
                    <span>{user.role === "Agent" ? "User" : user.role}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="auth-note">
            {mode === "reset"
              ? "This demo has no mail server, so the password is reset here instead of through an emailed link."
              : "This demo has no server. Accounts and passwords are kept in this browser only."}
          </p>
        </form>
      </main>
    </div>
  );
}

// ───────────────────────── Profile menu ─────────────────────────
export function ProfileMenu({
  user,
  onProfile,
  onNavigate,
  onShortcuts,
  onSignOut,
}: {
  user: User;
  onProfile: () => void;
  onNavigate: (page: string) => void;
  onShortcuts: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ left: 0, bottom: 0, width: 0, height: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (rect)
      setBox({ left: rect.left, bottom: window.innerHeight - rect.top + 6, width: rect.width, height: rect.height });
    setOpen(!open);
  };
  useLayoutEffect(() => {
    if (open) menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }
    };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const role = user.role === "Agent" ? "User" : user.role;
  return (
    <>
      <button
        ref={trigger}
        className={`user-switcher${open ? " open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Account"
        onClick={toggle}
      >
        <Avatar user={user} size="md" />
        <span>
          <b>{user.name}</b>
          <small>{role}</small>
        </span>
        <ChevronsUpDown size={14} />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label="Account"
            className="dd-menu up profile-menu"
            style={
              {
                left: box.left,
                bottom: box.bottom,
                "--dd-w": `${box.width}px`,
                "--dd-h": `${box.height}px`,
              } as CSSProperties
            }
          >
            <div className="profile-head">
              <Avatar user={user} size="lg" />
              <div>
                <b>{user.name}</b>
                <span>{user.email}</span>
              </div>
              <em>{role}</em>
            </div>
            <button role="menuitem" onClick={run(onProfile)}>
              <UserRound size={15} strokeWidth={1.75} /> My profile
            </button>
            <button role="menuitem" onClick={run(() => onNavigate("my-tickets"))}>
              <TicketIcon size={15} strokeWidth={1.75} /> My tickets
            </button>
            <button role="menuitem" onClick={run(() => onNavigate("settings"))}>
              <SettingsIcon size={15} strokeWidth={1.75} /> Workspace settings
            </button>
            <button role="menuitem" onClick={run(onShortcuts)}>
              <Keyboard size={15} strokeWidth={1.75} /> Keyboard shortcuts
            </button>
            <hr />
            <button role="menuitem" className="danger" onClick={run(onSignOut)}>
              <LogOut size={15} strokeWidth={1.75} /> Sign out
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

const TEAMS: User["team"][] = ["Product", "Design", "Engineering", "Operations"];
export function ProfileModal({
  user,
  onClose,
  onSave,
}: {
  user: User;
  onClose: () => void;
  onSave: (user: User) => void;
}) {
  const [name, setName] = useState(user.name);
  const [team, setTeam] = useState(user.team);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const fail = (message: string, field: string) => {
      setError(message);
      shake(formElement.querySelector(`[data-field="${field}"] input`));
    };
    if (name.trim().length < 2) return fail("Enter your full name.", "name");
    const updated = { ...user, name: name.trim(), team, initials: initialsOf(name) };
    if (current || next) {
      if (!(await passwordMatches(user, current))) return fail("The current password is not right.", "current");
      if (next.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters.`, "next");
      await storePassword(updated, next);
    }
    onSave(updated);
    toast(next ? "Profile and password saved" : "Profile saved");
    onClose();
  };
  return (
    <div className="modal-backdrop">
      <form className="invite-modal account-modal" onSubmit={submit}>
        <header>
          <div>
            <span>ACCOUNT</span>
            <h2>My profile</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="account-card">
          <Avatar user={{ ...user, initials: initialsOf(name) || user.initials }} size="lg" />
          <div>
            <b>{name || user.name}</b>
            <span>
              {user.email} · {user.role === "Agent" ? "User" : user.role}
            </span>
          </div>
        </div>
        <div className="field-pair">
          <label data-field="name">
            Full name
            <input required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Team
            <Select value={team} onChange={(event) => setTeam(event.target.value as User["team"])}>
              {TEAMS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </label>
        </div>
        <div className="field-block">
          <div className="field-head">
            <span>Change password</span>
            <span className="muted-inline">Leave empty to keep the current one</span>
          </div>
          <div className="field-pair">
            <label data-field="current">
              Current password
              <input
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
              />
            </label>
            <label data-field="next">
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
              />
            </label>
          </div>
        </div>
        {error && (
          <p className="auth-error" role="alert">
            <AlertCircle size={14} strokeWidth={1.75} /> {error}
          </p>
        )}
        <footer>
          <span className="muted-inline">Email and role are managed by a workspace admin.</span>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Save changes</button>
        </footer>
      </form>
    </div>
  );
}
