import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { db, t } from "@/db";
import { slotScope } from "./scope";
import type { Ctx } from "./session";
import { readPhoto } from "./storage";
import { fmtLocal, fmtTime12, fmtHours } from "./time";
import { attHours } from "./status";
import { formatPhone } from "./phone";
import { consultantFor, reportsToBatch } from "./contacts";
import { CONTRACTOR_CLAUSE_EN } from "./defaults";

/**
 * Full verification record for one completed shift, as a PDF: times, hours, approval, flags,
 * contractor acknowledgment, every photo, every location ping (with map), and the audit history.
 * Used for finance disputes; the recipient doesn't need an account.
 */

const KIND_LABEL = { signin_sheet: "Sign-in sheet", signs: "Signs", signout_sheet: "Sign-out sheet" } as const;
const FLAG_LABEL: Record<string, string> = { no_gps: "No GPS", far: "Outside geofence", missed_ping: "Missed hourly check", long_shift: "Not clocked out 6h after start", late: "Checked in late" };

export type ShiftReport = { pdf: Uint8Array; filename: string; title: string; summary: string };

export async function loadShiftForReport(ctx: Ctx, attendanceId: string) {
  const [row] = await db
    .select({ att: t.attendance, slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals, worker: t.workers })
    .from(t.attendance)
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.workers, eq(t.workers.id, t.attendance.workerId))
    .where(and(eq(t.attendance.id, attendanceId), slotScope(ctx)));
  return row ?? null;
}

export const isCompleted = (att: { clockOutAt: Date | null; adjustedOutAt: Date | null }) => !!(att.clockOutAt || att.adjustedOutAt);

