import ExcelJS from "exceljs";
import { dateRange } from "../time";
import { guessCountry } from "../geo";
import type { DayCell, Draft, DraftRow } from "./types";
import { parseDayCell } from "./timeparse";

/* ───────── cell helpers ───────── */

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if ("hyperlink" in v) return String((v as { hyperlink: string }).hyperlink);
    return "";
  }
  return String(v);
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/[.:]/g, "").trim();

/* ───────── header synonyms ───────── */

type Field =
  | "storeNumber" | "brand" | "banner" | "locationName" | "address" | "city" | "state" | "zip"
  | "co" | "consultant" | "phone" | "email" | "walkers" | "discount" | "rep";

const SYNONYMS: Record<Field, string[]> = {
  storeNumber: ["store #", "store no", "store number", "store", "store num", "str #", "location #"],
  brand: ["brand"],
  banner: ["banner"],
  locationName: ["loc name", "location name", "location", "mall", "center"],
  address: ["address", "street", "street address", "address 1"],
  city: ["city", "town"],
  state: ["st", "state", "province", "prov"],
  zip: ["zip", "zip code", "postal", "postal code", "zipcode"],
  co: ["co", "company", "liquidator", "liq"],
  consultant: ["consultant/dm", "consultant", "supervisor", "dm", "consultant / dm"],
  phone: ["phone", "cell", "mobile", "consultant phone"],
  email: ["email", "e-mail", "consultant email"],
  walkers: ["number of walkers", "walkers", "# walkers", "walkers needed", "# of walkers", "headcount"],
  discount: ["discount message", "discount", "message", "sign message"],
  rep: ["rep", "regional", "regional manager", "manager", "rm"],
};

function matchField(header: string): Field | null {
  const h = norm(header);
  if (!h) return null;
  for (const [field, list] of Object.entries(SYNONYMS) as [Field, string[]][]) {
    if (list.includes(h)) return field;
  }
  return null;
}

/* ───────── dates ───────── */

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/**
 * Find a date range like "NOVEMBER 23-29, 2026", "FEB 13-16 2026", "NOV 30 - DEC 6, 2026", "NOV 6-8".
 * Year defaults to `fallbackYear` when absent.
 */
export function findDateRange(text: string, fallbackYear?: number): { start: string; end: string } | null {
  const s = text.replace(/[–—]/g, "-");
  const mon = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  // Month D - Month D, YYYY
  let m = new RegExp(`${mon}\\.?\\s+(\\d{1,2})\\s*-\\s*${mon}\\.?\\s+(\\d{1,2}),?\\s*(\\d{4})?`, "i").exec(s);
  if (m) {
    const y = m[5] ? Number(m[5]) : fallbackYear;
    if (!y) return null;
    const m1 = MONTHS[m[1].toLowerCase()];
    const m2 = MONTHS[m[3].toLowerCase()];
    const y1 = m2 < m1 ? y - 1 : y;
    return { start: iso(y1, m1, Number(m[2])), end: iso(y, m2, Number(m[4])) };
  }
  // Month D-D, YYYY
  m = new RegExp(`${mon}\\.?\\s+(\\d{1,2})\\s*-\\s*(\\d{1,2}),?\\s*(\\d{4})?`, "i").exec(s);
  if (m) {
    const y = m[4] ? Number(m[4]) : fallbackYear;
    if (!y) return null;
    const mo = MONTHS[m[1].toLowerCase()];
    return { start: iso(y, mo, Number(m[2])), end: iso(y, mo, Number(m[3])) };
  }
  return null;
}

/** Header like "Monday 11/23", "Fri 11/27", "11/27/2026" → ISO date. */
function headerDate(header: string, year: number | undefined): string | null {
  const m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(header);
  if (!m) return null;
  let y = m[3] ? Number(m[3]) : year;
  if (!y) return null;
  if (y < 100) y += 2000;
  return iso(y, Number(m[1]), Number(m[2]));
}

/* ───────── main ───────── */

