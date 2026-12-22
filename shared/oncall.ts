const DAY = 86400000;
export type Cadence = "daily" | "weekly" | "monthly" | "custom";
export type Rotation = {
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
export type Override = { id: string; userId: string; from: number; to: number };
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
export function rotationActive(rotation: Rotation, at: number) {
  if (at < rotation.startsAt || !rotation.participants.length) return false;
  if (!rotation.restrict) return true;
  const minute = zoneMinutes(at, rotation.timezone);
  const from = toMinutes(rotation.restrict.from);
  const to = toMinutes(rotation.restrict.to);
  if (from === to) return true;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}
const cadenceDays = (rotation: Rotation) =>
  rotation.cadence === "daily"
    ? 1
    : rotation.cadence === "weekly"
      ? 7
      : Math.max(1, rotation.customDays);
const monthsAfter = (startsAt: number, months: number) => {
  const date = new Date(startsAt);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return date.getTime();
};
function shiftIndex(rotation: Rotation, at: number) {
  if (at <= rotation.startsAt) return 0;
  if (rotation.cadence !== "monthly")
    return Math.floor((at - rotation.startsAt) / (cadenceDays(rotation) * DAY));
  const start = new Date(rotation.startsAt);
  const date = new Date(at);
  let months =
    (date.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    date.getUTCMonth() -
    start.getUTCMonth();
  if (monthsAfter(rotation.startsAt, months) > at) months--;
  return Math.max(0, months);
}
export const nextHandoff = (rotation: Rotation, at: number) =>
  at < rotation.startsAt
    ? rotation.startsAt
    : rotation.cadence === "monthly"
      ? monthsAfter(rotation.startsAt, shiftIndex(rotation, at) + 1)
      : rotation.startsAt + (shiftIndex(rotation, at) + 1) * cadenceDays(rotation) * DAY;
export function peopleOn(rotation: Rotation, at: number) {
  const count = rotation.participants.length;
  if (!count) return [];
  const index = shiftIndex(rotation, at);
  return Array.from(
    { length: Math.min(Math.max(1, rotation.atOnce), count) },
    (_, offset) => rotation.participants[(index + offset) % count],
  );
}
export function onCallAt(rotations: Rotation[], at: number, overrides: Override[] = []) {
  const base = rotationDuty(rotations, at);
  const cover = overrides.find((item) => at >= item.from && at < item.to);
  if (!cover) return base;
  return {
    primary: cover.userId as string | undefined,
    secondary: base.primary && base.primary !== cover.userId ? base.primary : base.secondary,
  };
}
export function rotationDuty(rotations: Rotation[], at: number) {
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
