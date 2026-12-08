import "server-only";
import ExcelJS from "exceljs";
import { and, asc, eq, gte, lte, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import type { Ctx } from "./session";
import { slotScope } from "./scope";
import { attHours } from "./status";
import { hoursBetween, weekdayShort } from "./time";

export type ExportFilter = { from: string; to: string; dealId?: string; repId?: string; companyId?: string };

type DayRow = {
  date: string; deal: string; brand: string; storeNumber: string; location: string; city: string; state: string;
  company: string; contact: string; manager: string; walkers: number; workers: number;
  scheduled: number; billable: number; unapproved: number; open: number;
};

export async function buildRows(ctx: Ctx, f: ExportFilter): Promise<DayRow[]> {
  const conds: (SQL | undefined)[] = [slotScope(ctx), gte(t.slots.date, f.from), lte(t.slots.date, f.to)];
  if (f.dealId) conds.push(eq(t.deals.id, f.dealId));
  if (f.repId) conds.push(eq(t.dealStores.repMemberId, f.repId));
  if (f.companyId) conds.push(eq(t.dealStores.liquidatorCompanyId, f.companyId));
  const rows = await db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals, att: t.attendance })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .where(and(...conds))
    .orderBy(asc(t.slots.date), asc(t.stores.state), asc(t.stores.city));

  const members = await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(eq(t.members.orgId, ctx.org.id));
  const companies = await db.select().from(t.liquidatorCompanies).where(eq(t.liquidatorCompanies.orgId, ctx.org.id));
  const mName = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const cName = Object.fromEntries(companies.map((c) => [c.id, c.code]));

  const map = new Map<string, DayRow>();
  for (const r of rows) {
    const key = `${r.ds.id}|${r.slot.date}`;
    let d = map.get(key);
    if (!d) {
      d = {
        date: r.slot.date, deal: r.deal.name, brand: r.store.brand, storeNumber: r.store.storeNumber,
        location: r.store.locationName ?? "", city: r.store.city, state: r.store.state,
        company: r.ds.liquidatorCompanyId ? cName[r.ds.liquidatorCompanyId] ?? "" : "",
        contact: r.ds.liquidatorMemberId ? mName[r.ds.liquidatorMemberId] ?? "" : r.ds.consultantName ?? "",
        manager: r.ds.repMemberId ? mName[r.ds.repMemberId] ?? r.ds.repRaw ?? "" : r.ds.repRaw ?? "",
        walkers: 0, workers: 0, scheduled: 0, billable: 0, unapproved: 0, open: 0,
      };
      map.set(key, d);
    }
    d.walkers += 1;
    d.scheduled += hoursBetween(r.slot.startsAt, r.slot.endsAt);
    if (r.att && r.att.status !== "rejected") {
      d.workers += 1;
      const closed = !!(r.att.clockOutAt || r.att.adjustedOutAt);
      if (!closed) d.open += 1;
      else if (r.att.status === "approved") d.billable += attHours(r.att);
      else d.unapproved += attHours(r.att);
    }
  }
  return [...map.values()];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function buildWorkbook(ctx: Ctx, f: ExportFilter) {
  const rows = await buildRows(ctx, f);
  const wb = new ExcelJS.Workbook();
  wb.creator = "SignSaleTrack";
  wb.created = new Date();

  const head = (ws: ExcelJS.Worksheet) => {
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
  };

  const ws = wb.addWorksheet("Billable hours");
  ws.columns = [
    { header: "Date", key: "date", width: 12 },
    { header: "Day", key: "day", width: 6 },
    { header: "Deal", key: "deal", width: 30 },
    { header: "Brand", key: "brand", width: 20 },
    { header: "Store #", key: "storeNumber", width: 9 },
    { header: "Location", key: "location", width: 18 },
    { header: "City", key: "city", width: 18 },
    { header: "State", key: "state", width: 7 },
    { header: "Liquidator", key: "company", width: 11 },
    { header: "Liquidator contact", key: "contact", width: 20 },
    { header: "Manager", key: "manager", width: 18 },
    { header: "Walkers scheduled", key: "walkers", width: 10 },
    { header: "Walkers checked in", key: "workers", width: 10 },
    { header: "Scheduled hrs", key: "scheduled", width: 11 },
    { header: "Billable hrs (approved)", key: "billable", width: 13 },
    { header: "Billable / Scheduled", key: "ratio", width: 14 },
    { header: "Unapproved hrs", key: "unapproved", width: 11 },
    { header: "Still clocked in", key: "open", width: 10 },
  ];
  for (const d of rows) {
    ws.addRow({ ...d, day: weekdayShort(d.date), scheduled: r2(d.scheduled), billable: r2(d.billable), unapproved: r2(d.unapproved), ratio: `${r2(d.billable)} / ${r2(d.scheduled)}` });
  }
  const totalRow = ws.addRow({ date: "TOTAL", walkers: rows.reduce((n, d) => n + d.walkers, 0), workers: rows.reduce((n, d) => n + d.workers, 0), scheduled: r2(rows.reduce((n, d) => n + d.scheduled, 0)), billable: r2(rows.reduce((n, d) => n + d.billable, 0)), unapproved: r2(rows.reduce((n, d) => n + d.unapproved, 0)) });
  totalRow.font = { bold: true };
  ["scheduled", "billable", "unapproved"].forEach((k) => (ws.getColumn(k).numFmt = "0.00"));
  head(ws);

  const summary = (name: string, keyOf: (d: DayRow) => string, label: string) => {
    const s = wb.addWorksheet(name);
    s.columns = [
      { header: label, key: "k", width: 28 },
      { header: "Stores", key: "stores", width: 9 },
      { header: "Store-days", key: "days", width: 11 },
      { header: "Walkers scheduled", key: "walkers", width: 11 },
      { header: "Walkers checked in", key: "workers", width: 11 },
      { header: "Scheduled hrs", key: "scheduled", width: 12 },
      { header: "Billable hrs (approved)", key: "billable", width: 14 },
      { header: "Unapproved hrs", key: "unapproved", width: 12 },
    ];
    const g = new Map<string, { stores: Set<string>; days: number; walkers: number; workers: number; scheduled: number; billable: number; unapproved: number }>();
    for (const d of rows) {
      const k = keyOf(d) || "(none)";
      const v = g.get(k) ?? { stores: new Set(), days: 0, walkers: 0, workers: 0, scheduled: 0, billable: 0, unapproved: 0 };
      v.stores.add(`${d.brand}#${d.storeNumber}`);
      v.days++; v.walkers += d.walkers; v.workers += d.workers; v.scheduled += d.scheduled; v.billable += d.billable; v.unapproved += d.unapproved;
      g.set(k, v);
    }
    for (const [k, v] of [...g.entries()].sort()) {
      s.addRow({ k, stores: v.stores.size, days: v.days, walkers: v.walkers, workers: v.workers, scheduled: r2(v.scheduled), billable: r2(v.billable), unapproved: r2(v.unapproved) });
    }
    ["scheduled", "billable", "unapproved"].forEach((k) => (s.getColumn(k).numFmt = "0.00"));
    head(s);
  };
  summary("By manager", (d) => d.manager, "Manager");
  summary("By liquidator", (d) => [d.company, d.contact].filter(Boolean).join(" — "), "Liquidator");

  const info = wb.addWorksheet("About");
  info.addRows([
    ["SignSaleTrack billable hours export"],
    ["Period", `${f.from} to ${f.to}`],
    ["Generated", new Date().toISOString()],
    ["Generated by", ctx.member.name],
    [],
    ["Billable hrs = exact clock-in to clock-out time (including manager corrections) for APPROVED check-ins. No rounding, no cap."],
    ["Unapproved hrs = completed shifts still pending approval. Rejected check-ins are excluded."],
    ["Times are in each store's local time zone."],
  ]);
  info.getColumn(1).width = 22;

  return wb.xlsx.writeBuffer();
}
