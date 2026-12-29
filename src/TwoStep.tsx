import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "../convex/_generated/api";
import { CODE_DIGITS } from "../shared/twoStep";
import { AuthFrame } from "./Auth";
import { errorText } from "./backend";
import { AlertCircle, ArrowRight, Copy, Download, LoaderCircle, LogOut, ShieldCheck, X } from "./icons";
import { toast } from "./ui";

type Setup = { key: string; uri: string };
type Answer<T> = ({ ok: true } & T) | { ok: false; message: string };

// Runs one step at a time and keeps what went wrong. Returns null when it did.
function useStep() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async <T,>(task: () => Promise<Answer<T>>) => {
    if (busy) return null;
    setBusy(true);
    setError("");
    try {
      const answer = await task();
      if (answer.ok) return answer;
      setError(answer.message);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
    return null;
  };
  return { error, setError, busy, run };
}

function CodeField({
  code,
  onChange,
  recovery = false,
  action,
}: {
  code: string;
  onChange: (value: string) => void;
  recovery?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="auth-field">
      <label htmlFor="two-step-code">{recovery ? "Recovery code" : "Six-digit code"}</label>
      <div className="auth-control two-step-code">
        <ShieldCheck className="auth-field-icon" size={17} aria-hidden="true" />
        <input
          key={recovery ? "recovery" : "code"}
          id="two-step-code"
          name="code"
          type="text"
          required
          autoFocus
          inputMode={recovery ? "text" : "numeric"}
          autoComplete={recovery ? "off" : "one-time-code"}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          placeholder={recovery ? "XXXX-XXXX-XXXX" : "0".repeat(CODE_DIGITS)}
          value={code}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      {action}
    </div>
  );
}

function ErrorText({ children }: { children: string }) {
  return children ? (
    <p className="auth-error auth-feedback" role="alert">
      <AlertCircle size={17} aria-hidden="true" /> {children}
    </p>
  ) : null;
}

