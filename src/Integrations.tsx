import { useState, type FormEvent } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { INTAKE_PATH, normalizeApiUrl, normalizeCode } from "../shared/coreBanking";
import { normalizeAppUrl } from "../shared/cuAccess";
import { EmptyState } from "./App";
import { errorText } from "./backend";
import { CircleAlert, Copy, Eye, Landmark, Pencil, Plus, Power, RotateCcw, X } from "./icons";
import { toast } from "./ui";

type CreditUnion = {
  code: string;
  name: string;
  tenant?: string;
  apiUrl?: string;
  appUrl?: string;
  active: boolean;
  keyVersion: number;
  createdAt: number;
  lastSeenAt?: number;
  tickets: number;
};
type Shown = { code: string; name: string; secret: string; keyVersion: number };

const heardFrom = (at?: number) =>
  at
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(at))
    : "Never";

const intakeAddress = () => {
  const site = import.meta.env.VITE_CONVEX_SITE_URL;
  return site ? `${site.replace(/\/$/, "")}${INTAKE_PATH}` : "";
};

function copy(text: string, label: string) {
  navigator.clipboard.writeText(text).then(
    () => toast(`${label} copied`),
    () => toast(`Could not copy the ${label.toLowerCase()}`, "error"),
  );
}

function CreditUnionModal({
  current,
  onClose,
}: {
  current: CreditUnion | null;
  onClose: () => void;
}) {
  const save = useMutation(api.coreBanking.save);
  const [code, setCode] = useState(current?.code ?? "");
  const [name, setName] = useState(current?.name ?? "");
  const [tenant, setTenant] = useState(current?.tenant ?? "");
  const [apiUrl, setApiUrl] = useState(current?.apiUrl ?? "");
  const [appUrl, setAppUrl] = useState(current?.appUrl ?? "");
  const [active, setActive] = useState(current?.active ?? true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const address = normalizeApiUrl(apiUrl);
  const application = normalizeAppUrl(appUrl);
  const problem =
    code.trim() && !normalizeCode(code)
      ? "The CU code can hold letters, numbers, dots, dashes and underscores (up to 32 characters)."
      : tenant.trim() && !/^[A-Za-z0-9._-]{1,100}$/.test(tenant.trim())
        ? "The tenant name can hold letters, numbers, dots, dashes and underscores only."
        : !address.ok
          ? address.error
          : !application.ok
            ? application.error
            : "";
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (problem || busy) return;
    setBusy(true);
    setError("");
    try {
      await save({ code, name, tenant, apiUrl, appUrl, active, create: !current });
      toast(current ? "Credit union saved" : "Credit union added");
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <form className="invite-modal" onSubmit={submit}>
        <header>
          <div>
            <span>CORE BANKING</span>
            <h2>{current ? `Edit ${current.code}` : "Add a credit union"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="field-pair">
          <label>
            CU code
            <input
              required
              autoFocus={!current}
              disabled={!!current}
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="CU0123"
              maxLength={32}
            />
          </label>
          <label>
            Tenant name (optional)
            <input
              value={tenant}
              onChange={(event) => setTenant(event.target.value)}
              placeholder="example-cu"
              maxLength={100}
            />
          </label>
        </div>
        <label>
          Credit union name
          <input
            required
            autoFocus={!!current}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Example Credit Union"
            maxLength={120}
          />
        </label>
        <label>
          API address (optional)
          <input
            value={apiUrl}
            onChange={(event) => setApiUrl(event.target.value)}
            placeholder="https://api.example-cu.org"
            maxLength={300}
            inputMode="url"
          />
        </label>
        <label>
          Application address (optional)
          <input
            value={appUrl}
            onChange={(event) => setAppUrl(event.target.value)}
            placeholder="https://app.example-cu.org"
            maxLength={300}
            inputMode="url"
          />
          <small>Where support opens this credit union's own application from the console.</small>
        </label>
        <label className="check-line">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Active
          <span className="muted-inline">Tickets from a credit union that is off are refused</span>
        </label>
        <p className={`modal-note${problem ? " warn" : ""}`}>
          {problem && <CircleAlert size={13} />}
          {problem ||
            (current
              ? "The CU code cannot be changed: the secret and ticket references are built from it."
              : "Ticket status changes are sent back to the API address. Leave it empty to send nothing back.")}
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
          <button className="button button-primary" disabled={!!problem || busy}>
            {current ? "Save" : "Add credit union"}
          </button>
        </footer>
      </form>
    </div>
  );
}

function SecretModal({ shown, onClose }: { shown: Shown; onClose: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="invite-modal">
        <header>
          <div>
            <span>CORE BANKING</span>
            <h2>
              Secret for {shown.name} ({shown.code})
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          ISSUEDESK_SECRET (version {shown.keyVersion})
          <span className="secret-field">
            <input
              readOnly
              value={shown.secret}
              onFocus={(event) => event.target.select()}
              aria-label="Secret"
            />
            <button type="button" className="button" onClick={() => copy(shown.secret, "Secret")}>
              <Copy size={15} /> Copy
            </button>
          </span>
        </label>
        <p className="modal-note">
          Put this in that credit union's server settings only. It is hidden again when you close
          this window, and each time it is shown is written to the audit log.
        </p>
        <footer>
          <button type="button" className="button button-primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}

export function IntegrationsSettings() {
  const data = useQuery(api.coreBanking.list, {});
  const save = useMutation(api.coreBanking.save);
  const rotate = useMutation(api.coreBanking.rotate);
  const reveal = useAction(api.coreBanking.reveal);
  const [editing, setEditing] = useState<CreditUnion | "new" | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const address = intakeAddress();
  const rows: CreditUnion[] = data?.creditUnions ?? [];
  const show = async (row: CreditUnion) => {
    try {
      setShown({ code: row.code, name: row.name, ...(await reveal({ code: row.code })) });
    } catch (failure) {
      toast(errorText(failure), "error");
    }
  };
  const rotateSecret = async (row: CreditUnion) => {
    if (
      !window.confirm(
        `Replace the secret for ${row.name} (${row.code})? Its core banking server stops sending tickets until the new secret is entered there.`,
      )
    )
      return;
    try {
      await rotate({ code: row.code });
      toast("Secret replaced");
      await show(row);
    } catch (failure) {
      toast(errorText(failure), "error");
    }
  };
  const toggle = async (row: CreditUnion) => {
    if (row.active && !window.confirm(`Stop accepting tickets from ${row.name} (${row.code})?`))
      return;
    try {
      await save({
        code: row.code,
        name: row.name,
        tenant: row.tenant,
        apiUrl: row.apiUrl,
        appUrl: row.appUrl,
        active: !row.active,
        create: false,
      });
      toast(row.active ? "Credit union switched off" : "Credit union switched on");
    } catch (failure) {
      toast(errorText(failure), "error");
    }
  };
  return (
    <>
      <div className="filterbar">
        <button className="button" onClick={() => setEditing("new")}>
          <Plus size={15} /> Add credit union
        </button>
        <span className="result-count">
          {rows.length} {rows.length === 1 ? "credit union" : "credit unions"}
        </span>
      </div>
      {data && !data.configured && (
        <div className="callout integration-callout">
          <CircleAlert size={16} />
          <p>
            The server is not set up to accept tickets from core banking. Set{" "}
            <code>CORE_BANKING_MASTER_SECRET</code> (32 characters or more) on the Convex
            deployment. Until then every request is refused and no secret can be shown.
          </p>
        </div>
      )}
      {data && data.configured && !data.linksReady && (
        <div className="callout integration-callout">
          <CircleAlert size={16} />
          <p>
            <code>SITE_URL</code> is not an https address on the Convex deployment, so tickets are
            sent back to core banking without a link.
          </p>
        </div>
      )}
      <div className="table-wrap">
        <table className="data-table settings-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>CU code</th>
              <th>Name</th>
              <th>API address</th>
              <th>Status</th>
              <th>Last heard from</th>
              <th>Tickets</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.code} className={row.active ? "" : "member-deactivated-row"}>
                <td className="col-num">{index + 1}</td>
                <td className="mono-id">{row.code}</td>
                <td>{row.name}</td>
                <td className="muted-cell">{row.apiUrl ?? "Not set"}</td>
                <td>
                  <span className={`member-status ${row.active ? "active" : ""}`}>
                    <i />
                    {row.active ? "Active" : "Off"}
                  </span>
                </td>
                <td className="muted-cell">{heardFrom(row.lastSeenAt)}</td>
                <td className="muted-cell">{row.tickets}</td>
                <td className="col-actions">
                  <button
                    className="icon-button"
                    title="Edit"
                    aria-label={`Edit ${row.code}`}
                    onClick={() => setEditing(row)}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon-button"
                    title="Show secret"
                    aria-label={`Show the secret for ${row.code}`}
                    disabled={!data?.configured}
                    onClick={() => void show(row)}
                  >
                    <Eye size={15} />
                  </button>
                  <button
                    className="icon-button"
                    title="Rotate: replace the secret"
                    aria-label={`Replace the secret for ${row.code}`}
                    disabled={!data?.configured}
                    onClick={() => void rotateSecret(row)}
                  >
                    <RotateCcw size={15} />
                  </button>
                  <button
                    className="icon-button"
                    title={row.active ? "Switch off" : "Switch on"}
                    aria-label={`${row.active ? "Switch off" : "Switch on"} ${row.code}`}
                    onClick={() => void toggle(row)}
                  >
                    <Power size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && rows.length === 0 && (
          <EmptyState
            title="No credit unions yet"
            text="Add each credit union whose core banking system sends its errors here as tickets."
            icon={Landmark}
          />
        )}
      </div>
      <section className="integration-setup">
        <h3>What to enter in core banking</h3>
        <p>
          Each credit union's core banking server needs three settings. Tickets then arrive here on
          their own, and status changes go back to the API address recorded above.
        </p>
        <dl>
          <div>
            <dt>
              <code>ISSUEDESK_URL</code>
            </dt>
            <dd>
              {address ? (
                <>
                  <code>{address}</code>
                  <button
                    className="icon-button"
                    title="Copy the intake address"
                    aria-label="Copy the intake address"
                    onClick={() => copy(address, "Intake address")}
                  >
                    <Copy size={14} />
                  </button>
                </>
              ) : (
                <>
                  The intake address: this deployment's HTTP actions address followed by{" "}
                  <code>{INTAKE_PATH}</code>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>
              <code>ISSUEDESK_SECRET</code>
            </dt>
            <dd>That credit union's secret. Use Show secret on its row.</dd>
          </div>
          <div>
            <dt>CU code</dt>
            <dd>
              Entered in core banking's own settings screen. It must match the code in this table.
            </dd>
          </div>
        </dl>
      </section>
      {editing && (
        <CreditUnionModal
          current={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {shown && <SecretModal shown={shown} onClose={() => setShown(null)} />}
    </>
  );
}
