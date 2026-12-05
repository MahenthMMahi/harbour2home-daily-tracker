import { TIMEZONE, type DatePreset, type DateRange } from "./types.js";

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function tzParts(date: Date) {
  const key = "parts";
  let fmt = formatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });
    formatterCache.set(key, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function businessDate(date = new Date()): string {
  const p = tzParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function nowIso(date = new Date()): string {
  return date.toISOString();
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date(iso));
}

export function weekdayName(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 30));
  return new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, weekday: "long" }).format(utc);
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function startOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  return addDays(dateStr, mondayOffset);
}

function startOfMonth(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

function startOfYear(dateStr: string): string {
  return `${dateStr.slice(0, 4)}-01-01`;
}

function lastDayOfMonth(year: number, month: number): string {
  const dt = new Date(Date.UTC(year, month, 0));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function resolveRange(preset: DatePreset, custom?: DateRange, today = businessDate()): DateRange {
  if (preset === "custom" && custom) return custom;
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "this_week":
      return { from: startOfWeek(today), to: today };
    case "last_week": {
      const thisStart = startOfWeek(today);
      const lastStart = addDays(thisStart, -7);
      return { from: lastStart, to: addDays(thisStart, -1) };
    }
    case "this_month":
      return { from: startOfMonth(today), to: today };
    case "last_month": {
      const [y, m] = today.split("-").map(Number);
      const ly = m === 1 ? y - 1 : y;
      const lm = m === 1 ? 12 : m - 1;
      return { from: `${ly}-${pad(lm)}-01`, to: lastDayOfMonth(ly, lm) };
    }
    case "this_year":
      return { from: startOfYear(today), to: today };
    default:
      return { from: today, to: today };
  }
}

export function inRange(dateStr: string, range: DateRange): boolean {
  return dateStr >= range.from && dateStr <= range.to;
}

export function eachDate(range: DateRange): string[] {
  const out: string[] = [];
  let cur = range.from;
  while (cur <= range.to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function datetimeLocalValue(date = new Date()): string {
  const p = tzParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function fromDatetimeLocal(value: string): { businessDate: string; timestamp: string } {
  const [datePart, timePart] = value.split("T");
  const [h, min] = (timePart ?? "00:00").split(":").map(Number);
  const isoGuess = new Date(`${datePart}T${pad(h)}:${pad(min)}:00+05:30`);
  return { businessDate: datePart, timestamp: isoGuess.toISOString() };
}
