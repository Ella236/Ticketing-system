// What the console's fix forms show for what was read from a credit union, and
// the request they send back. No network here.

import type { FixField, FixForm } from "./cuForms";

export type Draft = Record<string, string | boolean>;

export const fieldKey = (field: FixField) =>
  field.under ? `${field.under}.${field.name}` : field.name;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readValue = (read: unknown, field: FixField): unknown => {
  const from = field.under ? (isObject(read) ? read[field.under] : undefined) : read;
  return isObject(from) ? from[field.name] : undefined;
};

const shownValue = (field: FixField, value: unknown): string | boolean => {
  if (field.kind === "flag") return value === true;
  if (value === null || value === undefined) return "";
  if (field.kind === "list") return Array.isArray(value) ? value.join("\n") : "";
  return String(value);
};

// What a form shows for what was read.
export function draftOf(form: FixForm, read: unknown): Draft {
  const draft: Draft = {};
  for (const field of form.fields) draft[fieldKey(field)] = shownValue(field, readValue(read, field));
  return draft;
}

// Fields the credit union's database has no column for: shown, never sent.
export function unavailableOf(read: unknown): Set<string> {
  const list = isObject(read) ? read.unavailable_fields : undefined;
  return new Set(Array.isArray(list) ? list.filter((item) => typeof item === "string") : []);
}

type Parsed = { ok: true; value: unknown; empty: boolean } | { ok: false; problem: string };

function parse(field: FixField, shown: string | boolean | undefined): Parsed {
  if (field.kind === "flag") return { ok: true, value: shown === true, empty: false };
  const text = typeof shown === "string" ? shown.trim() : "";
  if (field.kind === "list") {
    const items = text
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
    return { ok: true, value: items, empty: false };
  }
  if (!text) return { ok: true, value: null, empty: true };
  if (field.kind === "whole") {
    if (!/^-?\d{1,15}$/.test(text))
      return { ok: false, problem: `${field.label} must be a whole number.` };
    return { ok: true, value: Number(text), empty: false };
  }
  if (field.kind === "decimal") {
    const plain = text.replace(/,/g, "");
    if (!/^-?\d{1,15}(\.\d{1,8})?$/.test(plain))
      return { ok: false, problem: `${field.label} must be a number.` };
    // Sent as text, the way the server gives it, so no digit is lost on the way.
    return { ok: true, value: plain, empty: false };
  }
  if (field.kind === "choice" && !field.choices?.includes(text))
    return { ok: false, problem: `${field.label} is not one of the choices.` };
  if (field.max && text.length > field.max)
    return { ok: false, problem: `${field.label} can hold ${field.max} characters at most.` };
  return { ok: true, value: text, empty: false };
}

export type FixRequest =
  | { ok: true; body: Record<string, unknown>; changed: string[] }
  | { ok: false; problem: string };

// The request a form sends, or what stops it. `changed` names what differs
// from what was read, for the line written in the record of the change.
export function requestOf(form: FixForm, read: unknown, draft: Draft): FixRequest {
  const before = draftOf(form, read);
  const unavailable = unavailableOf(read);
  const body: Record<string, unknown> = {};
  const changed: string[] = [];
  for (const name of form.carries) if (isObject(read) && name in read) body[name] = read[name];
  for (const field of form.fields) {
    if (!field.under && unavailable.has(field.name)) continue;
    const key = fieldKey(field);
    const differs = draft[key] !== before[key];
    const parsed = parse(field, draft[key]);
    if (!parsed.ok) return parsed;
    if (parsed.empty && field.required) return { ok: false, problem: `${field.label} is needed.` };
    if (differs) changed.push(field.label);
    if (form.send === "changed" && !differs) continue;
    // Nothing typed where nothing is required: null where the server takes one
    // (it clears the value), else left out so the server keeps its own.
    if (parsed.empty && !field.nullable) continue;
    if (field.under) {
      const inner = isObject(body[field.under]) ? (body[field.under] as Record<string, unknown>) : {};
      inner[field.name] = parsed.value;
      body[field.under] = inner;
    } else body[field.name] = parsed.value;
  }
  if (!changed.length) return { ok: false, problem: "Nothing was changed." };
  return { ok: true, body, changed };
}

// The address of a form's save, for the thing that was picked.
export const fixPath = (form: FixForm, key?: string) =>
  form.path.replace("{key}", encodeURIComponent(key ?? ""));

// The line kept in the ticket and the audit log.
export function fixTitle(form: FixForm, key: string | undefined, changed: string[]) {
  const what = form.group === "Products" ? form.title.replace(/s$/, "") : `${form.title} settings`;
  const named = key ? `${what} ${key}` : what;
  const list = changed.length > 4 ? `${changed.slice(0, 4).join(", ")} and ${changed.length - 4} more` : changed.join(", ");
  return `${named}: ${list}`.slice(0, 160);
}

// A key no request has used before, so a repeated click cannot post twice.
export const requestKey = (bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(16))) =>
  `issuedesk-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
