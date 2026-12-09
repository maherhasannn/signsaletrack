import ExcelJS from "exceljs";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db, t } from "@/db";
import { getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/platform";
import { attHours } from "@/lib/status";
import { fmtLocal } from "@/lib/time";

/** Super-admin: hours for selected workers in an org, one row per shift, plus per-worker totals. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || !isSuperAdmin(s.user.email)) return new Response("Forbidden", { status: 403 });
  const f = await req.formData();
  const orgId = String(f.get("orgId") || "");
  const ids = String(f.get("workerIds") || "").split(",").filter(Boolean).slice(0, 5000);
  const from = String(f.get("from") || "");
  const to = String(f.get("to") || "");
  if (!ids.length || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return new Response("Invalid request", { status: 400 });
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!org) return new Response("Not found", { status: 404 });

  const rows = await db
    .select({ slot: t.slots, store: t.stores, deal: t.deals, att: t.attendance, worker: t.workers })
    .from(t.attendance)
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.workers, eq(t.workers.id, t.attendance.workerId))
    .where(and(eq(t.deals.orgId, orgId), inArray(t.attendance.workerId, ids), gte(t.slots.date, from), lte(t.slots.date, to)))
    .orderBy(asc(t.workers.name), asc(t.slots.date));

  const wb = new ExcelJS.Workbook();
  const head = (ws: ExcelJS.Worksheet) => {
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  const ws = wb.addWorksheet("Shifts");
  ws.columns = [
    { header: "Worker", key: "worker", width: 24 }, { header: "Phone", key: "phone", width: 15 }, { header: "Date", key: "date", width: 12 },
    { header: "Deal", key: "deal", width: 28 }, { header: "Store", key: "store", width: 30 }, { header: "In", key: "in", width: 10 },
    { header: "Out", key: "out", width: 10 }, { header: "Status", key: "status", width: 11 }, { header: "Hours", key: "hours", width: 9 },
  ];
  const totals = new Map<string, { name: string; shifts: number; approved: number; unapproved: number }>();
  for (const r of rows) {
    const tz = r.store.timezone;
    const closed = !!(r.att.clockOutAt || r.att.adjustedOutAt);
    const h = closed ? Math.round(attHours(r.att) * 100) / 100 : 0;
    ws.addRow({
      worker: r.worker.name, phone: r.worker.phone ?? "", date: r.slot.date, deal: r.deal.name,
      store: `${r.store.brand} #${r.store.storeNumber} ${r.store.city}, ${r.store.state}`,
      in: fmtLocal(r.att.adjustedInAt ?? r.att.clockInAt, tz), out: closed ? fmtLocal(r.att.adjustedOutAt ?? r.att.clockOutAt, tz) : "open",
      status: r.att.status, hours: r.att.status === "rejected" ? 0 : h,
    });
    const tot = totals.get(r.worker.id) ?? { name: r.worker.name, shifts: 0, approved: 0, unapproved: 0 };
    if (r.att.status !== "rejected") {
      tot.shifts++;
      if (r.att.status === "approved") tot.approved += h;
      else tot.unapproved += h;
    }
    totals.set(r.worker.id, tot);
  }
  ws.getColumn("hours").numFmt = "0.00";
  head(ws);
  const sum = wb.addWorksheet("By worker");
  sum.columns = [{ header: "Worker", key: "name", width: 26 }, { header: "Shifts", key: "shifts", width: 9 }, { header: "Approved hrs", key: "approved", width: 14 }, { header: "Unapproved hrs", key: "unapproved", width: 15 }];
  for (const v of [...totals.values()].sort((a, b) => a.name.localeCompare(b.name))) sum.addRow({ ...v, approved: Math.round(v.approved * 100) / 100, unapproved: Math.round(v.unapproved * 100) / 100 });
  head(sum);

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${org.slug}-worker-hours-${from}-to-${to}.xlsx"`,
    },
  });
}
