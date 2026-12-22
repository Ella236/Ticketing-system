import { sameValue } from "../shared/equality";
import { ConvexError, type Value } from "convex/values";
import { toast } from "./ui";

export function errorText(error: unknown, fallback = "Something went wrong. Please try again.") {
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : fallback;
}

export function runTask<T>(task: Promise<T>) {
  void task.catch((error) => toast(errorText(error), "error"));
}

export function diff(before: object, after: object, exclude: string[] = []) {
  const previous = before as Record<string, Value | undefined>;
  const next = after as Record<string, Value | undefined>;
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  const changed = [...keys].filter(
    (key) => !exclude.includes(key) && !sameValue(previous[key] ?? null, next[key] ?? null),
  );
  return {
    before: Object.fromEntries(changed.map((key) => [key, previous[key] ?? null])),
    after: Object.fromEntries(changed.map((key) => [key, next[key] ?? null])),
  };
}

export function fileEndpoint(params: Record<string, string>) {
  const site = import.meta.env.VITE_CONVEX_SITE_URL;
  if (!site) throw new Error("Missing VITE_CONVEX_SITE_URL");
  return `${site.replace(/\/$/, "")}/files?${new URLSearchParams(params)}`;
}

export function setRememberSession(remember: boolean) {
  sessionStorage.setItem("issudesk-remember-session", String(remember));
}

export const authStorage = {
  getItem(key: string) {
    return sessionStorage.getItem(key) ?? localStorage.getItem(key);
  },
  setItem(key: string, value: string) {
    if (sessionStorage.getItem("issudesk-remember-session") === "false") {
      localStorage.removeItem(key);
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
      localStorage.setItem(key, value);
    }
  },
  removeItem(key: string) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};