function SetupKey({ setup }: { setup: Setup }) {
  return (
    <div className="two-step-setup">
      {/* Always dark on white: many phones cannot read it the other way round. */}
      <QRCodeSVG className="two-step-qr" value={setup.uri} size={168} marginSize={2} title="Picture to scan with your authenticator app" />
      <div>
        <p>No camera? Type this key into the app instead:</p>
        <code>{setup.key.replace(/(.{4})(?=.)/g, "$1 ")}</code>
        {/* Small screens only: nobody can scan the phone they are holding. */}
        <a className="two-step-link" href={setup.uri}>Open it in the app on this phone</a>
      </div>
    </div>
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast("Recovery codes copied"),
      () => toast("Could not copy the recovery codes", "error"),
    );
  const save = () => {
    const url = URL.createObjectURL(new Blob([`IssuDesk recovery codes. Each one works once.\n\n${text}\n`], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "issudesk-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="two-step-recovery">
      <ol>
        {codes.map((code) => (
          <li key={code}><code>{code}</code></li>
        ))}
      </ol>
      <div>
        <button type="button" className="button" onClick={copy}><Copy size={15} /> Copy</button>
        <button type="button" className="button" onClick={save}><Download size={15} /> Download</button>
      </div>
    </div>
  );
}

function Submit({ busy, children, pending }: { busy: boolean; children: string; pending: string }) {
  return (
    <button className="button button-primary auth-submit" type="submit" disabled={busy}>
      {busy ? pending : children}
      {busy ? <LoaderCircle className="auth-spinner" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
    </button>
  );
}

// Shown after the password until the session has entered a code. `onHold` keeps
// it on screen while the recovery codes of a new setup are being read.
export function TwoStepScreen({
  state,
  ready,
  onHold,
  onSignOut,
}: {
  state: "setup" | "code" | "passed";
  ready: boolean;
  onHold: (hold: boolean) => void;
  onSignOut: () => void;
}) {
  const begin = useMutation(api.twoStep.begin);
  const confirm = useMutation(api.twoStep.confirm);
  const enter = useMutation(api.twoStep.enter);
  const { error, setError, busy, run } = useStep();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // The field is closed while a code is checked, which takes the cursor away.
  useEffect(() => {
    if (!busy && error) form.current?.querySelector("input")?.focus();
  }, [busy, error]);

  useEffect(() => {
    if (!ready || state !== "setup") return;
    let here = true;
    begin({}).then(
      (answer) => here && (answer.ok ? setSetup(answer) : setError(answer.message)),
      (cause) => here && setError(errorText(cause)),
    );
    return () => {
      here = false;
    };
  }, [ready, state, begin, setError]);

  // "passed" is only ever seen here while a new setup is being finished.
  const settingUp = state !== "code";
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!settingUp) {
      if (!(await run(() => enter({ code })))) setCode("");
      return;
    }
    onHold(true);
    const answer = await run(() => confirm({ code }));
    if (answer) setCodes(answer.recovery);
    else onHold(false);
    setCode("");
  };

  const copy = codes
    ? { title: "Save your recovery codes", text: "Each code signs you in once if you lose your phone. Keep them somewhere safe, away from your password. They are not shown again." }
    : settingUp
      ? { title: "Set up two-step sign-in", text: "From now on, signing in needs your password and a code from your phone. Scan the picture with an authenticator app such as Google Authenticator or Microsoft Authenticator, then enter the code it shows." }
      : recovery
        ? { title: "Use a recovery code", text: "Enter one of the codes you saved when you set up two-step sign-in. Each works once." }
        : { title: "Enter your code", text: "Open your authenticator app and enter the code it shows for IssuDesk." };

  return (
    <AuthFrame>
      <form
        className="auth-card"
        ref={form}
        aria-labelledby="auth-title"
        aria-busy={busy}
        onSubmit={codes ? (event) => { event.preventDefault(); onHold(false); } : submit}
      >
        <header className="auth-heading">
          <span className="auth-step-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
          <h1 id="auth-title">{copy.title}</h1>
          <p className="auth-lead">{copy.text}</p>
        </header>
        {!ready ? (
          <ErrorText>Two-step sign-in is not set up on the server. Contact your workspace administrator.</ErrorText>
        ) : codes ? (
          <>
            <RecoveryCodes codes={codes} />
            <Submit busy={false} pending="">I have saved them</Submit>
          </>
        ) : (
          <>
            {settingUp && setup && <SetupKey setup={setup} />}
            <fieldset className="auth-fields" disabled={busy || (settingUp && !setup)}>
              <CodeField
                code={code}
                onChange={setCode}
                recovery={recovery}
                action={!settingUp && (
                  <button
                    type="button"
                    className="auth-link auth-field-action"
                    onClick={() => { setRecovery(!recovery); setCode(""); setError(""); }}
                  >
                    {recovery ? "Use the app instead" : "Lost your phone?"}
                  </button>
                )}
              />
            </fieldset>
            <ErrorText>{error}</ErrorText>
            <Submit busy={busy} pending="Checking…">{settingUp ? "Turn on and continue" : "Continue"}</Submit>
          </>
        )}
        {!codes && (
          <p className="auth-switch">
            <button type="button" className="auth-link" onClick={onSignOut} disabled={busy}>
              <LogOut size={15} aria-hidden="true" /> Sign out
            </button>
          </p>
        )}
      </form>
    </AuthFrame>
  );
}

// A new phone or new recovery codes, from My profile. Both ask for a code first.
export type TwoStepChange = "phone" | "codes";
export function TwoStepModal({ change, onClose }: { change: TwoStepChange; onClose: () => void }) {
  const begin = useMutation(api.twoStep.begin);
  const confirm = useMutation(api.twoStep.confirm);
  const renew = useMutation(api.twoStep.renewRecovery);
  const { error, busy, run } = useStep();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (codes) return onClose();
    if (change === "phone" && !setup) {
      const answer = await run(() => begin({ code }));
      if (answer) setSetup(answer);
    } else {
      const answer = await run<{ recovery: string[] }>(() => (setup ? confirm({ code }) : renew({ code })));
      if (answer) setCodes(answer.recovery);
    }
    setCode("");
    form.current?.querySelector("input")?.focus();
  };
  const text = codes
    ? "Each code signs you in once if you lose your phone. The old ones no longer work. These are not shown again."
    : setup
      ? "Scan this with the authenticator app on the new phone, then enter the code it shows. The old phone works until you do."
      : "Enter a code from your authenticator app, or a recovery code, to continue.";
  return (
    <div className="modal-backdrop">
      <form className="invite-modal two-step-modal" ref={form} onSubmit={submit} aria-busy={busy}>
        <header>
          <div>
            <span>TWO-STEP SIGN-IN</span>
            <h2>{codes ? "Save your recovery codes" : change === "phone" ? "Use a new phone" : "Make new recovery codes"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="two-step-body">
          <p>{text}</p>
          {codes ? (
            <RecoveryCodes codes={codes} />
          ) : (
            <>
              {setup && <SetupKey setup={setup} />}
              <label>
                {setup ? "Code from the new phone" : "Code"}
                <input
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
            </>
          )}
          {error && (
            <p className="auth-error" role="alert">
              <AlertCircle size={14} strokeWidth={1.75} /> {error}
            </p>
          )}
        </div>
        <footer>
          {!codes && <button type="button" className="button" onClick={onClose}>Cancel</button>}
          <button className="button button-primary" disabled={busy}>
            {codes ? "I have saved them" : busy ? "Checking…" : "Continue"}
          </button>
        </footer>
      </form>
    </div>
  );
}

export function TwoStepSettings({ onChange }: { onChange: (change: TwoStepChange) => void }) {
  const status = useQuery(api.twoStep.status, {});
  if (status?.state !== "passed" || !status.since) return null;
  const left = status.recoveryLeft ?? 0;
  return (
    <div className="field-block">
      <div className="field-head">
        <span>Two-step sign-in</span>
        <span className="muted-inline">
          On since {new Date(status.since).toLocaleDateString("en-GB")} · {left} recovery code{left === 1 ? "" : "s"} left
        </span>
      </div>
      <div className="two-step-actions">
        <button type="button" className="button" onClick={() => onChange("phone")}>Use a new phone</button>
        <button type="button" className="button" onClick={() => onChange("codes")}>Make new recovery codes</button>
      </div>
    </div>
  );
}
