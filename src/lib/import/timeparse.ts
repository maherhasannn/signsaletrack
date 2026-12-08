import type { DayCell } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

/* ───────── times ───────── */

function to24(h: number, min: number, ap: string | undefined, fallbackAp?: string) {
  const a = (ap || fallbackAp || "").toLowerCase();
  if (a.startsWith("p") && h < 12) h += 12;
  if (a.startsWith("a") && h === 12) h = 0;
  return `${pad(h)}:${pad(min)}`;
}

/** "11am -4pm", "10:30am - 4:30pm", "12pm - 5pm", "11-4" → {start,end}. */
export function parseTimeRange(raw: string): { start: string; end: string } | null {
  const s = raw.toLowerCase().replace(/\s+/g, "").replace(/[–—]/g, "-").replace(/to/g, "-");
  const m = /^(\d{1,2})(?::(\d{2}))?(a|am|p|pm)?-(\d{1,2})(?::(\d{2}))?(a|am|p|pm)?$/.exec(s);
  if (!m) return null;
  const h1 = Number(m[1]), m1 = Number(m[2] || 0), a1 = m[3];
  const h2 = Number(m[4]), m2 = Number(m[5] || 0), a2 = m[6];
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return null;
  let start: string, end: string;
  if (!a1 && !a2) {
    // "11-4": assume start is morning/midday and end is afternoon
    start = to24(h1, m1, h1 >= 7 && h1 <= 11 ? "am" : "pm");
    end = to24(h2, m2, "pm");
  } else {
    // "11-4pm": the first inherits the second's suffix only if that keeps start < end
    start = to24(h1, m1, a1 ?? (a2 && h1 <= h2 ? a2 : "am"));
    end = to24(h2, m2, a2 ?? a1);
  }
  if (start >= end) return null;
  return { start, end };
}

export function parseDayCell(raw: string): DayCell {
  const v = raw.trim();
  if (!v) return { kind: "missing" };
  if (/^(closed|off|n\/?a|-)$/i.test(v)) return { kind: "closed" };
  if (/^x$/i.test(v) || /^(yes|y|open)$/i.test(v)) return { kind: "marked" };
  const t = parseTimeRange(v);
  return t ? { kind: "shift", ...t } : { kind: "missing" };
}


export function formatDayCell(c: DayCell | undefined): string {
  if (!c) return "";
  if (c.kind === "closed") return "Closed";
  if (c.kind === "marked") return "x";
  if (c.kind === "missing") return "";
  const f = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    const ap = h >= 12 ? "pm" : "am";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m ? `${h12}:${pad(m)}${ap}` : `${h12}${ap}`;
  };
  return `${f(c.start)}-${f(c.end)}`;
}
