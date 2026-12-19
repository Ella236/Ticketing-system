// Shared interaction pieces: the custom dropdown, toasts, and the small motion
// helpers (confetti, shake, dissolve, skeletons). Nothing here imports from the
// app, so any screen can use it.
import {
  type CSSProperties,
  Children,
  Fragment,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Check, ChevronDown, Info, Plus, X } from "lucide-react";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ───────────────────────── Dropdown ─────────────────────────
type Option = { value: string; label: string; disabled: boolean; group?: string };
type SelectEvent = { target: { value: string }; currentTarget: { value: string } };
type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value" | "defaultValue"> & {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectEvent) => void;
};

const textOf = (node: ReactNode): string =>
  node === null || node === undefined || typeof node === "boolean"
    ? ""
    : Array.isArray(node)
      ? node.map(textOf).join("")
      : isValidElement(node)
        ? textOf((node as ReactElement<{ children?: ReactNode }>).props.children)
        : String(node);

function readOptions(children: ReactNode, out: Option[], group?: string) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const element = child as ReactElement<{
      children?: ReactNode;
      value?: string | number;
      label?: string;
      disabled?: boolean;
    }>;
    if (element.type === Fragment) readOptions(element.props.children, out, group);
    else if (element.type === "optgroup") readOptions(element.props.children, out, element.props.label);
    else if (element.type === "option") {
      const label = textOf(element.props.children);
      out.push({
        value: element.props.value !== undefined ? String(element.props.value) : label,
        label,
        disabled: Boolean(element.props.disabled),
        group,
      });
    }
  });
}

