import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useAction } from "convex/react";
import { api } from "../convex/_generated/api";
import { errorText, setRememberSession } from "./backend";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Keyboard,
  LifeBuoy,
  LoaderCircle,
  Lock,
  LogOut,
  ShieldCheck,
  Settings as SettingsIcon,
  Ticket as TicketIcon,
  UserRound,
  X,
} from "./icons";
import { Avatar, type User } from "./App";
import { TwoStepModal, TwoStepSettings, type TwoStepChange } from "./TwoStep";
import { Select, shake, toast } from "./ui";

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
type AuthStep = "signin" | "signup" | "reset-email" | "reset-password" | "verify-email";

const authCopy = {
  signin: {
    title: "Sign in to IssuDesk",
    description: "Use your work email to access your workspace.",
    submit: "Sign in",
    pending: "Signing in…",
    error: "Check your email and password and try again.",
    icon: Lock,
  },
  signup: {
    title: "Create your account",
    description: "Use the work email associated with your workspace.",
    submit: "Create account",
    pending: "Creating account…",
    error: "Could not create your account. Try signing in or ask your workspace admin for access.",
    icon: UserRound,
  },
  "reset-email": {
    title: "Reset your password",
    description: "Enter the email address you use for IssuDesk.",
    submit: "Send reset code",
    pending: "Sending code…",
    error: "Could not send a reset code. Check your email or contact your workspace admin.",
    icon: AtSign,
  },
  "reset-password": {
    title: "Choose a new password",
    description: "Enter the reset code sent to",
    submit: "Save new password",
    pending: "Saving password…",
    error: "Could not reset your password. Check your code and try again.",
    icon: Lock,
  },
  "verify-email": {
    title: "Verify your email",
    description: "Enter the verification code sent to",
    submit: "Verify email",
    pending: "Verifying email…",
    error: "Could not verify your email. Check your code and try again.",
    icon: ShieldCheck,
  },
} as const;

function AuthBrand({ className = "" }: { className?: string }) {
  return (
    <div className={`auth-brand ${className}`}>
      <span className="brand-mark" aria-hidden="true" />
      IssuDesk
    </div>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  isNew,
  action,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew: boolean;
  action?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-field">
      <label htmlFor="auth-password">{label}</label>
      <div className="auth-control auth-password">
        <Lock className="auth-field-icon" size={17} aria-hidden="true" />
        <input
          id="auth-password"
          name="password"
          type={visible ? "text" : "password"}
          required
          minLength={isNew ? MIN_PASSWORD : undefined}
          maxLength={isNew ? 128 : undefined}
          autoComplete={isNew ? "new-password" : "current-password"}
          aria-describedby={isNew ? "auth-password-hint" : undefined}
          placeholder={isNew ? "Choose a password" : "Enter your password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="auth-password-toggle"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {action}
      {isNew && <small id="auth-password-hint">Use 8–128 characters.</small>}
    </div>
  );
}

// The page around every sign-in form.
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-screen">
      <aside className="auth-panel">
        <AuthBrand />
        <h2>Tickets, incidents <span>and on-call</span></h2>
        <img
          className="auth-art"
          src={`${import.meta.env.BASE_URL}issudesk-sign-in.webp`}
          alt=""
          width={900}
          height={900}
          fetchPriority="high"
        />
      </aside>

      <main className="auth-access">
        <AuthBrand className="auth-mobile-brand" />
        <div className="auth-access-center">
          {children}
        </div>

        <footer className="auth-help">
          <LifeBuoy size={17} aria-hidden="true" />
          <p><strong>Need help?</strong> Contact your workspace admin.</p>
        </footer>
      </main>
    </div>
  );
}