export async function buildShiftReport(ctx: Ctx, attendanceId: string): Promise<ShiftReport | null> {
  const row = await loadShiftForReport(ctx, attendanceId);
  if (!row) return null;
  const { att, slot, ds, store, deal, worker } = row;
  const tz = store.timezone;
  const geofence = ctx.org.settings.geofenceMeters;

  const photos = await db.select().from(t.photos).where(eq(t.photos.attendanceId, attendanceId)).orderBy(asc(t.photos.attempt), asc(t.photos.capturedAt));
  const pings = await db.select().from(t.pings).where(eq(t.pings.attendanceId, attendanceId)).orderBy(asc(t.pings.at));
  const history = await db.select().from(t.auditLog).where(and(eq(t.auditLog.entityType, "attendance"), eq(t.auditLog.entityId, attendanceId))).orderBy(asc(t.auditLog.createdAt));
  // Acceptance stamps can live on any of the walker's links for this deal (links get reissued):
  // use the most recent of each.
  const [link] = await db
    .select({ rulesAcceptedAt: sql<Date | null>`max(${t.workerLinks.rulesAcceptedAt})`, contractorAckAt: sql<Date | null>`max(${t.workerLinks.contractorAckAt})` })
    .from(t.workerLinks)
    .where(and(eq(t.workerLinks.workerId, worker.id), eq(t.workerLinks.dealId, deal.id)));
  const memberIds = [...new Set([...history.map((h) => h.actorMemberId), att.reviewedByMemberId, att.adjustedByMemberId, ds.liquidatorMemberId].filter((x): x is string => !!x))];
  const ms = memberIds.length ? await db.select({ id: t.members.id, name: t.members.name, phone: t.members.phone }).from(t.members).where(inArray(t.members.id, memberIds)) : [];
  const mById = Object.fromEntries(ms.map((m) => [m.id, m]));
  const manager = (await reportsToBatch([{ key: "x", ds, workerId: worker.id }])).x;
  const consultant = consultantFor(ds, mById);

  // Location events in time order, numbered for the map.
  const current = photos.filter((p) => p.attempt === att.attempt);
  const events = [
    ...current.map((p) => ({ at: p.capturedAt, ev: `${KIND_LABEL[p.kind]} photo`, lat: p.lat, lng: p.lng, d: p.distanceM, a: p.accuracy, kind: p.kind === "signout_sheet" ? "clockout" : "photo" })),
    ...pings.map((p) => ({ at: p.at, ev: "Location ping", lat: p.lat, lng: p.lng, d: p.distanceM, a: p.accuracy, kind: "ping" })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const doc = await PDFDocument.create();
  doc.setTitle(`Shift record — ${worker.name} — ${slot.date}`);
  doc.setProducer("SignSaleTrack");
  doc.setCreator("SignSaleTrack");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(doc, font, bold);

  // ── Header
  w.text("Shift verification record", { font: bold, size: 18 });
  w.text(`${ctx.org.name} · generated ${fmtLocal(new Date(), tz, "MMM d, yyyy h:mm a")} (${tzShort(tz)}) by ${ctx.member.name}`, { size: 9, color: GREY });
  w.gap(10);

  const hours = attHours(att, new Date());
  w.section("Shift");
  w.kv([
    ["Walker", worker.name],
    ["Name entered at check-in", att.nameEntered],
    ["Walker contact", [formatPhone(worker.phone), worker.email].filter(Boolean).join(" · ") || "—"],
    ["Deal", deal.name],
    ["Store", `${store.brand} #${store.storeNumber}${store.locationName ? ` · ${store.locationName}` : ""}`],
    ["Address", `${store.address}, ${store.city}, ${store.state}${store.zip ? ` ${store.zip}` : ""}`],
    ["Date", `${slot.date} (times in ${tzShort(tz)})`],
    ["Scheduled", `${fmtTime12(slot.startTime)} – ${fmtTime12(slot.endTime)}`],
    ["Checked in", `${fmtLocal(att.clockInAt, tz, "h:mm:ss a")}${att.adjustedInAt ? `  ->  adjusted to ${fmtLocal(att.adjustedInAt, tz)}` : ""}`],
    ["Clocked out", `${att.clockOutAt ? fmtLocal(att.clockOutAt, tz, "h:mm:ss a") : "—"}${att.adjustedOutAt ? `  ->  adjusted to ${fmtLocal(att.adjustedOutAt, tz)}` : ""}`],
    ["Billable hours", fmtHours(hours)],
    ...(att.adjustReason ? ([["Adjustment", `${mById[att.adjustedByMemberId ?? ""]?.name ?? "Manager"}: ${att.adjustReason}`]] as [string, string][]) : []),
    ["Approval", att.status === "approved" ? `Approved by ${mById[att.reviewedByMemberId ?? ""]?.name ?? "manager"}${att.reviewedAt ? ` on ${fmtLocal(att.reviewedAt, tz, "MMM d h:mm a")}` : ""}` : att.status === "rejected" ? `Rejected: ${att.rejectReason ?? "—"}` : "Pending"],
    ["Flags", att.flags.length ? att.flags.map((f) => FLAG_LABEL[f] ?? f).join(", ") : "None"],
    ["Reports to", manager ? `${manager.name} (${manager.role})${manager.phone ? ` · ${manager.phone}` : ""}` : "—"],
    ["Consultant", consultant ? `${consultant.name}${consultant.phone ? ` · ${consultant.phone}` : ""}` : "—"],
    ["Walker rules accepted", link?.rulesAcceptedAt ? fmtLocal(link.rulesAcceptedAt, tz, "MMM d, yyyy h:mm a") : "—"],
    ["Contractor acknowledgment", link?.contractorAckAt ? `Accepted ${fmtLocal(link.contractorAckAt, tz, "MMM d, yyyy h:mm a")}: "${CONTRACTOR_CLAUSE_EN}"` : "Not recorded (link issued before this was required)"],
  ]);

  // ── Map
  w.gap(6);
  w.section("Location history");
  const mapPoints = events.filter((e) => e.lat != null && e.lng != null).map((e, i) => ({ ...e, n: i + 1 }));
  const mapImg = await staticMap(doc, store, mapPoints);
  if (mapImg) w.image(mapImg, 300);
  else w.schematic(store, mapPoints, geofence);
  w.text(`Geofence: ${geofence} m around the store. Distances outside it are marked in red. Coordinates link to Google Maps.`, { size: 8, color: GREY });
  w.gap(4);

  // ── Location table
  let n = 0;
  w.table(
    ["#", "Time", "Event", "Distance", "Accuracy", "Coordinates"],
    [22, 60, 110, 60, 55, 205],
    events.map((e) => {
      const has = e.lat != null && e.lng != null;
      if (has) n++;
      return {
        cells: [has ? String(n) : "", fmtLocal(e.at, tz, "h:mm:ss a"), e.ev, has ? `${e.d ?? "?"} m` : "No GPS", e.a != null ? `±${Math.round(e.a)} m` : "—", has ? `${e.lat!.toFixed(6)}, ${e.lng!.toFixed(6)}` : "—"],
        red: (e.d ?? 0) > geofence,
        link: has ? `https://maps.google.com/?q=${e.lat},${e.lng}` : undefined,
      };
    }),
  );
  if (att.locationPurgedAt) w.text("Location history was deleted after the retention period.", { size: 8, color: GREY });

  // ── History
  if (history.length) {
    w.gap(8);
    w.section("Activity history");
    for (const h of history) {
      w.text(`${fmtLocal(h.createdAt, tz, "MMM d h:mm a")} · ${h.action.replace("attendance.", "")}${h.actorMemberId ? ` by ${mById[h.actorMemberId]?.name ?? "?"}` : " (walker)"}`, { size: 9 });
    }
  }

  // ── Photos: one per half page, with caption
  if (photos.length) {
    w.gap(10);
    w.section("Photos");
  }
  for (const p of photos) {
    const img = p.blobPath ? await loadImage(doc, p.blobPath) : null;
    w.photo(img, [
      `${KIND_LABEL[p.kind]}${p.attempt !== att.attempt ? ` (earlier attempt ${p.attempt})` : ""}`,
      `Taken ${fmtLocal(p.capturedAt, tz, "MMM d, yyyy h:mm:ss a")} (${tzShort(tz)})`,
      p.lat == null ? "No GPS" : `${p.distanceM ?? "?"} m from store · ±${Math.round(p.accuracy ?? 0)} m · ${p.lat.toFixed(6)}, ${p.lng!.toFixed(6)}`,
      !p.blobPath ? "Photo deleted after the retention period." : !img ? "Photo could not be embedded." : "",
    ].filter(Boolean));
  }

  w.footer(`${worker.name} · ${store.brand} #${store.storeNumber} · ${slot.date} · record ${att.id}`);

  const pdf = await doc.save();
  const safe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    pdf,
    filename: `shift-${slot.date}-${safe(worker.name)}-${safe(store.brand)}-${safe(store.storeNumber)}.pdf`,
    title: `${worker.name} — ${store.brand} #${store.storeNumber}, ${store.city} ${store.state} — ${slot.date}`,
    summary: `${worker.name} worked ${fmtHours(hours)} hrs at ${store.brand} #${store.storeNumber} (${store.address}, ${store.city}, ${store.state}) on ${slot.date}, deal "${deal.name}". Checked in ${fmtLocal(att.adjustedInAt ?? att.clockInAt, tz)}, out ${fmtLocal(att.adjustedOutAt ?? att.clockOutAt, tz)} (${tzShort(tz)}).`,
  };
}

/* ───────────────────────── helpers ───────────────────────── */

const GREY = rgb(0.42, 0.45, 0.5);
const RED = rgb(0.8, 0.1, 0.1);
const BLACK = rgb(0.06, 0.09, 0.16);
const PAGE: [number, number] = [612, 792]; // US Letter
const M = 40;

const tzShort = (tz: string) => tz.replace("America/", "").replace(/_/g, " ");

/** Standard PDF fonts only cover WinAnsi; swap/strip anything else so drawing never throws. */
function clean(s: string) {
  return s
    .replace(/[\t\r]/g, " ")
    .replace(/→/g, "->")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF—–•…€]/g, "?");
}