export async function parseWorkbook(buf: ArrayBuffer, fileName: string): Promise<Draft> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const notes: string[] = [];

  // Pick the visible sheet with the most rows.
  const sheets = wb.worksheets.filter((s) => s.state === "visible");
  const ws = sheets.sort((a, b) => b.actualRowCount - a.actualRowCount)[0];
  if (!ws) throw new Error("No visible worksheet found");

  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const vals: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => {
      vals[c - 1] = cellText(cell.value).trim();
    });
    rows[n - 1] = vals;
  });

  // Header row = the row (within the first 20) matching the most known fields.
  let headerIdx = -1, best = 0;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const r = rows[i] || [];
    const fields = new Set(r.map((h) => matchField(h || "")).filter(Boolean));
    if (fields.size > best) { best = fields.size; headerIdx = i; }
  }
  if (headerIdx < 0 || best < 3) throw new Error("Couldn't find a header row (expected columns like Store #, Address, City, ST, REP).");
  const header = rows[headerIdx];

  // Title text above the header + file name → deal date range, brand.
  const titleText = rows.slice(0, headerIdx).flat().filter(Boolean).join("  ");
  const yearHint = Number((/(20\d{2})/.exec(fileName + " " + titleText) || [])[1]) || undefined;
  const range = findDateRange(titleText, yearHint) || findDateRange(fileName, yearHint);
  if (range) notes.push(`Deal dates read from ${findDateRange(titleText, yearHint) ? "the sheet title" : "the file name"}: ${range.start} → ${range.end}.`);
  else notes.push("No deal dates found in the title or file name — set them below.");

  const baseName = fileName.replace(/\.xlsx?$/i, "").trim();
  const brandGuess = (() => {
    const longTitle = rows.slice(0, headerIdx).flat().find((v) => v && v.length > 3 && !findDateRange(v, yearHint) && !/please|include/i.test(v));
    if (longTitle) return longTitle;
    const m = /^(.*?)\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.exec(baseName);
    return m ? m[1].trim() : baseName;
  })();

  // Map columns.
  const col: Partial<Record<Field, number>> = {};
  const dayCols: { idx: number; date: string }[] = [];
  const unmapped: string[] = [];
  header.forEach((h, idx) => {
    if (!h) return;
    const f = matchField(h);
    if (f && col[f] === undefined) { col[f] = idx; return; }
    const d = headerDate(h, yearHint);
    if (d) { dayCols.push({ idx, date: d }); return; }
    if (!f) unmapped.push(h);
  });
  if (dayCols.length) notes.push(`Found ${dayCols.length} dated day columns with shift times.`);
  else notes.push("No dated day columns with times — fill in shift times for each day below.");
  if (unmapped.length) notes.push(`Ignored columns: ${[...new Set(unmapped)].slice(0, 12).join(", ")}${unmapped.length > 12 ? "…" : ""}.`);

  let startDate = range?.start ?? null;
  let endDate = range?.end ?? null;
  if (dayCols.length) {
    const ds = dayCols.map((d) => d.date).sort();
    startDate = startDate && startDate < ds[0] ? startDate : ds[0];
    endDate = endDate && endDate > ds[ds.length - 1] ? endDate : ds[ds.length - 1];
  }
  const dates = startDate && endDate ? dateRange(startDate, endDate) : [];

  const get = (r: string[], f: Field) => (col[f] !== undefined ? (r[col[f]!] || "").trim() : "");

  const out: DraftRow[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const storeNumber = get(r, "storeNumber");
    const address = get(r, "address");
    if (!storeNumber && !address) continue; // blank / footer rows
    const state = get(r, "state").toUpperCase();
    const country = state ? guessCountry(state) : "US";
    let zip = get(r, "zip");
    if (country === "US" && /^\d{3,4}$/.test(zip)) zip = zip.padStart(5, "0"); // Excel dropped leading zeros
    const walkersRaw = get(r, "walkers");
    const walkers = /^\d+$/.test(walkersRaw) ? Number(walkersRaw) : null;

    const days: Record<string, DayCell> = {};
    for (const d of dates) days[d] = { kind: "missing" };
    for (const dc of dayCols) days[dc.date] = parseDayCell(r[dc.idx] || "");

    out.push({
      key: `${i}`,
      include: true,
      storeNumber,
      brand: get(r, "brand") || brandGuess,
      locationName: get(r, "locationName"),
      address,
      city: get(r, "city"),
      state,
      zip,
      country,
      liquidatorCode: get(r, "co").toUpperCase(),
      consultantName: get(r, "consultant"),
      consultantPhone: get(r, "phone"),
      consultantEmail: get(r, "email").toLowerCase(),
      liquidatorMemberId: null,
      createContact: false,
      rep: get(r, "rep").toUpperCase(),
      walkers,
      discountMessage: get(r, "discount"),
      banner: get(r, "banner"),
      days,
    });
  }
  if (!out.length) throw new Error("No store rows found under the header.");
  notes.push(`${out.length} store rows found.`);

  return {
    fileName,
    name: baseName,
    brand: brandGuess,
    startDate,
    endDate,
    dates,
    rows: out,
    notes,
    unmappedColumns: [...new Set(unmapped)],
  };
}