export function AuthScreen() {
  const { signIn } = useAuthActions();
  const [invitedEmail] = useState(() => new URLSearchParams(window.location.search).get("invite"));
  const [step, setStep] = useState<AuthStep>(invitedEmail ? "signup" : "signin");
  const [verificationSource, setVerificationSource] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(invitedEmail ?? "");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    form.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [step]);

  const go = (next: AuthStep) => {
    setStep(next);
    setError("");
    setPassword("");
    setCode("");
  };

  const copy = authCopy[step];
  const StepIcon = copy.icon;
  const needsCode = step === "reset-password" || step === "verify-email";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    const address = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanCode = code.trim();
    if (step === "signup" && cleanName.length < 2) {
      setError("Enter your full name.");
      form.current?.querySelector<HTMLInputElement>("#auth-name")?.focus();
      return;
    }
    if (needsCode && !cleanCode) {
      setError("Enter the code from your email.");
      form.current?.querySelector<HTMLInputElement>("#auth-code")?.focus();
      return;
    }

    setBusy(true);
    let signingIn = false;
    try {
      if (step === "signin" || step === "signup") {
        setRememberSession(step === "signup" || remember);
        ({ signingIn } = await signIn("password", {
          flow: step === "signin" ? "signIn" : "signUp",
          email: address,
          password,
          ...(step === "signup" ? { name: cleanName } : {}),
        }));
        if (!signingIn) {
          setVerificationSource(step);
          setEmail(address);
          go("verify-email");
        }
      } else if (step === "reset-email") {
        await signIn("password", { flow: "reset", email: address });
        setEmail(address);
        go("reset-password");
      } else {
        if (step === "reset-password") setRememberSession(true);
        ({ signingIn } = await signIn("password", step === "verify-email"
          ? { flow: "email-verification", email: address, code: cleanCode }
          : { flow: "reset-verification", email: address, code: cleanCode, newPassword: password }));
        if (!signingIn) setError(copy.error);
      }
    } catch (cause) {
      setError(errorText(cause, copy.error));
    } finally {
      if (!signingIn) setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <form className="auth-card" ref={form} onSubmit={submit} aria-labelledby="auth-title" aria-busy={busy}>
        {step !== "signin" && (
          <button type="button" className="auth-back" onClick={() => go("signin")} disabled={busy}>
            <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
          </button>
        )}

        <header className="auth-heading">
          <span className="auth-step-icon"><StepIcon size={23} aria-hidden="true" /></span>
          <h1 id="auth-title">{copy.title}</h1>
          <p className="auth-lead">
            {copy.description}
            {needsCode && <> <strong>{email}</strong>.</>}
          </p>
        </header>

        <fieldset className="auth-fields" disabled={busy}>
          {step === "signup" && (
            <div className="auth-field">
              <label htmlFor="auth-name">Full name</label>
              <div className="auth-control">
                <UserRound className="auth-field-icon" size={17} aria-hidden="true" />
                <input
                  id="auth-name"
                  name="name"
                  required
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Your full name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
            </div>
          )}

          {!needsCode && (
            <div className="auth-field">
              <label htmlFor="auth-email">Work email</label>
              <div className="auth-control">
                <AtSign className="auth-field-icon" size={17} aria-hidden="true" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete={step === "signin" ? "username" : "email"}
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@company.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            </div>
          )}

          {needsCode && (
            <div className="auth-field">
              <label htmlFor="auth-code">Verification code</label>
              <div className="auth-control">
                <ShieldCheck className="auth-field-icon" size={17} aria-hidden="true" />
                <input
                  id="auth-code"
                  name="code"
                  type="text"
                  required
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Enter your code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </div>
              <button
                type="button"
                className="auth-link auth-field-action"
                onClick={() => go(step === "verify-email" ? verificationSource : "reset-email")}
              >
                Change email
              </button>
            </div>
          )}

          {(step === "signin" || step === "signup" || step === "reset-password") && (
            <PasswordField
              key={step}
              label={step === "signin" ? "Password" : step === "signup" ? "Create a password" : "New password"}
              value={password}
              onChange={setPassword}
              isNew={step !== "signin"}
              action={step === "signin" && (
                <button type="button" className="auth-link auth-field-action" onClick={() => go("reset-email")}>
                  Forgot password?
                </button>
              )}
            />
          )}

          {step === "signin" && (
            <label className="auth-check">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              Keep me signed in
            </label>
          )}
        </fieldset>

        {error && (
          <p className="auth-error auth-feedback" role="alert">
            <AlertCircle size={17} aria-hidden="true" /> {error}
          </p>
        )}

        <button className="button button-primary auth-submit" type="submit" disabled={busy}>
          {busy ? copy.pending : copy.submit}
          {busy ? <LoaderCircle className="auth-spinner" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
        </button>

        {step === "signin" && (
          <p className="auth-switch">
            New to IssuDesk?{" "}
            <button type="button" className="auth-link" onClick={() => go("signup")} disabled={busy}>
              Create an account
            </button>
          </p>
        )}
      </form>
    </AuthFrame>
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
  const [change, setChange] = useState<TwoStepChange | null>(null);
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
  // In place of this form, which keeps what was typed until it comes back.
  if (change) return <TwoStepModal change={change} onClose={() => setChange(null)} />;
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
        <TwoStepSettings onChange={setChange} />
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
