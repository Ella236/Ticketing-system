// Server monitoring, incidents and on-call. There is no agent or backend in this
// app, so host metrics are generated deterministically in the browser and every
// screen that shows them is labelled as simulated.
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BellRing,
  Check,
  CircleCheck,
  CircleDot,
  Clock3,
  Cpu,
  FlaskConical,
  HardDrive,
  ChevronDown,
  ChevronUp,
  Globe,
  HeartPulse,
  Pause,
  Pencil,
  Play,
  CalendarDays,
  LifeBuoy,
  LineChart as LineChartIcon,
  MemoryStick,
  Plus,
  Power,
  Route,
  Server as ServerIcon,
  Table as TableIcon,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Avatar, EmptyState, StatStrip, Tabs, USERS } from "./App";
import { IconSwap, Select, Skeleton, confetti, shake, toast, useLoading } from "./ui";

// ───────────────────────── Model ─────────────────────────
type ServerState = "online" | "stale" | "offline";
type Metric = "cpu" | "memory" | "disk";
export type MonServer = {
  id: string;
  name: string;
  os: string;
  arch: string;
  agent: string;
  group: string;
  cores: number;
  memGb: number;
  diskGb: number;
  base: Record<Metric, number>;
  seed: number;
  policyId: string;
  state: ServerState;
  downSince?: number;
  bootAt?: number;
};
type Cadence = "daily" | "weekly" | "monthly" | "custom";
type Rotation = {
  id: string;
  name: string;
  timezone: string;
  participants: string[];
  cadence: Cadence;
  customDays: number;
  startsAt: number;
  atOnce: number;
  restrict: { from: string; to: string } | null;
};
type Override = { id: string; userId: string; from: number; to: number };
type Healthcheck = {
  id: string;
  name: string;
  periodMin: number;
  graceMin: number;
  token: string;
  createdAt: number;
  lastPingAt?: number;
  auto: boolean;
  paused: boolean;
  policyId: string;
  pings: { at: number; source: "Manual" | "Simulated" }[];
};
type CheckStatus = "new" | "up" | "late" | "down" | "paused";
type AlertRule = {
  id: string;
  serverId: string; // a server id, or "all"
  metric: Metric;
  threshold: number;
  minutes: number;
  enabled: boolean;
};
type Channel = "In-app" | "Email" | "SMS" | "Phone call" | "Chat";
type PolicyStep = { id: string; afterMin: number; channel: Channel; target: string };
type Policy = { id: string; name: string; steps: PolicyStep[] };
export type Incident = {
  id: string;
  key: string;
  serverId: string;
  policyId?: string;
  kind: "offline" | "threshold" | "healthcheck";
  title: string;
  detail: string;
  openedAt: number;
  status: "open" | "acknowledged" | "resolved";
  acknowledgedAt?: number;
  resolvedAt?: number;
  ticketId?: string;
  events: { at: number; text: string }[];
};
type MonState = {
  servers: MonServer[];
  rules: AlertRule[];
  policies: Policy[];
  incidents: Incident[];
  rotations: Rotation[];
  overrides?: Override[];
  checks: Healthcheck[];
};

const CHANNELS: Channel[] = ["In-app", "Email", "SMS", "Phone call", "Chat"];
const METRIC_LABEL: Record<Metric, string> = { cpu: "CPU", memory: "Memory", disk: "Disk" };
const STATE_LABEL: Record<ServerState, string> = {
  online: "Online",
  stale: "Stale",
  offline: "Offline",
};
const OFFLINE_AFTER_S = 90;
const MIN = 60000;
const DAY = 86400000;
const WEEK = 7 * DAY;
// A Monday, so rotation weeks hand over on Mondays.
const ROTATION_ANCHOR = new Date("2026-01-05T00:00:00").getTime();

const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const newToken = () => `hc_${Math.random().toString(36).slice(2, 10)}`;
const seedState = (): MonState => {
  const t = Date.now();
  const check = (
    id: string,
    name: string,
    periodMin: number,
    graceMin: number,
    lastPingAt: number,
    auto: boolean,
    policyId: string,
  ): Healthcheck => ({
    id,
    name,
    periodMin,
    graceMin,
    token: `hc_${id}${String(periodMin).padStart(5, "0")}`,
    createdAt: lastPingAt - 3 * periodMin * MIN,
    lastPingAt,
    auto,
    paused: false,
    policyId,
    pings: [0, 1, 2].map((back) => ({
      at: lastPingAt - back * periodMin * MIN,
      source: "Simulated" as const,
    })),
  });
  const server = (
    id: string,
    name: string,
    group: string,
    cores: number,
    memGb: number,
    diskGb: number,
    base: [number, number, number],
    seed: number,
    policyId = "p1",
    os = "Ubuntu 24.04",
  ): MonServer => ({
    id,
    name,
    os,
    arch: "linux/amd64",
    agent: "1.4.2",
    group,
    cores,
    memGb,
    diskGb,
    base: { cpu: base[0], memory: base[1], disk: base[2] },
    seed,
    policyId,
    state: "online",
  });
  return {
    servers: [
      server("s1", "web-01", "Web", 4, 8, 80, [28, 52, 41], 11),
      server("s2", "web-02", "Web", 4, 8, 80, [24, 49, 39], 23),
      server("s3", "api-01", "API", 8, 16, 160, [46, 68, 55], 37),
      server("s4", "core-db-01", "Database", 16, 64, 500, [38, 74, 71], 41),
      server("s5", "core-db-02", "Database", 16, 64, 500, [21, 70, 69], 53),
      { ...server("s6", "batch-01", "Jobs", 8, 32, 250, [72, 58, 88], 67, "p2"), agent: "1.3.9" },
      {
        ...server("s7", "batch-02", "Jobs", 8, 32, 250, [35, 44, 47], 71, "p2"),
        state: "offline",
        downSince: t - 4 * MIN,
      },
      { ...server("s8", "cache-01", "API", 4, 16, 40, [12, 81, 22], 83), state: "stale" },
      server("s9", "sms-gw-01", "Messaging", 2, 4, 40, [18, 43, 33], 97, "p2", "Debian 12"),
    ],
    rules: [
      { id: "r1", serverId: "all", metric: "disk", threshold: 85, minutes: 10, enabled: true },
      { id: "r2", serverId: "all", metric: "memory", threshold: 92, minutes: 5, enabled: true },
      { id: "r3", serverId: "s3", metric: "cpu", threshold: 90, minutes: 5, enabled: true },
    ],
    policies: [
      {
        id: "p1",
        name: "Production",
        steps: [
          { id: "e1", afterMin: 0, channel: "In-app", target: "primary" },
          { id: "e2", afterMin: 5, channel: "SMS", target: "primary" },
          { id: "e3", afterMin: 15, channel: "Phone call", target: "secondary" },
        ],
      },
      {
        id: "p2",
        name: "Background jobs",
        steps: [
          { id: "e4", afterMin: 0, channel: "In-app", target: "primary" },
          { id: "e5", afterMin: 30, channel: "Email", target: "everyone" },
        ],
      },
    ],
    incidents: [
      {
        id: "INC-002",
        key: "offline:s7",
        serverId: "s7",
        kind: "offline",
        title: "batch-02 is offline",
        detail: `No metrics received for more than ${OFFLINE_AFTER_S} seconds.`,
        openedAt: t - 4 * MIN + OFFLINE_AFTER_S * 1000,
        status: "open",
        events: [],
      },
      {
        id: "INC-001",
        key: "threshold:r2:s8",
        serverId: "s8",
        kind: "threshold",
        title: "cache-01 memory above 92%",
        detail: "Memory stayed above 92% for 5 minutes.",
        openedAt: t - 2 * 86400000 - 38 * MIN,
        status: "resolved",
        acknowledgedAt: t - 2 * 86400000 - 34 * MIN,
        resolvedAt: t - 2 * 86400000,
        events: [
          { at: t - 2 * 86400000 - 34 * MIN, text: "Acknowledged by Sarah Chen" },
          { at: t - 2 * 86400000, text: "Recovered: memory back under 92%" },
        ],
      },
    ],
    rotations: [
      {
        id: "o1",
        name: "Primary support",
        timezone: LOCAL_ZONE,
        participants: ["u2", "u3", "u4", "u6"],
        cadence: "weekly",
        customDays: 3,
        startsAt: ROTATION_ANCHOR + 9 * 3600000,
        atOnce: 1,
        restrict: null,
      },
    ],
    checks: [
      check("h1", "Nightly ledger backup", 1440, 60, t - 6 * 3600000, true, "p1"),
      check("h2", "SMS queue drain", 5, 2, t - 2 * MIN, true, "p2"),
      check("h3", "Month-end statements", 43200, 720, t - 12 * DAY, false, "p2"),
      check("h4", "Interest accrual job", 60, 10, t - 95 * MIN, false, "p1"),
    ],
  };
};

// ───────────────────────── Simulated metrics ─────────────────────────
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const hash = (seed: number, n: number) => {
  const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// Value noise in 0..1 that changes smoothly every `cell` minutes.
const noise = (seed: number, minute: number, cell: number) => {
  const p = minute / cell;
  const i = Math.floor(p);
  const f = p - i;
  const s = f * f * (3 - 2 * f);
  return hash(seed, i) * (1 - s) + hash(seed, i + 1) * s;
};
type Sample = {
  cpuUser: number;
  cpuSys: number;
  cpu: number;
  memGb: number;
  memory: number;
  load1: number;
  load5: number;
  load15: number;
  read: number;
  write: number;
  down: number;
  up: number;
  disk: number;
};
function sample(server: MonServer, minute: number): Sample {
  const { seed, base } = server;
  const day = 0.5 + 0.5 * Math.sin(((minute % 1440) / 1440) * Math.PI * 2 - 2.2 + seed);
  const cpuAt = (cell: number) =>
    clamp(base.cpu + 16 * (day - 0.5) + 22 * (noise(seed, minute, cell) - 0.5), 1, 99);
  const cpu = clamp(cpuAt(6) + 8 * (hash(seed + 5, minute) - 0.5), 1, 99);
  const memory = clamp(
    base.memory + 5 * (day - 0.5) + 6 * (noise(seed + 1, minute, 180) - 0.5),
    3,
    99,
  );
  const disk = clamp(base.disk + 3 * (noise(seed + 2, minute, 2880) - 0.5), 1, 99.5);
  const io = noise(seed + 3, minute, 9) ** 3;
  const net = 4 + 38 * day + 22 * noise(seed + 4, minute, 11);
  return {
    cpu,
    cpuUser: cpu * 0.74,
    cpuSys: cpu * 0.26,
    memory,
    memGb: (memory / 100) * server.memGb,
    load1: (cpu / 100) * server.cores * 1.08,
    load5: (cpuAt(25) / 100) * server.cores * 1.04,
    load15: (cpuAt(70) / 100) * server.cores,
    read: 1 + 46 * io,
    write: 0.6 + 28 * noise(seed + 6, minute, 13) ** 2,
    down: net,
    up: net * (0.28 + 0.2 * noise(seed + 7, minute, 30)),
    disk,
  };
}

type RangeId = "1h" | "6h" | "24h" | "7d";
const RANGES: Record<RangeId, { points: number; step: number }> = {
  "1h": { points: 60, step: 1 },
  "6h": { points: 72, step: 5 },
  "24h": { points: 96, step: 15 },
  "7d": { points: 84, step: 120 },
};
// The last minute the server reported, as minutes since the epoch.
const lastMinute = (server: MonServer, now: number) =>
  Math.floor((server.state === "offline" && server.downSince ? server.downSince : now) / MIN);
const latest = (server: MonServer, now: number) => sample(server, lastMinute(server, now));
const lastSeenMs = (server: MonServer, now: number) =>
  server.state === "offline" && server.downSince
    ? now - server.downSince
    : server.state === "stale"
      ? 70000 + (now % 15000)
      : now % 30000;

const ruleApplies = (rule: AlertRule, server: MonServer) =>
  rule.enabled && (rule.serverId === "all" || rule.serverId === server.id);
function ruleFiring(rule: AlertRule, server: MonServer, now: number) {
  if (!ruleApplies(rule, server) || server.state === "offline") return false;
  const end = Math.floor(now / MIN);
  for (let k = 0; k < rule.minutes; k++)
    if (sample(server, end - k)[rule.metric] <= rule.threshold) return false;
  return true;
}

// ───────────────────────── Formatting ─────────────────────────
const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
};
const clock = (ms: number, withDay: boolean) =>
  new Date(ms).toLocaleString(
    undefined,
    withDay
      ? { weekday: "short", hour: "2-digit", minute: "2-digit" }
      : { hour: "2-digit", minute: "2-digit" },
  );
const dateTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const userName = (id?: string) => USERS.find((user) => user.id === id)?.name ?? "No one";

const toMinutes = (clockText: string) => {
  const [hours, minutes] = clockText.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};
// Minutes past midnight at `at`, read in the rotation's own time zone.
const zoneFormats = new Map<string, Intl.DateTimeFormat>();
const zoneMinutes = (at: number, timeZone: string) => {
  try {
    let format = zoneFormats.get(timeZone);
    if (!format) {
      format = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      zoneFormats.set(timeZone, format);
    }
    const text = format.format(at);
    return toMinutes(text) % 1440;
  } catch {
    const date = new Date(at);
    return date.getHours() * 60 + date.getMinutes();
  }
};
function rotationActive(rotation: Rotation, at: number) {
  if (at < rotation.startsAt || !rotation.participants.length) return false;
  if (!rotation.restrict) return true;
  const minute = zoneMinutes(at, rotation.timezone);
  const from = toMinutes(rotation.restrict.from);
  const to = toMinutes(rotation.restrict.to);
  if (from === to) return true;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}
const cadenceDays = (rotation: Rotation) =>
  rotation.cadence === "daily" ? 1 : rotation.cadence === "weekly" ? 7 : Math.max(1, rotation.customDays);
const monthsAfter = (startsAt: number, months: number) => {
  const date = new Date(startsAt);
  date.setMonth(date.getMonth() + months);
  return date.getTime();
};
function shiftIndex(rotation: Rotation, at: number) {
  if (at <= rotation.startsAt) return 0;
  if (rotation.cadence !== "monthly")
    return Math.floor((at - rotation.startsAt) / (cadenceDays(rotation) * DAY));
  const start = new Date(rotation.startsAt);
  const date = new Date(at);
  let months =
    (date.getFullYear() - start.getFullYear()) * 12 + date.getMonth() - start.getMonth();
  if (monthsAfter(rotation.startsAt, months) > at) months--;
  return Math.max(0, months);
}
const nextHandoff = (rotation: Rotation, at: number) =>
  at < rotation.startsAt
    ? rotation.startsAt
    : rotation.cadence === "monthly"
      ? monthsAfter(rotation.startsAt, shiftIndex(rotation, at) + 1)
      : rotation.startsAt + (shiftIndex(rotation, at) + 1) * cadenceDays(rotation) * DAY;
function peopleOn(rotation: Rotation, at: number) {
  const count = rotation.participants.length;
  if (!count) return [];
  const index = shiftIndex(rotation, at);
  return Array.from(
    { length: Math.min(Math.max(1, rotation.atOnce), count) },
    (_, offset) => rotation.participants[(index + offset) % count],
  );
}
function onCallAt(rotations: Rotation[], at: number, overrides: Override[] = []) {
  const base = rotationDuty(rotations, at);
  const cover = overrides.find((item) => at >= item.from && at < item.to);
  if (!cover) return base;
  return {
    primary: cover.userId as string | undefined,
    secondary: base.primary && base.primary !== cover.userId ? base.primary : base.secondary,
  };
}
function rotationDuty(rotations: Rotation[], at: number) {
  const active = rotations.filter((rotation) => rotationActive(rotation, at));
  const people: string[] = [];
  for (const rotation of active)
    for (const id of peopleOn(rotation, at)) if (!people.includes(id)) people.push(id);
  let secondary: string | undefined = people[1];
  const first = active[0];
  if (!secondary && first && first.participants.length > 1)
    secondary = first.participants[(shiftIndex(first, at) + 1) % first.participants.length];
  return { primary: people[0] as string | undefined, secondary };
}
const targetLabel = (target: string) =>
  target === "primary"
    ? "Primary on-call"
    : target === "secondary"
      ? "Secondary on-call"
      : target === "everyone"
        ? "Everyone in the rotations"
        : userName(target);
function targetPeople(target: string, rotations: Rotation[], at: number, overrides: Override[] = []) {
  const duty = onCallAt(rotations, at, overrides);
  if (target === "primary") return userName(duty.primary);
  if (target === "secondary") return userName(duty.secondary);
  if (target === "everyone") return "everyone in the rotations";
  return userName(target);
}

// ───────────────────────── Healthchecks ─────────────────────────
function checkStatus(check: Healthcheck, now: number): CheckStatus {
  if (check.paused) return "paused";
  const limit = (check.periodMin + check.graceMin) * MIN;
  if (!check.lastPingAt) return now - check.createdAt > limit ? "down" : "new";
  const age = now - check.lastPingAt;
  return age <= check.periodMin * MIN ? "up" : age <= limit ? "late" : "down";
}
const CHECK_LABEL: Record<CheckStatus, string> = {
  new: "Waiting for first ping",
  up: "Up",
  late: "Late",
  down: "Down",
  paused: "Paused",
};
const periodText = (minutes: number) =>
  minutes % 1440 === 0
    ? `${minutes / 1440} ${minutes === 1440 ? "day" : "days"}`
    : minutes % 60 === 0
      ? `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`
      : `${minutes} min`;

// ───────────────────────── Store ─────────────────────────
const STORE_KEY = "issudesk-monitoring";
export function useMonitoring(onNotify: (title: string, body: string) => void) {
  const [state, setState] = useState<MonState>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
      return saved?.servers ? { ...seedState(), ...saved } : seedState();
    } catch {
      return seedState();
    }
  });
  useEffect(() => localStorage.setItem(STORE_KEY, JSON.stringify(state)), [state]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  const notify = useRef(onNotify);
  notify.current = onNotify;

  // Open an incident for each alert rule that starts firing, and close it when
  // the metric recovers. Offline incidents are opened by setServerState.
  const pendingKeys = useRef(new Set<string>());
  useEffect(() => {
    const opened: Incident[] = [];
    const recovered: string[] = [];
    let count = state.incidents.length;
    for (const server of state.servers)
      for (const rule of state.rules) {
        const key = `threshold:${rule.id}:${server.id}`;
        const active = state.incidents.find((item) => item.key === key && item.status !== "resolved");
        const firing = ruleFiring(rule, server, now);
        if (active) pendingKeys.current.delete(key);
        if (firing && !active && !pendingKeys.current.has(key)) {
          pendingKeys.current.add(key);
          opened.push({
            id: `INC-${String(++count).padStart(3, "0")}`,
            key,
            serverId: server.id,
            kind: "threshold",
            title: `${server.name} ${METRIC_LABEL[rule.metric].toLowerCase()} above ${rule.threshold}%`,
            detail: `${METRIC_LABEL[rule.metric]} stayed above ${rule.threshold}% for ${rule.minutes} minutes.`,
            openedAt: now,
            status: "open",
            events: [],
          });
        } else if (!firing && active) recovered.push(active.id);
      }
    const pinged: string[] = [];
    for (const check of state.checks) {
      const due =
        check.auto &&
        !check.paused &&
        now - (check.lastPingAt ?? check.createdAt) >= check.periodMin * MIN;
      if (due) pinged.push(check.id);
      const key = `check:${check.id}`;
      const active = state.incidents.find((item) => item.key === key && item.status !== "resolved");
      const down = !due && checkStatus(check, now) === "down";
      if (active) pendingKeys.current.delete(key);
      if (down && !active && !pendingKeys.current.has(key)) {
        pendingKeys.current.add(key);
        opened.push({
          id: `INC-${String(++count).padStart(3, "0")}`,
          key,
          serverId: "",
          policyId: check.policyId,
          kind: "healthcheck",
          title: `${check.name} missed its check-in`,
          detail: `No ping within ${periodText(check.periodMin)} plus ${periodText(check.graceMin)} of grace.`,
          openedAt: now,
          status: "open",
          events: [],
        });
      } else if (!down && active) recovered.push(active.id);
    }
    if (!opened.length && !recovered.length && !pinged.length) return;
    for (const incident of opened) notify.current(`Alert opened · ${incident.title}`, incident.detail);
    setState((current) => ({
      ...current,
      checks: current.checks.map((check) =>
        pinged.includes(check.id)
          ? {
              ...check,
              lastPingAt: now,
              pings: [{ at: now, source: "Simulated" as const }, ...check.pings].slice(0, 30),
            }
          : check,
      ),
      incidents: [
        ...opened,
        ...current.incidents.map((item) =>
          recovered.includes(item.id)
            ? {
                ...item,
                status: "resolved" as const,
                resolvedAt: now,
                events: [
                  ...item.events,
                  {
                    at: now,
                    text:
                      item.kind === "healthcheck"
                        ? "Recovered: a ping arrived"
                        : "Recovered: back under the threshold",
                  },
                ],
              }
            : item,
        ),
      ],
    }));
  }, [now, state.rules, state.servers, state.incidents, state.checks]);

  const patch = (change: (current: MonState) => MonState) => setState(change);
  const setServerState = (id: string, next: ServerState) => {
    const at = Date.now();
    const server = state.servers.find((item) => item.id === id);
    if (!server || server.state === next) return;
    if (next === "offline")
      notify.current(
        `Outage opened · ${server.name} is offline`,
        `No metrics for ${OFFLINE_AFTER_S} seconds. The escalation policy has paged on-call.`,
      );
    patch((current) => {
      const key = `offline:${id}`;
      let incidents = current.incidents;
      if (next === "offline")
        incidents = [
          {
            id: `INC-${String(incidents.length + 1).padStart(3, "0")}`,
            key,
            serverId: id,
            kind: "offline",
            title: `${server.name} is offline`,
            detail: `No metrics received for more than ${OFFLINE_AFTER_S} seconds.`,
            openedAt: at,
            status: "open",
            events: [],
          },
          ...incidents,
        ];
      else
        incidents = incidents.map((item) =>
          item.key === key && item.status !== "resolved"
            ? {
                ...item,
                status: "resolved" as const,
                resolvedAt: at,
                events: [...item.events, { at, text: "Recovered: metrics are arriving again" }],
              }
            : item,
        );
      return {
        ...current,
        incidents,
        servers: current.servers.map((item) =>
          item.id === id
            ? {
                ...item,
                state: next,
                downSince: next === "offline" ? at - OFFLINE_AFTER_S * 1000 : undefined,
              }
            : item,
        ),
      };
    });
  };
  const updateIncident = (id: string, change: (incident: Incident) => Incident) =>
    patch((current) => ({
      ...current,
      incidents: current.incidents.map((item) => (item.id === id ? change(item) : item)),
    }));
  const openIncidents = state.incidents.filter((item) => item.status !== "resolved");
  return { state, now, patch, setServerState, updateIncident, openIncidents };
}
export type Monitoring = ReturnType<typeof useMonitoring>;

// ───────────────────────── Small pieces ─────────────────────────
function StateBadge({ state }: { state: ServerState }) {
  const Icon = state === "online" ? CircleCheck : state === "stale" ? Clock3 : AlertCircle;
  return (
    <span className={`mon-state mon-${state}`}>
      <Icon size={13} strokeWidth={2} />
      {STATE_LABEL[state]}
    </span>
  );
}
function Meter({ value, muted }: { value: number; muted?: boolean }) {
  return (
    <span className={`meter ${muted ? "muted" : ""}`}>
      <span className="meter-track">
        <i style={{ width: `${clamp(value, 0, 100)}%` }} />
      </span>
      {Math.round(value)}%
    </span>
  );
}
function DemoNote() {
  return (
    <span className="demo-note" title="No agent is installed. These metrics are generated in your browser.">
      <FlaskConical size={13} /> Simulated metrics
    </span>
  );
}