async function loadImage(doc: PDFDocument, blobPath: string): Promise<PDFImage | null> {
  try {
    const f = await readPhoto(blobPath);
    if (!f) return null;
    const bytes = new Uint8Array(f.body instanceof Buffer ? f.body : await new Response(f.body as ReadableStream).arrayBuffer());
    try {
      return await doc.embedJpg(bytes);
    } catch {
      return await doc.embedPng(bytes);
    }
  } catch {
    return null;
  }
}

/** Real map via Google Static Maps when the server key allows it; otherwise null (we draw a schematic). */
async function staticMap(doc: PDFDocument, store: { lat: number | null; lng: number | null }, pts: { lat: number | null; lng: number | null; n: number; d: number | null; kind: string }[]) {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key || (!pts.length && store.lat == null)) return null;
  const parts = ["size=640x360", "scale=2", "maptype=roadmap"];
  if (store.lat != null && store.lng != null) parts.push(`markers=${encodeURIComponent(`color:orange|label:S|${store.lat},${store.lng}`)}`);
  for (const p of pts.slice(0, 60)) {
    const color = p.kind === "clockout" ? "purple" : p.kind === "photo" ? "blue" : "green";
    parts.push(`markers=${encodeURIComponent(`size:small|color:${color}|${p.lat},${p.lng}`)}`);
  }
  if (pts.length > 1) parts.push(`path=${encodeURIComponent(`color:0x2563ebaa|weight:2|${pts.slice(0, 100).map((p) => `${p.lat},${p.lng}`).join("|")}`)}`);
  try {
    const r = await fetch(`https://maps.googleapis.com/maps/api/staticmap?${parts.join("&")}&key=${key}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/png")) return null;
    return await doc.embedPng(new Uint8Array(await r.arrayBuffer()));
  } catch {
    return null;
  }
}

type Opts = { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number };

class Writer {
  page: PDFPage;
  y: number;
  pages: PDFPage[] = [];
  constructor(private doc: PDFDocument, private font: PDFFont, private bold: PDFFont) {
    this.page = this.newPage();
    this.y = PAGE[1] - M;
  }
  private newPage() {
    const p = this.doc.addPage(PAGE);
    this.pages.push(p);
    this.page = p;
    this.y = PAGE[1] - M;
    return p;
  }
  ensure(h: number) {
    if (this.y - h < M + 20) this.newPage();
  }
  gap(h: number) {
    this.y -= h;
  }
  wrap(s: string, font: PDFFont, size: number, width: number) {
    const out: string[] = [];
    for (const para of clean(s).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(tryLine, size) <= width) line = tryLine;
        else {
          if (line) out.push(line);
          line = word;
        }
      }
      out.push(line);
    }
    return out;
  }
  text(s: string, o: Opts = {}) {
    const font = o.font ?? this.font, size = o.size ?? 10, x = o.x ?? M;
    for (const line of this.wrap(s, font, size, PAGE[0] - x - M)) {
      this.ensure(size + 4);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: o.color ?? BLACK });
      this.y -= size + 4;
    }
  }
  section(title: string) {
    this.ensure(40);
    this.page.drawLine({ start: { x: M, y: this.y - 2 }, end: { x: PAGE[0] - M, y: this.y - 2 }, thickness: 0.5, color: rgb(0.85, 0.87, 0.9) });
    this.y -= 6;
    this.text(title, { font: this.bold, size: 12 });
    this.y -= 2;
  }
  kv(rows: [string, string][]) {
    const kw = 150, size = 9.5;
    for (const [k, v] of rows) {
      const lines = this.wrap(v, this.font, size, PAGE[0] - M * 2 - kw);
      this.ensure(lines.length * (size + 3) + 2);
      this.page.drawText(clean(k), { x: M, y: this.y - size, size, font: this.bold, color: GREY });
      for (const l of lines) {
        this.page.drawText(l, { x: M + kw, y: this.y - size, size, font: this.font, color: BLACK });
        this.y -= size + 3;
      }
      this.y -= 2;
    }
  }
  image(img: PDFImage, maxH: number) {
    const maxW = PAGE[0] - M * 2;
    const s = Math.min(maxW / img.width, maxH / img.height);
    const wd = img.width * s, ht = img.height * s;
    this.ensure(ht + 6);
    this.page.drawImage(img, { x: M, y: this.y - ht, width: wd, height: ht });
    this.y -= ht + 6;
  }
  /** Vector map: store at centre, geofence ring, numbered points (equirectangular metres). */
  schematic(store: { lat: number | null; lng: number | null }, pts: { lat: number | null; lng: number | null; n: number; d: number | null; kind: string }[], geofence: number) {
    const W = PAGE[0] - M * 2, H = 260;
    this.ensure(H + 8);
    const top = this.y, cx = M + W / 2, cy = top - H / 2;
    this.page.drawRectangle({ x: M, y: top - H, width: W, height: H, color: rgb(0.97, 0.98, 0.99), borderColor: rgb(0.85, 0.87, 0.9), borderWidth: 0.5 });
    const ref = store.lat != null && store.lng != null ? { lat: store.lat, lng: store.lng } : pts.length ? { lat: pts[0].lat!, lng: pts[0].lng! } : null;
    if (!ref) {
      this.page.drawText("No GPS locations recorded.", { x: cx - 60, y: cy, size: 10, font: this.font, color: GREY });
      this.y -= H + 6;
      return;
    }
    const k = Math.cos((ref.lat * Math.PI) / 180);
    const xy = (lat: number, lng: number) => ({ x: (lng - ref.lng) * 111_320 * k, y: (lat - ref.lat) * 110_540 });
    const coords = pts.map((p) => ({ ...p, ...xy(p.lat!, p.lng!) }));
    // Zoom to the points (min 12 m) so close-together points stay readable; the geofence ring is
    // drawn only when it fits in view.
    const extent = Math.max(12, ...coords.map((c) => Math.max(Math.abs(c.x), Math.abs(c.y)) * 1.3));
    const scale = Math.min(W, H) / 2 / extent;
    if (geofence * scale <= Math.max(W, H) / 2) {
      this.page.drawCircle({ x: cx, y: cy, size: geofence * scale, borderColor: rgb(0.92, 0.35, 0.05), borderWidth: 1, borderDashArray: [4, 3], opacity: 0, borderOpacity: 0.8 });
    } else {
      this.page.drawText(`All points within ${Math.round(extent)} m of the store (geofence ${geofence} m is outside this view)`, { x: M + 6, y: top - H + 6, size: 7, font: this.font, color: GREY });
    }
    // Scale bar: 1/4 of the view radius
    const barM = Math.max(1, Math.round(extent / 4));
    this.page.drawLine({ start: { x: M + W - 16 - barM * scale, y: top - H + 10 }, end: { x: M + W - 16, y: top - H + 10 }, thickness: 1.2, color: GREY });
    this.page.drawText(`${barM} m`, { x: M + W - 16 - barM * scale, y: top - H + 14, size: 7, font: this.font, color: GREY });
    this.page.drawText("N ^", { x: M + 6, y: top - 14, size: 8, font: this.bold, color: GREY });
    // Path
    for (let i = 1; i < coords.length; i++) {
      this.page.drawLine({ start: { x: cx + coords[i - 1].x * scale, y: cy + coords[i - 1].y * scale }, end: { x: cx + coords[i].x * scale, y: cy + coords[i].y * scale }, thickness: 0.6, color: rgb(0.15, 0.39, 0.92), opacity: 0.5 });
    }
    // Store
    if (store.lat != null) {
      this.page.drawRectangle({ x: cx - 5, y: cy - 5, width: 10, height: 10, color: rgb(0.92, 0.35, 0.05) });
      this.page.drawText("Store", { x: cx + 7, y: cy - 3, size: 7, font: this.bold, color: rgb(0.92, 0.35, 0.05) });
    }
    for (const c of coords) {
      const far = (c.d ?? 0) > geofence;
      const color = far ? RED : c.kind === "clockout" ? rgb(0.45, 0.2, 0.75) : c.kind === "photo" ? rgb(0.15, 0.39, 0.92) : rgb(0.05, 0.6, 0.4);
      const px = cx + c.x * scale, py = cy + c.y * scale;
      this.page.drawCircle({ x: px, y: py, size: 3.2, color });
      this.page.drawText(String(c.n), { x: px + 4, y: py + 2, size: 6.5, font: this.font, color });
    }
    this.y -= H + 4;
    this.text("Blue = check-in photos · Green = hourly pings · Purple = clock-out · Red = outside geofence. Numbers match the table below.", { size: 7.5, color: GREY });
  }
  table(head: string[], widths: number[], rows: { cells: string[]; red?: boolean; link?: string }[]) {
    const size = 8, rowH = size + 5;
    const drawHead = () => {
      let x = M;
      head.forEach((h, i) => { this.page.drawText(h, { x, y: this.y - size, size, font: this.bold, color: GREY }); x += widths[i]; });
      this.y -= rowH;
    };
    this.ensure(rowH * 2);
    drawHead();
    for (const r of rows) {
      if (this.y - rowH < M + 20) { this.newPage(); drawHead(); }
      let x = M;
      r.cells.forEach((c, i) => {
        this.page.drawText(clean(c), { x, y: this.y - size, size, font: this.font, color: r.red && i === 3 ? RED : BLACK });
        x += widths[i];
      });
      if (r.link) {
        // Make the coordinates clickable (opens Google Maps).
        const x0 = M + widths.slice(0, 5).reduce((a, b) => a + b, 0);
        const annot = this.doc.context.obj({
          Type: "Annot", Subtype: "Link", Rect: [x0, this.y - rowH + 2, x0 + widths[5], this.y], Border: [0, 0, 0],
          A: { Type: "Action", S: "URI", URI: PDFString.of(r.link) },
        });
        this.page.node.addAnnot(this.doc.context.register(annot));
      }
      this.y -= rowH;
    }
  }
  photo(img: PDFImage | null, caption: string[]) {
    const maxW = PAGE[0] - M * 2, maxH = 300;
    const s = img ? Math.min(maxW / img.width, maxH / img.height) : 0;
    const ht = img ? img.height * s : 0;
    this.ensure(ht + caption.length * 13 + 20);
    if (img) {
      const wd = img.width * s;
      this.page.drawImage(img, { x: M + (maxW - wd) / 2, y: this.y - ht, width: wd, height: ht });
      this.y -= ht + 6;
    }
    caption.forEach((c, i) => this.text(c, { font: i === 0 ? this.bold : this.font, size: i === 0 ? 10 : 9, color: i === 0 ? BLACK : GREY }));
    this.y -= 10;
  }
  footer(s: string) {
    const total = this.pages.length;
    this.pages.forEach((p, i) => {
      p.drawText(clean(`${s} · page ${i + 1} of ${total}`), { x: M, y: 22, size: 7, font: this.font, color: GREY });
    });
  }
}
