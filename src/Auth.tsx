import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useAction } from "convex/react";
import { api } from "../convex/_generated/api";
import { errorText, setRememberSession } from "./backend";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowLeft,
  ChevronsUpDown,
  Eye,
  EyeOff,
  HeartPulse,
  Keyboard,
  LifeBuoy,
  LogOut,
  PhoneCall,
  Settings as SettingsIcon,
  Ticket as TicketIcon,
  UserRound,
  X,
} from "./icons";
import { Avatar, type User } from "./App";
import { IconSwap, Select, shake, toast } from "./ui";

const MIN_PASSWORD = 8;
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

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

export function AuthScreen() {
  const { signIn } = useAuthActions();
  const invitedEmail = new URLSearchParams(location.search).get("invite");
  const [mode, setMode] = useState<Mode>(invitedEmail ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(invitedEmail ?? "");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState("");

  const go = (next: Mode) => {
    setMode(next);
    setError("");
    setPassword("");
    setResetFor(false);
    setVerifying(false);
    setCode("");
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    const address = email.trim().toLowerCase();
    try {
      if (!verifying && mode === "signup" && name.trim().length < 2) throw new Error("Enter your full name.");
      if (!verifying && (mode === "signup" || resetFor) && (password.length < MIN_PASSWORD || password.length > 128))
        throw new Error("Use between 8 and 128 characters for your password.");
      setRememberSession(mode !== "signin" || remember);
      if (verifying) await signIn("password", { flow: "email-verification", email: address, code: code.trim() });
      else if (mode === "signin" || mode === "signup") {
        const { signingIn } = await signIn("password", {
          flow: mode === "signin" ? "signIn" : "signUp", email: address, password,
          ...(mode === "signup" ? { name: name.trim() } : {}),
        });
        if (!signingIn) setVerifying(true);
      }
      else if (resetFor) await signIn("password", { flow: "reset-verification", email: address, code: code.trim(), newPassword: password });
      else {
        await signIn("password", { flow: "reset", email: address });
        setResetFor(true);
      }
    } catch (error) {
      const validation = error instanceof Error && ["Enter your full name.", "Use between 8 and 128 characters for your password."].includes(error.message);
      setError(validation ? error.message : errorText(error, verifying ? "Could not verify the code. Check it and try again." : mode === "signin"
        ? "That email and password do not match an account."
        : mode === "signup" ? "Could not create this account. Try signing in if it already exists."
        : "Could not reset your password. Check the code or contact your administrator."));
    } finally {
      setBusy(false);
    }
  };

  const title =
    verifying ? "Verify your email" : mode === "signin" ? "Sign in to IssuDesk" : mode === "signup" ? "Create your account" : "Reset your password";
  const lead =
    verifying ? `Enter the code sent to ${email}.` : mode === "signin"
      ? "Welcome back. Enter your details to open the workspace."
      : mode === "signup"
        ? "You join as a reporter. An admin can change your role later."
        : resetFor
          ? `Choose a new password for ${email}.`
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
        <form className="auth-card" onSubmit={submit}>
          {mode !== "signin" && (
            <button type="button" className="auth-back" onClick={() => go("signin")}>
              <ArrowLeft size={14} /> Back to sign in
            </button>
          )}
          <h1>{title}</h1>
          <p className="auth-lead">{lead}</p>

          {!verifying && mode === "signup" && (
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
          {!verifying && !(mode === "reset" && resetFor) && (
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
          {(verifying || mode === "reset" && resetFor) && (
            <label className="auth-field">
              <span>Verification code</span>
              <input autoComplete="one-time-code" required value={code} onChange={(event) => setCode(event.target.value)} />
            </label>
          )}
          {!verifying && (mode !== "reset" || resetFor) && (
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
          {!verifying && mode === "signin" && (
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
            {verifying ? "Verify email" : mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : resetFor
                  ? "Save new password"
                  : "Continue"}
          </button>
          {!verifying && mode === "signin" && (
            <p className="auth-switch">
              New to IssuDesk?{" "}
              <button type="button" className="auth-link" onClick={() => go("signup")}>
                Create an account
              </button>
            </p>
          )}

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
  onSave: (user: User) => Promise<unknown>;
}) {
  const [name, setName] = useState(user.name);
  const [team, setTeam] = useState(user.team);
  const changePassword = useAction(api.users.changePassword);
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
    try {
      if (current || next) {
        if (next.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters.`, "next");
        await changePassword({ current, next });
      }
      await onSave(updated);
    } catch (error) {
      return fail(errorText(error), "current");
    }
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