// ───────────────────────── Line chart ─────────────────────────
type ChartSeries = { name: string; values: (number | null)[] };
const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const lead = value / power;
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
};
function MetricChart({
  title,
  unit,
  series,
  times,
  max,
  withDay,
}: {
  title: string;
  unit: string;
  series: ChartSeries[];
  times: number[];
  max?: number;
  withDay: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(480);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const height = 150;
  const pad = { left: 40, right: 8, top: 8, bottom: 22 };
  const count = times.length;
  const peak = Math.max(0, ...series.flatMap((item) => item.values.map((value) => value ?? 0)));
  const top = max ?? niceMax(peak * 1.1);
  const x = (index: number) =>
    pad.left + (index / Math.max(1, count - 1)) * (width - pad.left - pad.right);
  const y = (value: number) => pad.top + (1 - value / top) * (height - pad.top - pad.bottom);
  const fmt = (value: number) =>
    `${value >= 100 ? Math.round(value) : value >= 10 ? value.toFixed(1) : value.toFixed(2)}${unit}`;
  const tick = (value: number) =>
    `${Number(value.toFixed(value < 10 ? 1 : 0))}${unit.startsWith(" ") ? "" : unit}`;
  const path = (values: (number | null)[]) => {
    let out = "";
    let pen = false;
    values.forEach((value, index) => {
      if (value === null) {
        pen = false;
        return;
      }
      out += `${pen ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`;
      pen = true;
    });
    return out;
  };
  const lastIndex = (values: (number | null)[]) => {
    for (let index = values.length - 1; index >= 0; index--) if (values[index] !== null) return index;
    return -1;
  };
  const xTicks = [0, Math.round((count - 1) / 3), Math.round(((count - 1) * 2) / 3), count - 1];
  const shown = hover ?? null;
  return (
    <figure className="chart-card">
      <figcaption>
        <span className="chart-title">
          {title}
          {unit.startsWith(" ") && <small>{unit.trim()}</small>}
        </span>
        <span className="chart-legend">
          {series.map((item, index) => {
            const at = lastIndex(item.values);
            return (
              <span key={item.name}>
                <i className={`swatch series-${index + 1}`} />
                {series.length > 1 && item.name}
                <b>{at >= 0 ? fmt(item.values[at] as number) : "No data"}</b>
              </span>
            );
          })}
        </span>
      </figcaption>
      <div
        className="chart-plot"
        ref={box}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - rect.left - pad.left) / (rect.width - pad.left - pad.right);
          setHover(clamp(Math.round(ratio * (count - 1)), 0, count - 1));
        }}
        onMouseLeave={() => setHover(null)}
      >
        <svg width={width} height={height} role="img" aria-label={`${title} over time`}>
          {[0, 0.5, 1].map((part) => (
            <g key={part}>
              <line
                className="chart-rule"
                x1={pad.left}
                x2={width - pad.right}
                y1={y(top * part)}
                y2={y(top * part)}
              />
              <text className="chart-tick" x={pad.left - 8} y={y(top * part) + 4} textAnchor="end">
                {tick(top * part)}
              </text>
            </g>
          ))}
          {xTicks.map((index, position) => (
            <text
              key={position}
              className="chart-tick"
              x={x(index)}
              y={height - 5}
              textAnchor={position === 0 ? "start" : position === 3 ? "end" : "middle"}
            >
              {clock(times[index], withDay)}
            </text>
          ))}
          {series.length === 1 && lastIndex(series[0].values) > 0 && (
            <path
              className="chart-area series-1"
              d={`${path(series[0].values)}L${x(lastIndex(series[0].values)).toFixed(1)},${y(0)}L${x(
                series[0].values.findIndex((value) => value !== null),
              ).toFixed(1)},${y(0)}Z`}
            />
          )}
          {series.map((item, index) => (
            <path key={item.name} className={`chart-line series-${index + 1}`} d={path(item.values)} />
          ))}
          {shown !== null && (
            <>
              <line
                className="chart-cross"
                x1={x(shown)}
                x2={x(shown)}
                y1={pad.top}
                y2={height - pad.bottom}
              />
              {series.map((item, index) =>
                item.values[shown] === null ? null : (
                  <circle
                    key={item.name}
                    className={`chart-dot series-${index + 1}`}
                    cx={x(shown)}
                    cy={y(item.values[shown] as number)}
                    r={4}
                  />
                ),
              )}
            </>
          )}
        </svg>
        {shown !== null && (
          <div
            className="chart-tip"
            style={{ left: clamp(x(shown), 80, width - 80), top: pad.top }}
          >
            <span>{clock(times[shown], true)}</span>
            {series.map((item, index) => (
              <div key={item.name}>
                <i className={`swatch series-${index + 1}`} />
                {item.name}
                <b>{item.values[shown] === null ? "No data" : fmt(item.values[shown] as number)}</b>
              </div>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}

// ───────────────────────── Servers ─────────────────────────
type ServerTab = "All" | "Online" | "Stale" | "Offline";

export function ServersPage({
  monitoring,
  canEdit,
  query,
  onOpenIncidents,
}: {
  monitoring: Monitoring;
  canEdit: boolean;
  query: string;
  onOpenIncidents: () => void;
}) {
  const { state, now, patch } = monitoring;
  const [tab, setTab] = useState<ServerTab>("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const open = state.servers.find((server) => server.id === openId);
  if (open)
    return (
      <ServerDetail
        key={open.id}
        server={open}
        monitoring={monitoring}
        canEdit={canEdit}
        onBack={() => setOpenId(null)}
        onOpenIncidents={onOpenIncidents}
      />
    );

  const counts = {
    All: state.servers.length,
    Online: state.servers.filter((server) => server.state === "online").length,
    Stale: state.servers.filter((server) => server.state === "stale").length,
    Offline: state.servers.filter((server) => server.state === "offline").length,
  };
  const shown = state.servers.filter(
    (server) =>
      (tab === "All" || STATE_LABEL[server.state] === tab) &&
      `${server.name} ${server.group} ${server.os}`.toLowerCase().includes(query.toLowerCase()),
  );
  const reporting = state.servers.filter((server) => server.state !== "offline");
  const average = (metric: Metric) =>
    reporting.length
      ? Math.round(
          reporting.reduce((sum, server) => sum + latest(server, now)[metric], 0) / reporting.length,
        )
      : 0;
  const firingFor = (server: MonServer) =>
    state.rules.filter((rule) => ruleFiring(rule, server, now)).length;
  return (
    <div className="page servers-page">
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={setTab}
          items={(["All", "Online", "Stale", "Offline"] as const).map((id) => ({
            id,
            label: id,
            count: counts[id],
            danger: id === "Offline",
          }))}
        />
        <div className="tabbar-actions">
          <DemoNote />
          {canEdit && (
            <button className="button" onClick={() => setAdding(true)}>
              <Plus size={15} /> Add server
            </button>
          )}
        </div>
      </div>
      <StatStrip
        items={[
          {
            label: "Servers reporting",
            value: `${reporting.length} / ${state.servers.length}`,
            hint: counts.Offline ? `${counts.Offline} offline` : "All hosts are reporting",
            tone: counts.Offline ? "tone-red" : "",
          },
          { label: "Average CPU", value: `${average("cpu")}%`, hint: "Across reporting hosts" },
          { label: "Average memory", value: `${average("memory")}%`, hint: "Across reporting hosts" },
          {
            label: "Open incidents",
            value: monitoring.openIncidents.length,
            hint: monitoring.openIncidents.length ? "Need attention" : "Nothing open",
            tone: monitoring.openIncidents.length ? "tone-red" : "",
          },
        ]}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>
                <ServerIcon size={15} />
                Server
              </th>
              <th>
                <CircleDot size={15} />
                State
              </th>
              <th>
                <Cpu size={15} />
                CPU
              </th>
              <th>
                <MemoryStick size={15} />
                Memory
              </th>
              <th>
                <HardDrive size={15} />
                Disk
              </th>
              <th>
                <Clock3 size={15} />
                Last seen
              </th>
              <th>
                <Route size={15} />
                Escalation policy
              </th>
              <th>
                <BellRing size={15} />
                Alerts
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((server, index) => {
              const value = latest(server, now);
              const firing = firingFor(server);
              const offline = server.state === "offline";
              return (
                <tr key={server.id} className="clickable-row" onClick={() => setOpenId(server.id)}>
                  <td className="col-num">{index + 1}</td>
                  <td>
                    <button className="kb-title" onClick={() => setOpenId(server.id)}>
                      {server.name}
                    </button>
                    <span className="cell-sub">{server.group}</span>
                  </td>
                  <td>
                    <StateBadge state={server.state} />
                  </td>
                  <td>
                    <Meter value={value.cpu} muted={offline} />
                  </td>
                  <td>
                    <Meter value={value.memory} muted={offline} />
                  </td>
                  <td>
                    <Meter value={value.disk} muted={offline} />
                  </td>
                  <td className="muted-cell">{ago(lastSeenMs(server, now))} ago</td>
                  <td className="muted-cell">
                    {state.policies.find((policy) => policy.id === server.policyId)?.name ?? "None"}
                  </td>
                  <td>
                    {firing > 0 ? (
                      <span className="mon-state mon-offline">
                        <AlertCircle size={13} strokeWidth={2} />
                        {firing} firing
                      </span>
                    ) : (
                      <span className="muted-inline">None</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && (
          <EmptyState
            title="No servers here"
            text={query ? "Try a different search term or state." : "No server is in this state."}
            icon={ServerIcon}
          />
        )}
      </div>
      {adding && (
        <AddServerModal
          policies={state.policies}
          onClose={() => setAdding(false)}
          onAdd={(server) => {
            patch((current) => ({ ...current, servers: [...current.servers, server] }));
            setAdding(false);
            setOpenId(server.id);
          }}
        />
      )}
    </div>
  );
}

function AddServerModal({
  policies,
  onClose,
  onAdd,
}: {
  policies: Policy[];
  onClose: () => void;
  onAdd: (server: MonServer) => void;
}) {
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [os, setOs] = useState("Ubuntu 24.04");
  const [policyId, setPolicyId] = useState(policies[0]?.id ?? "");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const seed = Math.floor(Math.random() * 900) + 100;
    onAdd({
      id: crypto.randomUUID(),
      name: name.trim().toLowerCase().replace(/\s+/g, "-"),
      os,
      arch: os.startsWith("Windows") ? "windows/amd64" : os.startsWith("macOS") ? "darwin/arm64" : "linux/amd64",
      agent: "1.4.2",
      group: group.trim() || "Ungrouped",
      cores: 4,
      memGb: 8,
      diskGb: 80,
      base: {
        cpu: 15 + Math.round(hash(seed, 1) * 40),
        memory: 35 + Math.round(hash(seed, 2) * 40),
        disk: 20 + Math.round(hash(seed, 3) * 50),
      },
      seed,
      policyId,
      state: "online",
    });
  };
  return (
    <div className="modal-backdrop">
      <form className="invite-modal" onSubmit={submit}>
        <header>
          <div>
            <span>MONITORING</span>
            <h2>Add a server</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Hostname
          <input
            required
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="web-03"
          />
        </label>
        <label>
          Group
          <input value={group} onChange={(event) => setGroup(event.target.value)} placeholder="Web" />
        </label>
        <label>
          Operating system
          <Select value={os} onChange={(event) => setOs(event.target.value)}>
            {["Ubuntu 24.04", "Debian 12", "macOS 15", "Windows Server 2022"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </Select>
        </label>
        <label>
          Escalation policy
          <Select value={policyId} onChange={(event) => setPolicyId(event.target.value)}>
            {policies.map((policy) => (
              <option value={policy.id} key={policy.id}>
                {policy.name}
              </option>
            ))}
          </Select>
        </label>
        <p className="modal-note">
          <FlaskConical size={14} /> This adds a demo host. No agent is installed, so its metrics are
          simulated in the browser.
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Add server</button>
        </footer>
      </form>
    </div>
  );
}

function ServerDetail({
  server,
  monitoring,
  canEdit,
  onBack,
  onOpenIncidents,
}: {
  server: MonServer;
  monitoring: Monitoring;
  canEdit: boolean;
  onBack: () => void;
  onOpenIncidents: () => void;
}) {
  const { state, now, patch, setServerState } = monitoring;
  const [range, setRange] = useState<RangeId>("1h");
  const loadingCharts = useLoading(`${server.id}-${range}`);
  const [view, setView] = useState<"charts" | "table">("charts");
  const [metric, setMetric] = useState<Metric>("cpu");
  const [threshold, setThreshold] = useState(80);
  const [minutes, setMinutes] = useState(5);
  const [scope, setScope] = useState<"this" | "all">("this");
  const [infoOpen, setInfoOpen] = useState(true);
  const offline = server.state === "offline";
  const data = useMemo(() => {
    const { points, step } = RANGES[range];
    const end = Math.floor(now / MIN / step) * step;
    const cutoff = offline && server.downSince ? server.downSince / MIN : Infinity;
    const times: number[] = [];
    const rows: (Sample | null)[] = [];
    for (let index = 0; index < points; index++) {
      const minute = end - (points - 1 - index) * step;
      times.push(minute * MIN);
      rows.push(minute > cutoff ? null : sample(server, minute));
    }
    return { times, rows };
  }, [range, now, server, offline]);
  const column = (pick: (row: Sample) => number) => data.rows.map((row) => (row ? pick(row) : null));
  const current = latest(server, now);
  const incident = state.incidents.find(
    (item) => item.serverId === server.id && item.status !== "resolved",
  );
  const rules = state.rules.filter((rule) => rule.serverId === "all" || rule.serverId === server.id);
  const withDay = range === "7d";
  const addRule = (event: FormEvent) => {
    event.preventDefault();
    patch((value) => ({
      ...value,
      rules: [
        ...value.rules,
        {
          id: crypto.randomUUID(),
          serverId: scope === "all" ? "all" : server.id,
          metric,
          threshold: clamp(threshold, 1, 99),
          minutes: clamp(minutes, 1, 30),
          enabled: true,
        },
      ],
    }));
  };
  const tableStep = Math.max(1, Math.floor(data.rows.length / 12));
  return (
    <div className="page servers-page">
      <div className="tabbar">
        <div className="tabbar-lead">
          <button className="button" onClick={onBack}>
            <ArrowLeft size={15} /> All servers
          </button>
          <strong className="server-name">{server.name}</strong>
          <StateBadge state={server.state} />
        </div>
        <div className="tabbar-actions">
          <DemoNote />
          <div className="segmented-tabs" role="group" aria-label="Time range">
            {(Object.keys(RANGES) as RangeId[]).map((id) => (
              <button
                key={id}
                className={range === id ? "active" : ""}
                aria-pressed={range === id}
                onClick={() => setRange(id)}
              >
                {id}
              </button>
            ))}
          </div>
          <div className="view-toggle">
            <button
              className={view === "charts" ? "active" : ""}
              onClick={() => setView("charts")}
              title="Charts"
              aria-label="Show charts"
            >
              <LineChartIcon size={15} />
            </button>
            <button
              className={view === "table" ? "active" : ""}
              onClick={() => setView("table")}
              title="Table"
              aria-label="Show the same data as a table"
            >
              <TableIcon size={15} />
            </button>
          </div>
          {canEdit && (
            <button
              className="button"
              onClick={() => setServerState(server.id, offline ? "online" : "offline")}
              title="Demo control: there is no real host behind this server"
            >
              <Power size={15} /> {offline ? "Bring back online" : "Simulate outage"}
            </button>
          )}
          {canEdit && (
            <button
              className="icon-button bordered danger"
              aria-label="Remove server"
              title="Remove server"
              onClick={() => {
                if (!window.confirm(`Remove ${server.name}? Its alert rules are removed too.`)) return;
                patch((value) => ({
                  ...value,
                  servers: value.servers.filter((item) => item.id !== server.id),
                  rules: value.rules.filter((rule) => rule.serverId !== server.id),
                }));
                onBack();
              }}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
      {incident && (
        <div className="mon-banner">
          <AlertCircle size={16} />
          <div>
            <b>
              {incident.id} · {incident.title}
            </b>
            <p>
              Opened {ago(now - incident.openedAt)} ago ·{" "}
              {incident.status === "acknowledged" ? "Acknowledged" : "Not acknowledged yet"}
            </p>
          </div>
          <button className="button" onClick={onOpenIncidents}>
            View incident
          </button>
        </div>
      )}
      <StatStrip
        items={[
          {
            label: "CPU",
            value: `${Math.round(current.cpu)}%`,
            hint: `${server.cores} cores · load ${current.load1.toFixed(2)}`,
          },
          {
            label: "Memory",
            value: `${Math.round(current.memory)}%`,
            hint: `${current.memGb.toFixed(1)} of ${server.memGb} GB`,
          },
          {
            label: "Disk",
            value: `${Math.round(current.disk)}%`,
            hint: `${Math.round((current.disk / 100) * server.diskGb)} of ${server.diskGb} GB`,
          },
          {
            label: "Last seen",
            value: `${ago(lastSeenMs(server, now))} ago`,
            hint: offline ? "Values above are the last ones received" : "Reports every 30 seconds",
            tone: offline ? "tone-red" : "",
          },
        ]}
      />
      <div className="host-meta">
        <span>{server.arch}</span>
        <span>agent v{server.agent}</span>
        <span>last seen {ago(lastSeenMs(server, now))} ago</span>
        <span>goes offline after {OFFLINE_AFTER_S} s without data</span>
        <label className="select-control">
          <Route size={14} />
          <Select
            value={server.policyId}
            disabled={!canEdit}
            aria-label="Escalation policy"
            onChange={(event) =>
              patch((value) => ({
                ...value,
                servers: value.servers.map((item) =>
                  item.id === server.id ? { ...item, policyId: event.target.value } : item,
                ),
              }))
            }
          >
            {state.policies.map((policy) => (
              <option value={policy.id} key={policy.id}>
                {policy.name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <section className="sysinfo">
        <button className="sysinfo-head" aria-expanded={infoOpen} onClick={() => setInfoOpen(!infoOpen)}>
          <Cpu size={15} /> System info
          {infoOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {infoOpen && (
          <dl>
            {[
              ["System", server.os],
              ["Processor", `Virtual CPU (${server.arch.split("/")[1] ?? "x86-64"})`],
              ["CPU cores", String(server.cores)],
              ["Total memory", `${server.memGb} GB`],
              ["Total disk", `${server.diskGb} GB`],
              ["Boot time", dateTime(server.bootAt ?? ROTATION_ANCHOR + server.seed * DAY)],
              ["Group", server.group],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {view === "charts" && loadingCharts ? (
        <div className="charts" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div className="chart-card" key={index}>
              <Skeleton width="45%" height={14} />
              <Skeleton width="100%" height={180} />
            </div>
          ))}
        </div>
      ) : view === "charts" ? (
        <div className="charts reveal">
          <MetricChart
            title="CPU utilization"
            unit="%"
            max={100}
            times={data.times}
            withDay={withDay}
            series={[
              { name: "Total", values: column((row) => row.cpu) },
              { name: "User", values: column((row) => row.cpuUser) },
              { name: "System", values: column((row) => row.cpuSys) },
            ]}
          />
          <MetricChart
            title="Memory used"
            unit=" GB"
            max={server.memGb}
            times={data.times}
            withDay={withDay}
            series={[{ name: "Used", values: column((row) => row.memGb) }]}
          />
          <MetricChart
            title="Load average"
            unit=""
            times={data.times}
            withDay={withDay}
            series={[
              { name: "1 min", values: column((row) => row.load1) },
              { name: "5 min", values: column((row) => row.load5) },
              { name: "15 min", values: column((row) => row.load15) },
            ]}
          />
          <MetricChart
            title="Disk I/O"
            unit=" MB/s"
            times={data.times}
            withDay={withDay}
            series={[
              { name: "Read", values: column((row) => row.read) },
              { name: "Write", values: column((row) => row.write) },
            ]}
          />
          <MetricChart
            title="Network"
            unit=" Mb/s"
            times={data.times}
            withDay={withDay}
            series={[
              { name: "Download", values: column((row) => row.down) },
              { name: "Upload", values: column((row) => row.up) },
            ]}
          />
          <MetricChart
            title="Disk usage"
            unit="%"
            max={100}
            times={data.times}
            withDay={withDay}
            series={[{ name: "Used", values: column((row) => row.disk) }]}
          />
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>CPU</th>
                <th>Memory</th>
                <th>Load 1 min</th>
                <th>Disk read</th>
                <th>Disk write</th>
                <th>Download</th>
                <th>Upload</th>
                <th>Disk used</th>
              </tr>
            </thead>
            <tbody>
              {data.rows
                .map((row, index) => ({ row, at: data.times[index], index }))
                .filter((item) => (data.rows.length - 1 - item.index) % tableStep === 0)
                .reverse()
                .map(({ row, at }) => (
                  <tr key={at}>
                    <td className="muted-cell">{clock(at, true)}</td>
                    {row ? (
                      <>
                        <td>{row.cpu.toFixed(1)}%</td>
                        <td>{row.memGb.toFixed(1)} GB</td>
                        <td>{row.load1.toFixed(2)}</td>
                        <td>{row.read.toFixed(1)} MB/s</td>
                        <td>{row.write.toFixed(1)} MB/s</td>
                        <td>{row.down.toFixed(1)} Mb/s</td>
                        <td>{row.up.toFixed(1)} Mb/s</td>
                        <td>{row.disk.toFixed(1)}%</td>
                      </>
                    ) : (
                      <td colSpan={8} className="muted-cell">
                        No data received
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="section-title">
        <BellRing size={15} /> Alert rules
      </h3>
      {canEdit && (
        <form className="filterbar rule-form" onSubmit={addRule}>
          <span className="rule-word">When</span>
          <label className="select-control">
            <Select
              value={metric}
              aria-label="Metric"
              onChange={(event) => setMetric(event.target.value as Metric)}
            >
              {(Object.keys(METRIC_LABEL) as Metric[]).map((key) => (
                <option value={key} key={key}>
                  {METRIC_LABEL[key]}
                </option>
              ))}
            </Select>
          </label>
          <span className="rule-word">stays above</span>
          <label className="select-control number-input">
            <input
              type="number"
              min={1}
              max={99}
              value={threshold}
              aria-label="Threshold percent"
              onChange={(event) => setThreshold(Number(event.target.value))}
            />
            %
          </label>
          <span className="rule-word">for</span>
          <label className="select-control number-input">
            <input
              type="number"
              min={1}
              max={30}
              value={minutes}
              aria-label="Minutes"
              onChange={(event) => setMinutes(Number(event.target.value))}
            />
            min
          </label>
          <span className="rule-word">on</span>
          <label className="select-control">
            <Select
              value={scope}
              aria-label="Rule scope"
              onChange={(event) => setScope(event.target.value as "this" | "all")}
            >
              <option value="this">this server</option>
              <option value="all">all servers</option>
            </Select>
          </label>
          <button className="button">
            <Plus size={15} /> Add rule
          </button>
        </form>
      )}
      <div className="table-wrap">
        <table className="data-table settings-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>Condition</th>
              <th>Applies to</th>
              <th>Now</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rules.map((rule, index) => {
              const firing = ruleFiring(rule, server, now);
              return (
                <tr key={rule.id}>
                  <td className="col-num">{index + 1}</td>
                  <td>
                    {METRIC_LABEL[rule.metric]} above {rule.threshold}%{" "}
                    <span className="muted-inline">for {rule.minutes} min</span>
                  </td>
                  <td className="muted-cell">{rule.serverId === "all" ? "All servers" : server.name}</td>
                  <td className="muted-cell">{Math.round(current[rule.metric])}%</td>
                  <td>
                    {offline ? (
                      <span className="muted-cell">No data</span>
                    ) : firing ? (
                      <span className="mon-state mon-offline">
                        <AlertCircle size={13} strokeWidth={2} />
                        Firing
                      </span>
                    ) : (
                      <span className="mon-state mon-online">
                        <CircleCheck size={13} strokeWidth={2} />
                        OK
                      </span>
                    )}
                  </td>
                  <td className="col-actions">
                    {canEdit && (
                      <button
                        className="icon-button"
                        aria-label="Delete rule"
                        title={rule.serverId === "all" ? "Delete rule for all servers" : "Delete rule"}
                        onClick={() =>
                          patch((value) => ({
                            ...value,
                            rules: value.rules.filter((item) => item.id !== rule.id),
                          }))
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rules.length === 0 && (
          <EmptyState
            title="No alert rules"
            text="Add a rule to open an incident when CPU, memory or disk stays high."
            icon={BellRing}
          />
        )}
      </div>
    </div>
  );
}

// ───────────────────────── Incidents ─────────────────────────
type IncidentTab = "Open" | "Resolved" | "All";

export function IncidentsPage({
  monitoring,
  canEdit,
  query,
  currentUserName,
  onCreateTicket,
  onOpenTicket,
}: {
  monitoring: Monitoring;
  canEdit: boolean;
  query: string;
  currentUserName: string;
  onCreateTicket: (incident: Incident, assigneeId?: string) => string;
  onOpenTicket: (ticketId: string) => void;
}) {
  const { state, now, updateIncident, openIncidents } = monitoring;
  const [tab, setTab] = useState<IncidentTab>("Open");
  const resolved = state.incidents.filter((item) => item.status === "resolved");
  const shown = state.incidents
    .filter(
      (item) =>
        (tab === "All" || (tab === "Open" ? item.status !== "resolved" : item.status === "resolved")) &&
        `${item.id} ${item.title}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => b.openedAt - a.openedAt);
  const timeline = (incident: Incident) => {
    const server = state.servers.find((item) => item.id === incident.serverId);
    const policy = state.policies.find(
      (item) => item.id === (incident.policyId ?? server?.policyId),
    );
    const stop = incident.acknowledgedAt ?? incident.resolvedAt;
    const rows: { at: number; text: string; pending?: boolean }[] = [
      { at: incident.openedAt, text: incident.kind === "threshold" ? "Alert opened" : "Outage opened" },
    ];
    for (const step of policy?.steps ?? []) {
      const at = incident.openedAt + step.afterMin * MIN;
      const who = targetPeople(step.target, state.rotations, incident.openedAt, state.overrides);
      if (stop !== undefined && at > stop) continue;
      if (at <= now) rows.push({ at, text: `Paged ${who} · ${step.channel}` });
      else rows.push({ at, text: `Will page ${who} · ${step.channel}`, pending: true });
    }
    return [...rows, ...incident.events].sort((a, b) => a.at - b.at);
  };
  return (
    <div className="page incidents-page">
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "Open" as const, label: "Open", count: openIncidents.length, danger: true },
            { id: "Resolved" as const, label: "Resolved", count: resolved.length },
            { id: "All" as const, label: "All", count: state.incidents.length },
          ]}
        />
      </div>
      <StatStrip
        items={[
          {
            label: "Open incidents",
            value: openIncidents.length,
            hint: openIncidents.length ? "Still affecting a server" : "Nothing open",
            tone: openIncidents.length ? "tone-red" : "",
          },
          {
            label: "Not acknowledged",
            value: openIncidents.filter((item) => item.status === "open").length,
            hint: "Escalation keeps paging these",
          },
          {
            label: "Resolved",
            value: resolved.length,
            hint: "All time",
          },
          {
            label: "With a ticket",
            value: state.incidents.filter((item) => item.ticketId).length,
            hint: "Linked to follow-up work",
          },
        ]}
      />
      <div className="feed-layout">
        {shown.map((incident) => {
          const server = state.servers.find((item) => item.id === incident.serverId);
          const end = incident.resolvedAt ?? now;
          return (
            <article className="incident-card" key={incident.id}>
              <header>
                <span className={`mon-state mon-${incident.status === "resolved" ? "online" : incident.status === "acknowledged" ? "stale" : "offline"}`}>
                  {incident.status === "resolved" ? (
                    <CircleCheck size={13} strokeWidth={2} />
                  ) : incident.status === "acknowledged" ? (
                    <Clock3 size={13} strokeWidth={2} />
                  ) : (
                    <AlertCircle size={13} strokeWidth={2} />
                  )}
                  {incident.status === "resolved"
                    ? "Resolved"
                    : incident.status === "acknowledged"
                      ? "Acknowledged"
                      : "Open"}
                </span>
                <span className="ticket-ref">{incident.id}</span>
                <strong>{incident.title}</strong>
                <span className="incident-time">
                  {incident.status === "resolved" ? "Lasted" : "Open for"} {ago(end - incident.openedAt)}
                </span>
              </header>
              <p>
                {incident.detail}{" "}
                {incident.kind === "healthcheck"
                  ? "Source: healthcheck."
                  : server
                    ? `Server group: ${server.group}.`
                    : "The server was removed."}
              </p>
              <ol className="incident-timeline">
                {timeline(incident).map((row, index) => (
                  <li key={index} className={"pending" in row && row.pending ? "pending" : ""}>
                    <time>{dateTime(row.at)}</time>
                    <span>{row.text}</span>
                  </li>
                ))}
              </ol>
              <footer>
                {canEdit && incident.status === "open" && (
                  <button
                    className="button"
                    onClick={() => {
                      toast(`${incident.id} acknowledged`);
                      updateIncident(incident.id, (item) => ({
                        ...item,
                        status: "acknowledged",
                        acknowledgedAt: Date.now(),
                        events: [
                          ...item.events,
                          { at: Date.now(), text: `Acknowledged by ${currentUserName}` },
                        ],
                      }));
                    }}
                  >
                    <Check size={15} /> Acknowledge
                  </button>
                )}
                {canEdit && incident.status !== "resolved" && (
                  <button
                    className="button"
                    onClick={() => {
                      confetti();
                      toast(`${incident.id} resolved`);
                      updateIncident(incident.id, (item) => ({
                        ...item,
                        status: "resolved",
                        resolvedAt: Date.now(),
                        events: [
                          ...item.events,
                          { at: Date.now(), text: `Resolved by ${currentUserName}` },
                        ],
                      }));
                    }}
                  >
                    <CircleCheck size={15} /> Resolve
                  </button>
                )}
                {incident.ticketId ? (
                  <button className="button" onClick={() => onOpenTicket(incident.ticketId!)}>
                    <LifeBuoy size={15} /> Open {incident.ticketId}
                  </button>
                ) : (
                  canEdit && (
                    <button
                      className="button"
                      onClick={() => {
                        const ticketId = onCreateTicket(
                          incident,
                          onCallAt(state.rotations, incident.openedAt, state.overrides).primary,
                        );
                        updateIncident(incident.id, (item) => ({
                          ...item,
                          ticketId,
                          events: [...item.events, { at: Date.now(), text: `Ticket ${ticketId} created` }],
                        }));
                      }}
                    >
                      <Plus size={15} /> Create ticket
                    </button>
                  )
                )}
              </footer>
            </article>
          );
        })}
        {shown.length === 0 && (
          <EmptyState
            title={tab === "Open" ? "No open incidents" : "No incidents found"}
            text="Incidents open when a server stops reporting, an alert rule fires or a healthcheck is missed."
            icon={CircleCheck}
          />
        )}
      </div>
    </div>
  );
}

// ───────────────────────── Healthchecks page ─────────────────────────
function CheckBadge({ status }: { status: CheckStatus }) {
  const tone = status === "up" ? "online" : status === "down" ? "offline" : "stale";
  const Icon =
    status === "up" ? CircleCheck : status === "down" ? AlertCircle : status === "paused" ? Pause : Clock3;
  return (
    <span className={`mon-state mon-${status === "paused" ? "paused" : tone}`}>
      <Icon size={13} strokeWidth={2} />
      {CHECK_LABEL[status]}
    </span>
  );
}
type CheckTab = "All" | "Up" | "Late" | "Down";

export function HealthchecksPage({
  monitoring,
  canEdit,
  query,
}: {
  monitoring: Monitoring;
  canEdit: boolean;
  query: string;
}) {
  const { state, now, patch } = monitoring;
  const [tab, setTab] = useState<CheckTab>("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const editCheck = (id: string, change: (check: Healthcheck) => Healthcheck) =>
    patch((current) => ({
      ...current,
      checks: current.checks.map((check) => (check.id === id ? change(check) : check)),
    }));
  const ping = (id: string) =>
    editCheck(id, (check) => ({
      ...check,
      lastPingAt: Date.now(),
      pings: [{ at: Date.now(), source: "Manual" as const }, ...check.pings].slice(0, 30),
    }));
  const nextDue = (check: Healthcheck) =>
    check.paused ? null : (check.lastPingAt ?? check.createdAt) + check.periodMin * MIN;
  const dueText = (check: Healthcheck) => {
    const due = nextDue(check);
    if (due === null) return "Paused";
    return due >= now ? `in ${ago(due - now)}` : `${ago(now - due)} overdue`;
  };
  const open = state.checks.find((check) => check.id === openId);

  if (open) {
    const status = checkStatus(open, now);
    return (
      <div className="page checks-page">
        <div className="tabbar">
          <div className="tabbar-lead">
            <button className="button" onClick={() => setOpenId(null)}>
              <ArrowLeft size={15} /> All healthchecks
            </button>
            <strong className="server-name">{open.name}</strong>
            <CheckBadge status={status} />
          </div>
          {canEdit && (
            <div className="tabbar-actions">
              <button className="button" onClick={() => {
                  ping(open.id);
                  toast("Ping recorded");
                }}
                disabled={open.paused}
              >
                <HeartPulse size={15} /> Record a ping
              </button>
              <button
                className={`button ${open.auto ? "is-active" : ""}`}
                aria-pressed={open.auto}
                title="While on, this app records a ping each period, as a healthy job would"
                onClick={() => editCheck(open.id, (check) => ({ ...check, auto: !check.auto }))}
              >
                <FlaskConical size={15} /> {open.auto ? "Simulating pings" : "Simulate pings"}
              </button>
              <button
                className="button"
                onClick={() => editCheck(open.id, (check) => ({ ...check, paused: !check.paused }))}
              >
                <IconSwap swapKey={String(open.paused)}>
                  {open.paused ? <Play size={15} /> : <Pause size={15} />}
                </IconSwap>{" "}
                {open.paused ? "Resume" : "Pause"}
              </button>
              <button
                className="icon-button bordered danger"
                aria-label="Delete healthcheck"
                title="Delete healthcheck"
                onClick={() => {
                  if (!window.confirm(`Delete the healthcheck “${open.name}”?`)) return;
                  patch((current) => ({
                    ...current,
                    checks: current.checks.filter((check) => check.id !== open.id),
                  }));
                  setOpenId(null);
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}
        </div>
        <StatStrip
          items={[
            {
              label: "Expected every",
              value: periodText(open.periodMin),
              hint: `${periodText(open.graceMin)} of grace`,
            },
            {
              label: "Last ping",
              value: open.lastPingAt ? `${ago(now - open.lastPingAt)} ago` : "Never",
              hint: open.lastPingAt ? dateTime(open.lastPingAt) : "Nothing received yet",
            },
            {
              label: "Next ping due",
              value: dueText(open),
              hint: "Goes Down after the grace period",
              tone: status === "down" ? "tone-red" : "",
            },
            {
              label: "Escalation policy",
              value: state.policies.find((policy) => policy.id === open.policyId)?.name ?? "None",
              hint: "Paged when a check-in is missed",
            },
          ]}
        />
        <p className="timeline-hint">
          <FlaskConical size={13} /> This app has no server to receive pings, so the token{" "}
          <code>{open.token}</code> is for reference only. Use “Record a ping” to check in by hand, or
          “Simulate pings” to have the app check in on schedule while it is open.
        </p>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-num" />
                <th>
                  <Clock3 size={15} />
                  Received
                </th>
                <th>Source</th>
                <th>Since the previous ping</th>
              </tr>
            </thead>
            <tbody>
              {open.pings.map((item, index) => {
                const previous = open.pings[index + 1];
                return (
                  <tr key={`${item.at}-${index}`}>
                    <td className="col-num">{open.pings.length - index}</td>
                    <td>{dateTime(item.at)}</td>
                    <td className="muted-cell">{item.source}</td>
                    <td className="muted-cell">{previous ? ago(item.at - previous.at) : "First ping"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {open.pings.length === 0 && (
            <EmptyState
              title="No pings yet"
              text="Pings appear here as the job checks in."
              icon={HeartPulse}
            />
          )}
        </div>
      </div>
    );
  }

  const statuses = state.checks.map((check) => checkStatus(check, now));
  const count = (wanted: CheckStatus) => statuses.filter((status) => status === wanted).length;
  const shown = state.checks.filter((check) => {
    const status = checkStatus(check, now);
    return (
      (tab === "All" || CHECK_LABEL[status] === tab) &&
      `${check.name} ${check.token}`.toLowerCase().includes(query.toLowerCase())
    );
  });
  return (
    <div className="page checks-page">
      <div className="tabbar">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "All" as const, label: "All", count: state.checks.length },
            { id: "Up" as const, label: "Up", count: count("up") },
            { id: "Late" as const, label: "Late", count: count("late") },
            { id: "Down" as const, label: "Down", count: count("down"), danger: true },
          ]}
        />
        <div className="tabbar-actions">
          {canEdit && (
            <button className="button" onClick={() => setAdding(true)}>
              <Plus size={15} /> New healthcheck
            </button>
          )}
        </div>
      </div>
      <StatStrip
        items={[
          { label: "Healthchecks", value: state.checks.length, hint: "Cron jobs and periodic tasks" },
          { label: "Checking in on time", value: count("up"), hint: "Pinged within their period" },
          { label: "Late", value: count("late"), hint: "Inside the grace period" },
          {
            label: "Down",
            value: count("down"),
            hint: count("down") ? "Missed a check-in" : "Nothing missed",
            tone: count("down") ? "tone-red" : "",
          },
        ]}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-num" />
              <th>
                <HeartPulse size={15} />
                Healthcheck
              </th>
              <th>
                <CircleDot size={15} />
                Status
              </th>
              <th>
                <Clock3 size={15} />
                Expected every
              </th>
              <th>Grace</th>
              <th>Last ping</th>
              <th>Next ping due</th>
              <th>
                <Route size={15} />
                Escalation policy
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((check, index) => (
              <tr key={check.id} className="clickable-row" onClick={() => setOpenId(check.id)}>
                <td className="col-num">{index + 1}</td>
                <td>
                  <button className="kb-title" onClick={() => setOpenId(check.id)}>
                    {check.name}
                  </button>
                  {check.auto && <span className="cell-sub">Simulated</span>}
                </td>
                <td>
                  <CheckBadge status={checkStatus(check, now)} />
                </td>
                <td>{periodText(check.periodMin)}</td>
                <td className="muted-cell">{periodText(check.graceMin)}</td>
                <td className="muted-cell">
                  {check.lastPingAt ? `${ago(now - check.lastPingAt)} ago` : "Never"}
                </td>
                <td className="muted-cell">{dueText(check)}</td>
                <td className="muted-cell">
                  {state.policies.find((policy) => policy.id === check.policyId)?.name ?? "None"}
                </td>
                <td className="col-actions">
                  {canEdit && (
                    <button
                      className="icon-button"
                      disabled={check.paused}
                      aria-label={`Record a ping for ${check.name}`}
                      title="Record a ping"
                      onClick={(event) => {
                        event.stopPropagation();
                        ping(check.id);
                      }}
                    >
                      <HeartPulse size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <EmptyState
            title="No healthchecks here"
            text="A healthcheck expects a ping on a schedule and opens an incident when one is missed."
            icon={HeartPulse}
          />
        )}
      </div>
      {adding && (
        <AddCheckModal
          policies={state.policies}
          onClose={() => setAdding(false)}
          onAdd={(check) => {
            patch((current) => ({ ...current, checks: [check, ...current.checks] }));
            setAdding(false);
            setOpenId(check.id);
          }}
        />
      )}
    </div>
  );
}

function AddCheckModal({
  policies,
  onClose,
  onAdd,
}: {
  policies: Policy[];
  onClose: () => void;
  onAdd: (check: Healthcheck) => void;
}) {
  const [name, setName] = useState("");
  const [every, setEvery] = useState(1);
  const [unit, setUnit] = useState(1440);
  const [grace, setGrace] = useState(30);
  const [policyId, setPolicyId] = useState(policies[0]?.id ?? "");
  const [auto, setAuto] = useState(false);
  return (
    <div className="modal-backdrop">
      <form
        className="invite-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          onAdd({
            id: crypto.randomUUID(),
            name: name.trim(),
            periodMin: clamp(every, 1, 365) * unit,
            graceMin: clamp(grace, 1, 1440),
            token: newToken(),
            createdAt: Date.now(),
            auto,
            paused: false,
            policyId,
            pings: [],
          });
        }}
      >
        <header>
          <div>
            <span>MONITORING</span>
            <h2>New healthcheck</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Name
          <input
            required
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nightly ledger backup"
          />
        </label>
        <div className="field-pair">
          <label>
            Expect a ping every
            <input
              type="number"
              min={1}
              max={365}
              value={every}
              onChange={(event) => setEvery(Number(event.target.value))}
            />
          </label>
          <label>
            Unit
            <Select value={unit} onChange={(event) => setUnit(Number(event.target.value))}>
              <option value={1}>minutes</option>
              <option value={60}>hours</option>
              <option value={1440}>days</option>
            </Select>
          </label>
        </div>
        <div className="field-pair">
          <label>
            Grace period (minutes)
            <input
              type="number"
              min={1}
              max={1440}
              value={grace}
              onChange={(event) => setGrace(Number(event.target.value))}
            />
          </label>
          <label>
            Escalation policy
            <Select value={policyId} onChange={(event) => setPolicyId(event.target.value)}>
              {policies.map((policy) => (
                <option value={policy.id} key={policy.id}>
                  {policy.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <label className="check-line">
          <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} />
          Simulate pings on schedule while the app is open
        </label>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Create healthcheck</button>
        </footer>
      </form>
    </div>
  );
}

// ───────────────────────── On-call ─────────────────────────
const CADENCE_LABEL: Record<Cadence, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  custom: "Custom",
};
const ZONES = Array.from(
  new Set([
    LOCAL_ZONE,
    "UTC",
    "Africa/Accra",
    "Europe/London",
    "America/New_York",
    "Asia/Dhaka",
    "Australia/Sydney",
  ]),
);
const rotationSummary = (rotation: Rotation) =>
  `${rotation.cadence === "custom" ? `Every ${rotation.customDays} days` : CADENCE_LABEL[rotation.cadence]} handoff · ${
    rotation.restrict ? `${rotation.restrict.from} to ${rotation.restrict.to}` : "All hours"
  } · ${rotation.timezone}`;

// ───────────────────────── Schedule timeline ─────────────────────────
type ViewId = "day" | "week" | "fortnight" | "month";
const VIEW_LABEL: Record<ViewId, string> = {
  day: "1 day",
  week: "1 week",
  fortnight: "2 weeks",
  month: "1 month",
};
const NO_OVERRIDES: Override[] = [];
type Span = { from: number; to: number; key: string };
type Bar = { from: number; to: number; people: string[]; onRemove?: () => void };
type Win = { start: number; end: number; step: number };

// Reads a value at every step of the window and merges equal neighbours.
function spans(win: Win, read: (at: number) => string): Span[] {
  const out: Span[] = [];
  for (let at = win.start; at < win.end; at += win.step) {
    const key = read(at);
    const last = out[out.length - 1];
    const to = Math.min(win.end, at + win.step);
    if (last && last.key === key) last.to = to;
    else out.push({ from: at, to, key });
  }
  return out;
}
function windowFor(view: ViewId, anchor: number): Win {
  const first = new Date(anchor);
  first.setHours(0, 0, 0, 0);
  if (view === "week" || view === "fortnight") first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  if (view === "month") first.setDate(1);
  const last = new Date(first);
  if (view === "month") last.setMonth(last.getMonth() + 1);
  else last.setDate(last.getDate() + (view === "day" ? 1 : view === "week" ? 7 : 14));
  return {
    start: first.getTime(),
    end: last.getTime(),
    step: (view === "day" ? 15 : view === "month" ? 60 : 30) * MIN,
  };
}
function moveAnchor(view: ViewId, anchor: number, direction: number) {
  const date = new Date(anchor);
  if (view === "month") date.setMonth(date.getMonth() + direction, 1);
  else date.setDate(date.getDate() + direction * (view === "day" ? 1 : view === "week" ? 7 : 14));
  return date.getTime();
}
function windowLabel(view: ViewId, win: Win) {
  const start = new Date(win.start);
  const end = new Date(win.end - 1);
  if (view === "day")
    return start.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  if (view === "month") return start.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const short = (date: Date) => date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return `${short(start)} – ${short(end)} ${end.getFullYear()}`;
}
const rotationBars = (rotation: Rotation, win: Win): Bar[] =>
  spans(win, (at) => (rotationActive(rotation, at) ? peopleOn(rotation, at).join(",") : ""))
    .filter((span) => span.key)
    .map((span) => ({ from: span.from, to: span.to, people: span.key.split(",") }));
const coveredAt = (rotations: Rotation[], overrides: Override[], at: number) =>
  rotations.some((rotation) => rotationActive(rotation, at)) ||
  overrides.some((item) => at >= item.from && at < item.to);
function coverageOf(rotations: Rotation[], overrides: Override[], win: Win) {
  const parts = spans(win, (at) => (coveredAt(rotations, overrides, at) ? "1" : "0"));
  const covered = parts.reduce((sum, part) => sum + (part.key === "1" ? part.to - part.from : 0), 0);
  return { parts, share: covered / (win.end - win.start) };
}
const percent = (share: number) =>
  share >= 1 ? "100%" : `${Math.min(99.9, Math.floor(share * 1000) / 10).toFixed(1)}%`;

function Timeline({
  view,
  win,
  now,
  rows,
  coverage,
  compact,
}: {
  view: ViewId;
  win: Win;
  now: number;
  rows: { id: string; label: string; sub?: string; actions?: ReactNode; bars: Bar[] }[];
  coverage?: { parts: Span[]; share: number };
  compact?: boolean;
}) {
  const total = win.end - win.start;
  const place = (from: number, to: number) => ({
    left: `${((from - win.start) / total) * 100}%`,
    width: `${((to - from) / total) * 100}%`,
  });
  const columns: { top: string; main: string; today: boolean }[] = [];
  if (view === "day")
    for (let hour = 0; hour < 24; hour += 2)
      columns.push({ top: "", main: `${String(hour).padStart(2, "0")}:00`, today: false });
  else {
    const cursor = new Date(win.start);
    const todayText = new Date(now).toDateString();
    while (cursor.getTime() < win.end) {
      columns.push({
        top: cursor.toLocaleDateString(undefined, { weekday: view === "month" ? "narrow" : "short" }),
        main: String(cursor.getDate()),
        today: cursor.toDateString() === todayText,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  const template = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };
  const nowLine = now >= win.start && now < win.end && (
    <b className="tl-now" style={{ left: `${((now - win.start) / total) * 100}%` }} />
  );
  const cells = columns.map((column, index) => <i key={index} className={column.today ? "today" : ""} />);
  return (
    <div className={`tl${compact ? " compact" : ""}`}>
      <div className="tl-row tl-head">
        {!compact && <div className="tl-label">Rotations</div>}
        <div className="tl-track" style={template}>
          {columns.map((column, index) => (
            <i key={index} className={column.today ? "today" : ""}>
              {column.top && <span>{column.top}</span>}
              <b>{column.main}</b>
            </i>
          ))}
        </div>
      </div>
      {rows.map((row) => (
        <div className="tl-row" key={row.id}>
          {!compact && (
            <div className="tl-label">
              <div>
                <strong>{row.label}</strong>
                {row.sub && <small>{row.sub}</small>}
              </div>
              {row.actions}
            </div>
          )}
          <div className="tl-track" style={template}>
            {cells}
            {row.bars.map((bar) => {
              const names = bar.people.map((id) => userName(id));
              return (
                <span
                  className="tl-shift"
                  key={`${bar.from}-${bar.people.join()}`}
                  style={place(Math.max(bar.from, win.start), Math.min(bar.to, win.end))}
                  title={`${names.join(", ")} · ${dateTime(bar.from)} to ${dateTime(bar.to)}`}
                >
                  {bar.people.map((id) => {
                    const user = USERS.find((item) => item.id === id);
                    return user ? <Avatar key={id} user={user} size="sm" /> : null;
                  })}
                  <span>{names.map((name) => name.split(" ")[0]).join(", ")}</span>
                  {bar.onRemove && (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove override for ${names.join(", ")}`}
                      title="Remove override"
                      onClick={bar.onRemove}
                    >
                      <X size={12} />
                    </button>
                  )}
                </span>
              );
            })}
            {nowLine}
          </div>
        </div>
      ))}
      {coverage && (
        <div className="tl-row tl-coverage">
          {!compact && (
            <div className="tl-label">
              <div>
                Coverage{" "}
                <span className={coverage.share >= 1 ? "muted-inline" : "tone-red"}>
                  {percent(coverage.share)}
                </span>
              </div>
            </div>
          )}
          <div className="tl-track" style={template}>
            {cells}
            {coverage.parts.map((part) => (
              <span
                key={part.from}
                className={part.key === "1" ? "tl-cover" : "tl-gap"}
                style={place(part.from, part.to)}
                title={`${part.key === "1" ? "Covered" : "No one on call"} · ${dateTime(part.from)} to ${dateTime(part.to)}`}
              />
            ))}
            {nowLine}
          </div>
        </div>
      )}
    </div>
  );
}

function ViewSwitch({ view, onChange }: { view: ViewId; onChange: (view: ViewId) => void }) {
  return (
    <div className="segmented-tabs" role="group" aria-label="Time span">
      {(Object.keys(VIEW_LABEL) as ViewId[]).map((id) => (
        <button
          type="button"
          key={id}
          className={view === id ? "active" : ""}
          aria-pressed={view === id}
          onClick={() => onChange(id)}
        >
          {VIEW_LABEL[id]}
        </button>
      ))}
    </div>
  );
}

const localInput = (ms: number) => {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
function OverrideModal({
  people,
  now,
  onClose,
  onSave,
}: {
  people: { id: string; name: string }[];
  now: number;
  onClose: () => void;
  onSave: (override: Override) => void;
}) {
  const nextHour = Math.ceil(now / (60 * MIN)) * 60 * MIN;
  const [userId, setUserId] = useState(people[0]?.id ?? "");
  const [from, setFrom] = useState(localInput(nextHour));
  const [to, setTo] = useState(localInput(nextHour + 8 * 60 * MIN));
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  const valid = Boolean(userId) && end > start;
  return (
    <div className="modal-backdrop">
      <form
        className="invite-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return shake(event.currentTarget.querySelector(".modal-note"));
          toast("Override added");
          onSave({ id: crypto.randomUUID(), userId, from: start, to: end });
        }}
      >
        <header>
          <div>
            <span>ON-CALL</span>
            <h2>Add override</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Who takes the pager
          <Select value={userId} onChange={(event) => setUserId(event.target.value)}>
            {people.map((user) => (
              <option value={user.id} key={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="field-pair">
          <label>
            From
            <input type="datetime-local" required value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label>
            Until
            <input type="datetime-local" required value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
        </div>
        <p className="modal-note">
          {end > start
            ? "During this time the override is paged first, ahead of every rotation."
            : "The end must be after the start."}
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">
            Add override
          </button>
        </footer>
      </form>
    </div>
  );
}

export function OnCallPage({ monitoring, canEdit }: { monitoring: Monitoring; canEdit: boolean }) {
  const { state, now, patch } = monitoring;
  const [editing, setEditing] = useState<Rotation | "new" | null>(null);
  const [view, setView] = useState<ViewId>("fortnight");
  const [anchor, setAnchor] = useState<number | null>(null);
  const [overriding, setOverriding] = useState(false);
  const overrides = state.overrides ?? NO_OVERRIDES;
  const base = windowFor(view, anchor ?? now);
  const win = useMemo(() => base, [base.start, base.end, base.step]);
  const bars = useMemo(
    () => state.rotations.map((rotation) => rotationBars(rotation, win)),
    [state.rotations, win],
  );
  const coverage = useMemo(
    () => coverageOf(state.rotations, overrides, win),
    [state.rotations, overrides, win],
  );
  const halfHour = Math.floor(now / (30 * MIN)) * 30 * MIN;
  const ahead = useMemo(
    () =>
      coverageOf(state.rotations, overrides, { start: halfHour, end: halfHour + 14 * DAY, step: 30 * MIN })
        .share,
    [state.rotations, overrides, halfHour],
  );
  const activeOverride = overrides.some((item) => now >= item.from && now < item.to);
  const duty = onCallAt(state.rotations, now, overrides);
  const agents = USERS.filter((user) => user.role !== "Reporter");
  const day = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const handoffs = state.rotations
    .filter((rotation) => rotation.participants.length > 1)
    .map((rotation) => nextHandoff(rotation, now));
  const upcoming = handoffs.length ? Math.min(...handoffs) : null;
  const saveRotation = (rotation: Rotation) => {
    patch((current) => ({
      ...current,
      rotations: current.rotations.some((item) => item.id === rotation.id)
        ? current.rotations.map((item) => (item.id === rotation.id ? rotation : item))
        : [...current.rotations, rotation],
    }));
    setEditing(null);
  };
  const followTheSun = () => {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const regions: [string, string, string][] = [
      ["Asia-Pacific", "00:00", "08:00"],
      ["Europe and Africa", "08:00", "16:00"],
      ["Americas", "16:00", "00:00"],
    ];
    patch((current) => ({
      ...current,
      rotations: regions.map(([name, from, to], region) => ({
        id: crypto.randomUUID(),
        name,
        timezone: "UTC",
        participants: agents.filter((_, index) => index % 3 === region).map((user) => user.id),
        cadence: "weekly" as const,
        customDays: 3,
        startsAt: start.getTime(),
        atOnce: 1,
        restrict: { from, to },
      })),
    }));
  };
  const modal = editing && (
    <RotationModal
      rotation={editing === "new" ? null : editing}
      number={state.rotations.length + 1}
      people={agents}
      onClose={() => setEditing(null)}
      onSave={saveRotation}
    />
  );

  if (state.rotations.length === 0)
    return (
      <div className="page oncall-page">
        <div className="oncall-setup">
          <h2>How should your team cover incidents?</h2>
          <p>Start with one rotation, or split the day across three regions for round-the-clock cover.</p>
          <div className="choice-grid">
            <button className="choice-card card-stack" disabled={!canEdit} onClick={() => setEditing("new")}>
              <span className="choice-icon">
                <CalendarDays size={18} />
              </span>
              <strong>Standard rotation</strong>
              <span>One team taking turns, with daily, weekly or monthly handoffs and optional hours.</span>
              <span className="week-strip" aria-hidden="true">
                {["M", "T", "W", "T", "F", "S", "S"].map((letter, index) => (
                  <i key={index} className={index < 5 ? "on" : ""}>
                    {letter}
                  </i>
                ))}
              </span>
              <em>Create a rotation</em>
            </button>
            <button className="choice-card card-stack" disabled={!canEdit} onClick={followTheSun}>
              <span className="choice-icon">
                <Globe size={18} />
              </span>
              <strong>Follow the sun</strong>
              <span>Three rotations of eight hours each, so every region covers its own working day.</span>
              <span className="sun-strip" aria-hidden="true">
                <i>Asia-Pacific</i>
                <i>Europe</i>
                <i>Americas</i>
              </span>
              <em>Use the three-region preset</em>
            </button>
          </div>
          <p className="muted-inline">Either setup can be edited, renamed or removed afterwards.</p>
        </div>
        {modal}
      </div>
    );

  return (
    <div className="page oncall-page">
      <div className="tabbar">
        <div className="tabbar-lead">
          <strong className="server-name">On-call schedule</strong>
          <span className="muted-inline">
            {state.rotations.length} {state.rotations.length === 1 ? "rotation" : "rotations"}
          </span>
          {ahead >= 1 ? (
            <span className="mon-state mon-online">
              <CircleCheck size={13} strokeWidth={2} />
              Fully covered for the next 14 days
            </span>
          ) : (
            <span className="mon-state mon-offline">
              <AlertCircle size={13} strokeWidth={2} />
              {percent(ahead)} covered over the next 14 days
            </span>
          )}
        </div>
        {canEdit && (
          <div className="tabbar-actions">
            <button className="button" onClick={() => setOverriding(true)}>
              <Plus size={15} /> Add override
            </button>
            <button className="button" onClick={() => setEditing("new")}>
              <Plus size={15} /> New rotation
            </button>
          </div>
        )}
      </div>
      <StatStrip
        items={[
          {
            label: "On call now",
            value: userName(duty.primary),
            hint: duty.primary
              ? activeOverride
                ? "Paged first · override"
                : "Paged first"
              : "No rotation covers this hour",
            tone: duty.primary ? "" : "tone-red",
          },
          { label: "Secondary", value: userName(duty.secondary), hint: "Paged if primary is silent" },
          {
            label: "Next handoff",
            value: upcoming ? day(upcoming) : "None",
            hint: upcoming ? clock(upcoming, false) : "Rotations need two or more people",
          },
          {
            label: "People on call",
            value: new Set(state.rotations.flatMap((rotation) => rotation.participants)).size,
            hint: "Across all rotations",
          },
        ]}
      />
      <section className="schedule">
        <div className="schedule-bar">
          <button className="button" onClick={() => setAnchor(null)}>
            Today
          </button>
          <button
            className="icon-button"
            aria-label="Earlier"
            title="Earlier"
            onClick={() => setAnchor(moveAnchor(view, anchor ?? now, -1))}
          >
            <ArrowLeft size={15} />
          </button>
          <button
            className="icon-button"
            aria-label="Later"
            title="Later"
            onClick={() => setAnchor(moveAnchor(view, anchor ?? now, 1))}
          >
            <ArrowRight size={15} />
          </button>
          <strong>{windowLabel(view, win)}</strong>
          <ViewSwitch view={view} onChange={setView} />
        </div>
        <Timeline
          view={view}
          win={win}
          now={now}
          coverage={coverage}
          rows={[
            ...state.rotations.map((rotation, index) => ({
              id: rotation.id,
              label: rotation.name,
              sub: rotationSummary(rotation),
              bars: bars[index] ?? [],
              actions: canEdit && (
                <span className="rotation-actions">
                  <button
                    className="icon-button"
                    aria-label={`Edit ${rotation.name}`}
                    title="Edit rotation"
                    onClick={() => setEditing(rotation)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Delete ${rotation.name}`}
                    title="Delete rotation"
                    onClick={() => {
                      if (!window.confirm(`Delete the rotation “${rotation.name}”?`)) return;
                      patch((current) => ({
                        ...current,
                        rotations: current.rotations.filter((item) => item.id !== rotation.id),
                      }));
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              ),
            })),
            ...(overrides.length
              ? [
                  {
                    id: "overrides",
                    label: "Overrides",
                    sub: "Paged ahead of the rotations",
                    bars: overrides
                      .filter((item) => item.to > win.start && item.from < win.end)
                      .map((item) => ({
                        from: item.from,
                        to: item.to,
                        people: [item.userId],
                        onRemove: canEdit
                          ? () =>
                              patch((current) => ({
                                ...current,
                                overrides: (current.overrides ?? []).filter((other) => other.id !== item.id),
                              }))
                          : undefined,
                      })),
                  },
                ]
              : []),
          ]}
        />
      </section>
      {modal}
      {overriding && (
        <OverrideModal
          people={agents}
          now={now}
          onClose={() => setOverriding(false)}
          onSave={(override) => {
            patch((current) => ({ ...current, overrides: [...(current.overrides ?? []), override] }));
            setOverriding(false);
          }}
        />
      )}
    </div>
  );
}

function RotationModal({
  rotation,
  number,
  people,
  onClose,
  onSave,
}: {
  rotation: Rotation | null;
  number: number;
  people: { id: string; name: string }[];
  onClose: () => void;
  onSave: (rotation: Rotation) => void;
}) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const initial = new Date(rotation?.startsAt ?? Date.now());
  if (!rotation) initial.setHours(9, 0, 0, 0);
  const [name, setName] = useState(rotation?.name ?? `Rotation ${number}`);
  const [timezone, setTimezone] = useState(rotation?.timezone ?? LOCAL_ZONE);
  const [participants, setParticipants] = useState<string[]>(rotation?.participants ?? []);
  const [cadence, setCadence] = useState<Cadence>(rotation?.cadence ?? "weekly");
  const [customDays, setCustomDays] = useState(rotation?.customDays ?? 3);
  const [date, setDate] = useState(
    `${initial.getFullYear()}-${pad(initial.getMonth() + 1)}-${pad(initial.getDate())}`,
  );
  const [time, setTime] = useState(`${pad(initial.getHours())}:${pad(initial.getMinutes())}`);
  const [atOnce, setAtOnce] = useState(rotation?.atOnce ?? 1);
  const [restricted, setRestricted] = useState(Boolean(rotation?.restrict));
  const [from, setFrom] = useState(rotation?.restrict?.from ?? "09:00");
  const [to, setTo] = useState(rotation?.restrict?.to ?? "17:00");
  const available = people.filter((user) => !participants.includes(user.id));
  const startsAt = new Date(`${date}T${time || "09:00"}`).getTime();
  const valid = name.trim() && participants.length > 0 && !Number.isNaN(startsAt);
  const [preview, setPreview] = useState(true);
  const [view, setView] = useState<ViewId>("fortnight");
  const [opened] = useState(() => Date.now());
  const win = windowFor(view, opened);
  const draft: Rotation = {
    id: "draft",
    name,
    timezone,
    participants,
    cadence,
    customDays: clamp(customDays || 1, 1, 90),
    startsAt: Number.isNaN(startsAt) ? opened : startsAt,
    atOnce: clamp(atOnce || 1, 1, Math.max(1, participants.length)),
    restrict: restricted ? { from, to } : null,
  };
  return (
    <div className="modal-backdrop">
      <form
        className="invite-modal rotation-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) {
            shake(event.currentTarget.querySelector(participants.length ? "input" : ".participant-empty"));
            return;
          }
          toast(rotation ? "Rotation saved" : "Rotation created");
          onSave({
            id: rotation?.id ?? crypto.randomUUID(),
            name: name.trim(),
            timezone,
            participants,
            cadence,
            customDays: clamp(customDays, 1, 90),
            startsAt,
            atOnce: clamp(atOnce, 1, participants.length),
            restrict: restricted ? { from, to } : null,
          });
        }}
      >
        <header>
          <div>
            <span>ON-CALL</span>
            <h2>{rotation ? "Edit rotation" : "New rotation"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="field-pair">
          <label>
            Rotation name
            <input required autoFocus value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Time zone
            <Select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              {ZONES.map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </Select>
          </label>
        </div>
        <div className="field-block">
          <div className="field-head">
            <span>
              Participants <em className="count-chip">{participants.length}</em>
            </span>
            {available.length > 0 && (
              <label className="select-control">
                <Plus size={14} />
                <Select
                  value=""
                  aria-label="Add a participant"
                  onChange={(event) =>
                    event.target.value && setParticipants([...participants, event.target.value])
                  }
                >
                  <option value="">Add people</option>
                  {available.map((user) => (
                    <option value={user.id} key={user.id}>
                      {user.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
          {participants.length ? (
            <ol className="participant-list">
              {participants.map((id, index) => (
                <li key={id}>
                  <i>{index + 1}</i>
                  {userName(id)}
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${userName(id)}`}
                    onClick={() => setParticipants(participants.filter((item) => item !== id))}
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="participant-empty">Add at least one person to create the rotation.</p>
          )}
          {participants.length === 1 && (
            <p className="modal-note warn">
              <AlertCircle size={14} /> With one person the shift never rotates. Add a second person so
              the pager is shared.
            </p>
          )}
        </div>
        <div className="field-block">
          <div className="field-head">
            <span>Handoff cadence</span>
            <div className="segmented-tabs" role="group" aria-label="Handoff cadence">
              {(Object.keys(CADENCE_LABEL) as Cadence[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  className={cadence === key ? "active" : ""}
                  aria-pressed={cadence === key}
                  onClick={() => setCadence(key)}
                >
                  {CADENCE_LABEL[key]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="field-pair three">
          <label>
            Starts on
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Handoff time
            <input type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
          {cadence === "custom" ? (
            <label>
              Days per shift
              <input
                type="number"
                min={1}
                max={90}
                value={customDays}
                onChange={(event) => setCustomDays(Number(event.target.value))}
              />
            </label>
          ) : (
            <label>
              On call at once
              <input
                type="number"
                min={1}
                max={Math.max(1, participants.length)}
                value={atOnce}
                onChange={(event) => setAtOnce(Number(event.target.value))}
              />
            </label>
          )}
        </div>
        <div className="field-block">
          <label className="check-line">
            <input
              type="checkbox"
              checked={restricted}
              onChange={(event) => setRestricted(event.target.checked)}
            />
            Only cover set hours
            <span className="muted-inline">{restricted ? `in ${timezone}` : "Covers all hours"}</span>
          </label>
          {restricted && (
            <div className="field-pair">
              <label>
                From
                <input type="time" value={from} onChange={(event) => setFrom(event.target.value)} />
              </label>
              <label>
                To
                <input type="time" value={to} onChange={(event) => setTo(event.target.value)} />
              </label>
            </div>
          )}
        </div>
        <div className="field-block preview-block">
          <div className="field-head">
            <button type="button" className="preview-toggle" aria-expanded={preview} onClick={() => setPreview(!preview)}>
              {preview ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              Live preview
              <span className="muted-inline">{windowLabel(view, win)}</span>
            </button>
            {preview && <ViewSwitch view={view} onChange={setView} />}
          </div>
          {preview && (
            <div className="schedule">
              <Timeline
                compact
                view={view}
                win={win}
                now={opened}
                rows={[{ id: "draft", label: name, bars: rotationBars(draft, win) }]}
              />
            </div>
          )}
        </div>
        <footer>
          <span className="muted-inline">
            {participants.length === 1
              ? "One participant covers every shift."
              : "Start date and handoff time use your local time."}
          </span>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">
            {rotation ? "Save rotation" : "Create rotation"}
          </button>
        </footer>
      </form>
    </div>
  );
}

// ───────────────────────── Escalation policies ─────────────────────────
export function PoliciesPage({ monitoring, canEdit }: { monitoring: Monitoring; canEdit: boolean }) {
  const { state, patch } = monitoring;
  const [policyName, setPolicyName] = useState("");
  const editPolicy = (id: string, change: (policy: Policy) => Policy) =>
    patch((current) => ({
      ...current,
      policies: current.policies.map((policy) => (policy.id === id ? change(policy) : policy)),
    }));
  return (
    <div className="page oncall-page">
      {canEdit && (
        <form
          className="tabbar"
          onSubmit={(event) => {
            event.preventDefault();
            if (!policyName.trim()) return;
            patch((current) => ({
              ...current,
              policies: [
                ...current.policies,
                {
                  id: crypto.randomUUID(),
                  name: policyName.trim(),
                  steps: [{ id: crypto.randomUUID(), afterMin: 0, channel: "In-app", target: "primary" }],
                },
              ],
            }));
            setPolicyName("");
          }}
        >
          <div className="tabbar-lead">
            <label className="select-control tag-input">
              <Route size={15} />
              <input
                value={policyName}
                onChange={(event) => setPolicyName(event.target.value)}
                placeholder="New policy name"
                aria-label="New policy name"
              />
            </label>
            <button className="button" disabled={!policyName.trim()}>
              <Plus size={15} /> Add policy
            </button>
          </div>
        </form>
      )}
      <div className="feed-layout">
        {state.policies.map((policy) => {
          const used =
            state.servers.filter((server) => server.policyId === policy.id).length +
            state.checks.filter((check) => check.policyId === policy.id).length;
          return (
            <section className="panel policy-card" key={policy.id}>
              <div className="panel-heading">
                <h3>{policy.name}</h3>
                <span className="muted-inline">
                  Used by {used} {used === 1 ? "server or check" : "servers and checks"}
                </span>
                {canEdit && (
                  <button
                    className="icon-button"
                    disabled={used > 0 || state.policies.length === 1}
                    aria-label={`Delete policy ${policy.name}`}
                    title={used > 0 ? "Move what uses it to another policy first" : "Delete policy"}
                    onClick={() =>
                      patch((current) => ({
                        ...current,
                        policies: current.policies.filter((item) => item.id !== policy.id),
                      }))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              <ol className="policy-steps">
                {policy.steps.map((step, index) => (
                  <li key={step.id}>
                    <i>{index + 1}</i>
                    <span className="policy-when">
                      {step.afterMin === 0 ? "Immediately" : `After ${step.afterMin} min`}
                    </span>
                    <span>
                      {step.channel} <span className="muted-inline">to</span> {targetLabel(step.target)}
                    </span>
                    {canEdit && (
                      <button
                        className="icon-button"
                        disabled={policy.steps.length === 1}
                        aria-label={`Remove step ${index + 1}`}
                        onClick={() =>
                          editPolicy(policy.id, (item) => ({
                            ...item,
                            steps: item.steps.filter((entry) => entry.id !== step.id),
                          }))
                        }
                      >
                        <X size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {canEdit && (
                <StepForm
                  onAdd={(step) =>
                    editPolicy(policy.id, (item) => ({
                      ...item,
                      steps: [...item.steps, step].sort((a, b) => a.afterMin - b.afterMin),
                    }))
                  }
                />
              )}
            </section>
          );
        })}
        <p className="timeline-hint">
          Pages are recorded on the incident timeline and arrive as in-app notifications. This app does
          not send email, SMS, phone calls or chat messages.
        </p>
      </div>
    </div>
  );
}

function StepForm({ onAdd }: { onAdd: (step: PolicyStep) => void }) {
  const [afterMin, setAfterMin] = useState(10);
  const [channel, setChannel] = useState<Channel>("Email");
  const [target, setTarget] = useState("primary");
  return (
    <form
      className="filterbar rule-form"
      onSubmit={(event) => {
        event.preventDefault();
        onAdd({ id: crypto.randomUUID(), afterMin: clamp(afterMin, 0, 240), channel, target });
      }}
    >
      <span className="rule-word">After</span>
      <label className="select-control number-input">
        <input
          type="number"
          min={0}
          max={240}
          value={afterMin}
          aria-label="Minutes after the incident opens"
          onChange={(event) => setAfterMin(Number(event.target.value))}
        />
        min
      </label>
      <span className="rule-word">send</span>
      <label className="select-control">
        <Select
          value={channel}
          aria-label="Channel"
          onChange={(event) => setChannel(event.target.value as Channel)}
        >
          {CHANNELS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
      </label>
      <span className="rule-word">to</span>
      <label className="select-control">
        <Select value={target} aria-label="Who to page" onChange={(event) => setTarget(event.target.value)}>
          <option value="primary">Primary on-call</option>
          <option value="secondary">Secondary on-call</option>
          <option value="everyone">Everyone in the rotation</option>
        </Select>
      </label>
      <button className="button">
        <Plus size={15} /> Add step
      </button>
    </form>
  );
}