// A drop-in replacement for <select>: it takes <option> children and calls
// onChange with an event-shaped object, so call sites read the same as before.
export function Select({
  value,
  defaultValue,
  onChange,
  children,
  className,
  disabled,
  id,
  title,
  "aria-label": ariaLabel,
}: SelectProps) {
  const options: Option[] = [];
  readOptions(children, options);
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const current = value !== undefined ? String(value) : inner;
  const selected = options.find((option) => option.value === current) ?? options[0];
  // An empty-valued option that is currently shown is a prompt ("Assign to…"),
  // not a choice, so it stays out of the list.
  const listed = options.filter((option) => !(option.value === "" && option === selected));

  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [active, setActive] = useState(0);
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0, up: false, maxHeight: 280 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();

  const show = () => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect || disabled || !listed.length) return;
    const wanted = Math.min(listed.length * 32 + 10, 280);
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const up = below < wanted && above > below;
    setBox({
      left: rect.left,
      top: up ? rect.top - 4 : rect.bottom + 4,
      width: rect.width,
      height: rect.height,
      up,
      maxHeight: Math.max(120, Math.min(280, up ? above : below)),
    });
    setActive(Math.max(0, listed.findIndex((option) => option === selected)));
    setClosing(false);
    setOpen(true);
  };
  const hide = () => {
    if (!open || closing) return;
    if (reducedMotion()) return setOpen(false);
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 110);
  };
  const choose = (option: Option) => {
    if (option.disabled) return;
    if (value === undefined) setInner(option.value);
    if (option.value !== current) onChange?.({ target: { value: option.value }, currentTarget: { value: option.value } });
    hide();
  };

  // Keep the menu inside the viewport once its real width is known.
  useLayoutEffect(() => {
    const element = menu.current;
    if (!open || !element) return;
    const overflow = element.getBoundingClientRect().right - (window.innerWidth - 8);
    if (overflow > 0) element.style.left = `${Math.max(8, box.left - overflow)}px`;
    element.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, box.left]);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      const target = event.target as Node;
      if (menu.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
      setClosing(false);
    };
    const close = () => {
      setOpen(false);
      setClosing(false);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", away, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  useEffect(() => {
    if (open) menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const move = (from: number, step: number) => {
    let index = from;
    for (let tries = 0; tries < listed.length; tries++) {
      index = (index + step + listed.length) % listed.length;
      if (!listed[index].disabled) return index;
    }
    return from;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const key = event.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide();
    } else if (key === "Tab") hide();
    else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      setActive(move(active, key === "ArrowDown" ? 1 : -1));
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      setActive(key === "Home" ? move(-1, 1) : move(listed.length, -1));
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (listed[active]) choose(listed[active]);
    } else if (key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 600 ? "" : typed.current.text) + key.toLowerCase(), at: now };
      const match = listed.findIndex(
        (option) => !option.disabled && option.label.toLowerCase().startsWith(typed.current.text),
      );
      if (match >= 0) setActive(match);
    }
  };

  return (
    <>
      <button
        type="button"
        ref={trigger}
        id={id}
        title={title}
        className={`dd-trigger${open && !closing ? " open" : ""}${className ? ` ${className}` : ""}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && listed[active] ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onKeyDown}
      >
        <span className="dd-value">{selected?.label ?? ""}</span>
        <ChevronDown className="dd-chevron" size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className={`dd-menu${box.up ? " up" : ""}${closing ? " closing" : ""}`}
            style={
              {
                left: box.left,
                [box.up ? "bottom" : "top"]: box.up ? window.innerHeight - box.top : box.top,
                minWidth: Math.max(box.width, 160),
                maxHeight: box.maxHeight,
                "--dd-w": `${box.width}px`,
                "--dd-h": `${box.height}px`,
              } as CSSProperties
            }
          >
            {listed.map((option, index) => (
              <Fragment key={`${option.value}-${index}`}>
                {option.group && option.group !== listed[index - 1]?.group && (
                  <div className="dd-group">{option.group}</div>
                )}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option === selected}
                  aria-disabled={option.disabled || undefined}
                  data-active={index === active}
                  className="dd-option"
                  style={{ "--i": Math.min(index, 8) } as CSSProperties}
                  onPointerMove={() => !option.disabled && setActive(index)}
                  onClick={() => choose(option)}
                >
                  <span>{option.label}</span>
                  {option === selected && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                </div>
              </Fragment>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

// ───────────────────────── Toasts ─────────────────────────
type Tone = "success" | "error" | "info";
type ToastItem = { id: number; text: string; tone: Tone; leaving: boolean };
let toasts: ToastItem[] = [];
let nextToast = 1;
const listeners = new Set<() => void>();
const publish = (next: ToastItem[]) => {
  toasts = next;
  listeners.forEach((listener) => listener());
};
const dismiss = (id: number) => {
  publish(toasts.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
  window.setTimeout(() => publish(toasts.filter((item) => item.id !== id)), 220);
};
export function toast(text: string, tone: Tone = "success") {
  const id = nextToast++;
  publish([...toasts.slice(-2), { id, text, tone, leaving: false }]);
  window.setTimeout(() => dismiss(id), 3400);
}

export function SuccessCheck({ size = 18 }: { size?: number }) {
  return (
    <svg className="success-check" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" />
      <path d="M6.2 10.4l2.6 2.6 5-5.4" />
    </svg>
  );
}

// Mount once. Shows toasts and installs the two document-wide behaviours:
// remembering where the pointer last was (confetti starts there) and shaking
// any field the browser reports as invalid when a form is submitted.
export function UiRuntime() {
  const items = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toasts,
  );
  useEffect(() => {
    const track = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    const invalid = (event: Event) => shake(event.target as Element);
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("invalid", invalid, true);
    return () => {
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("invalid", invalid, true);
    };
  }, []);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {items.map((item) => (
        <div className={`toast toast-${item.tone}${item.leaving ? " leaving" : ""}`} key={item.id}>
          {item.tone === "success" ? (
            <SuccessCheck />
          ) : item.tone === "error" ? (
            <AlertCircle size={17} strokeWidth={1.75} />
          ) : (
            <Info size={17} strokeWidth={1.75} />
          )}
          <span>{item.text}</span>
          <button className="icon-button" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ───────────────────────── Motion helpers ─────────────────────────
const pointer = { x: 0, y: 0 };

// A short burst from where the user last clicked.
export function confetti() {
  if (reducedMotion() || typeof document === "undefined") return;
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden", "true");
  const x = pointer.x || window.innerWidth / 2;
  const y = pointer.y || window.innerHeight / 3;
  const colors = ["var(--accent)", "var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--amber)"];
  document.body.appendChild(layer);
  let longest = 0;
  for (let index = 0; index < 34; index++) {
    const piece = document.createElement("i");
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const speed = 70 + Math.random() * 130;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;
    const duration = 750 + Math.random() * 500;
    longest = Math.max(longest, duration);
    piece.style.left = `${x}px`;
    piece.style.top = `${y}px`;
    piece.style.background = colors[index % colors.length];
    if (index % 3 === 0) piece.style.borderRadius = "50%";
    layer.appendChild(piece);
    piece.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.4)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 360}deg) scale(1)`, opacity: 1, offset: 0.35 },
        {
          transform: `translate(${dx * 1.25}px, ${dy + 150 + Math.random() * 80}px) rotate(${Math.random() * 720}deg) scale(0.9)`,
          opacity: 0,
        },
      ],
      { duration, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "forwards" },
    );
  }
  window.setTimeout(() => layer.remove(), longest + 60);
}

