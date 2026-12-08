import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

/** Convert a store-local date ("2026-11-27") + time ("11:00") into a UTC Date. */
export function localToUtc(dateStr: string, timeStr: string, timezone: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, timezone).getTime());
}

/** Today's date (YYYY-MM-DD) in a time zone. */
export function todayIn(timezone: string, now = new Date()) {
  return format(new TZDate(now, timezone), "yyyy-MM-dd");
}

export function fmtLocal(d: Date | string | null | undefined, timezone: string, pattern = "h:mm a") {
  if (!d) return "—";
  return format(new TZDate(new Date(d), timezone), pattern);
}

export function fmtTime12(t: string) {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")}${ampm}` : `${h12}${ampm}`;
}

export function hoursBetween(a: Date | null | undefined, b: Date | null | undefined) {
  if (!a || !b) return 0;
  return Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000);
}

export function fmtHours(h: number) {
  return (Math.round(h * 100) / 100).toFixed(2);
}

/** Enumerate YYYY-MM-DD dates inclusive. */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  const e = new Date(end + "T00:00:00Z");
  while (d <= e) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function weekdayShort(dateStr: string) {
  return new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

/** Date n days before now. */
export function daysAgo(n: number) {
  return new Date(Date.now() - n * 86_400_000);
}

export function isoDaysAgo(n: number) {
  return daysAgo(n).toISOString().slice(0, 10);
}