export function shake(element: Element | null | undefined) {
  if (!element) return;
  element.classList.remove("shake");
  void (element as HTMLElement).offsetWidth;
  element.classList.add("shake");
  element.addEventListener("animationend", () => element.classList.remove("shake"), { once: true });
}

// Blurs the typed text away, then empties the field.
export function dissolveClear(input: HTMLInputElement | null | undefined, clear: () => void) {
  if (!input || !input.value || reducedMotion()) return clear();
  input.classList.add("dissolving");
  window.setTimeout(() => {
    clear();
    input.classList.remove("dissolving");
    input.focus();
  }, 190);
}

export function IconSwap({ swapKey, children }: { swapKey: string; children: ReactNode }) {
  return (
    <span className="icon-swap" key={swapKey}>
      {children}
    </span>
  );
}

// True for a moment after `key` changes, so a view can show its skeleton.
export function useLoading(key: string, ms = 380) {
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(key), ms);
    return () => window.clearTimeout(timer);
  }, [key, ms]);
  return ready !== key;
}
export function Skeleton({ width, height = 12 }: { width?: number | string; height?: number | string }) {
  return <span className="skeleton" style={{ width, height }} aria-hidden="true" />;
}

// ───────────────────────── Quick actions ─────────────────────────
// A plus button whose actions bud out of it. The blobs sit in a filtered layer
// so they merge while moving; the real buttons sit on top, unfiltered.
export function QuickActions({
  actions,
}: {
  actions: { label: string; icon: ReactNode; onClick: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: globalThis.KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const offset = (index: number) => ({ "--y": `${-(index + 1) * 50}px`, "--i": index }) as CSSProperties;
  return (
    <div className={`quick${open ? " open" : ""}`} ref={root}>
      <svg width="0" height="0" aria-hidden="true">
        <defs>
          <filter id="quick-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
          </filter>
        </defs>
      </svg>
      <div className="quick-goo" aria-hidden="true">
        {actions.map((action, index) => (
          <i key={action.label} style={offset(index)} />
        ))}
        <i className="quick-base" />
      </div>
      {actions.map((action, index) => (
        <button
          key={action.label}
          className="quick-item"
          style={offset(index)}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          onClick={() => {
            setOpen(false);
            action.onClick();
          }}
        >
          {action.icon}
          <span>{action.label}</span>
        </button>
      ))}
      <button
        className="quick-main"
        aria-label={open ? "Close quick actions" : "Quick actions"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Plus size={20} strokeWidth={1.75} />
      </button>
    </div>
  );
}
