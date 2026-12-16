import Link from "next/link";
import { and, asc, eq, inArray, desc, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { ContactLine, Empty, PageHeader, Stat } from "@/components/ui";
import { consultantFor, reportsToBatch } from "@/lib/contacts";
import { slotStatus, STATUS_META, attHours, type SlotStatus } from "@/lib/status";
import { fmtLocal, fmtTime12, todayIn, fmtHours } from "@/lib/time";
import { ShiftMap, type MapPoint } from "@/components/shift-map";
import { AutoRefresh, DayPicker, RepSelect } from "./live-client";

export const metadata = { title: "Live" };

export default async function LivePage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const isLiq = ctx.member.role === "liquidator";
  const now = new Date();
  const refDay = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : null;
  const dealFilter = typeof sp.deal === "string" ? sp.deal : "";
  const repFilter = typeof sp.rep === "string" ? sp.rep : "";
  const statusFilter = typeof sp.status === "string" ? sp.status : "";

  // Candidate dates (store-local "today" can differ across time zones).
  const d0 = refDay ?? now.toISOString().slice(0, 10);
  const around = [-1, 0, 1].map((o) => new Date(new Date(d0 + "T12:00:00Z").getTime() + o * 86_400_000).toISOString().slice(0, 10));

  const rows = await db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals, att: t.attendance, worker: t.workers })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .leftJoin(t.workers, eq(t.workers.id, t.slots.workerId))
    .where(and(slotScope(ctx), inArray(t.slots.date, around), eq(t.deals.status, "published")))
    .orderBy(asc(t.stores.state), asc(t.stores.city), asc(t.slots.position));

  const today = rows.filter((r) => r.slot.date === (refDay ?? todayIn(r.store.timezone, now)));
  const scoped = today.filter((r) => (!dealFilter || r.deal.id === dealFilter) && (!repFilter || r.ds.repMemberId === repFilter));
  const withStatus = scoped.map((r) => ({ ...r, st: slotStatus(r.slot, r.att, now, ctx.org.settings.noShowMinutes) }));
  const visible = isLiq ? withStatus.filter((r) => r.att?.status === "approved") : withStatus;
  const filtered = statusFilter ? visible.filter((r) => r.st === statusFilter) : visible;

  const count = (s: SlotStatus[]) => visible.filter((r) => s.includes(r.st)).length;
  const deals = [...new Map(today.map((r) => [r.deal.id, r.deal.name])).entries()];
  const repIds = [...new Set(today.map((r) => r.ds.repMemberId).filter(Boolean))] as string[];
  const reps = repIds.length && !isLiq ? await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(inArray(t.members.id, repIds)) : [];

  // Consultants: % of the selected day's shifts that have a walker assigned (not the whole deal).
  const dayFilled = scoped.filter((r) => r.slot.workerId).length;
  const dayPct = scoped.length ? Math.round((100 * dayFilled) / scoped.length) : null;

  // Who each walker reports to (shown to consultants) and each store's consultant (shown to managers).
  const reportsTo = isLiq ? await reportsToBatch(filtered.map((r) => ({ key: r.slot.id, ds: r.ds, workerId: r.slot.workerId }))) : {};
  const liqIds = [...new Set(scoped.map((r) => r.ds.liquidatorMemberId).filter((x): x is string => !!x))];
  const liqMembers = !isLiq && liqIds.length ? await db.select({ id: t.members.id, name: t.members.name, phone: t.members.phone }).from(t.members).where(inArray(t.members.id, liqIds)) : [];
  const liqById = Object.fromEntries(liqMembers.map((m) => [m.id, m]));

  // Live map: latest location of everyone currently on site.
  const activeIds = visible.filter((r) => r.att && !r.att.clockOutAt && r.att.status !== "rejected").map((r) => r.att!.id);
  const lastPings = activeIds.length
    ? await db
        .selectDistinctOn([t.pings.attendanceId], { attendanceId: t.pings.attendanceId, lat: t.pings.lat, lng: t.pings.lng, at: t.pings.at, d: t.pings.distanceM })
        .from(t.pings)
        .where(and(inArray(t.pings.attendanceId, activeIds), sql`${t.pings.lat} is not null`))
        .orderBy(t.pings.attendanceId, desc(t.pings.at))
    : [];
  const pingBy = Object.fromEntries(lastPings.map((p) => [p.attendanceId, p]));
  const points: MapPoint[] = visible
    .filter((r) => r.att && pingBy[r.att.id])
    .map((r) => {
      const p = pingBy[r.att!.id];
      return { lat: p.lat!, lng: p.lng!, kind: "checkin" as const, label: `${r.worker?.name} · #${r.store.storeNumber} ${r.store.city} · ${fmtLocal(p.at, r.store.timezone)}`, far: (p.d ?? 0) > ctx.org.settings.geofenceMeters };
    });

  const q = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(refDay ? { date: refDay } : {}), ...(dealFilter ? { deal: dealFilter } : {}), ...(repFilter ? { rep: repFilter } : {}), ...(statusFilter ? { status: statusFilter } : {}), ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `?${p.toString()}`;
  };

  return (
    <div className="space-y-6">
      <AutoRefresh seconds={60} />
      <PageHeader
        title={refDay ? `Shifts on ${refDay}` : "Live today"}
        subtitle={isLiq ? "Approved check-ins at your stores (last 14 days available)." : "Updates every minute. Times shown in each store's local time."}
        actions={<DayPicker value={refDay ?? ""} />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {!isLiq && <Stat label="Scheduled" value={visible.length} />}
        {isLiq && <Stat label={refDay ? "Shifts filled (day)" : "Shifts filled today"} value={dayPct === null ? "—" : `${dayPct}%`} tone="text-brand-700" />}
        <Stat label="On site" value={count(["on_post"])} tone="text-emerald-700" />
        {!isLiq && <Stat label="Pending approval" value={count(["pending"])} tone="text-amber-600" />}
        {!isLiq && <Stat label="Late / no-show" value={count(["late", "no_show"])} tone="text-red-600" />}
        <Stat label="Clocked out" value={count(["done"])} tone="text-violet-700" />
        {!isLiq && <Stat label="Unfilled" value={count(["open"])} tone="text-slate-500" />}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {deals.length > 1 && (
          <>
            <Link href={q({ deal: "" })} className={`rounded-full px-3 py-1 ${!dealFilter ? "bg-slate-900 text-white" : "border bg-white"}`}>All deals</Link>
            {deals.map(([id, name]) => <Link key={id} href={q({ deal: id })} className={`rounded-full px-3 py-1 ${dealFilter === id ? "bg-slate-900 text-white" : "border bg-white"}`}>{name}</Link>)}
          </>
        )}
        {ctx.member.role === "owner" && reps.length > 1 && <RepSelect reps={reps} value={repFilter} />}
        {!isLiq && (
          <div className="flex flex-wrap gap-1">
            {(["", "pending", "on_post", "late", "no_show", "done", "open"] as const).map((s) => (
              <Link key={s} href={q({ status: s })} className={`rounded px-2 py-1 text-xs ${statusFilter === s ? "bg-brand-600 text-white" : "bg-slate-100"}`}>{s ? STATUS_META[s].label : "All"}</Link>
            ))}
          </div>
        )}
      </div>

      {points.length > 0 && (
        <div className="card p-3">
          <ShiftMap points={points} height={320} />
        </div>
      )}

      {filtered.length === 0 ? (
        <Empty>{isLiq ? "No approved check-ins for this day yet." : "No shifts match."}</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Store</th><th>Shift</th><th>Worker</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th></tr></thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.slot.id} className="hover:bg-slate-50">
                  <td><div className="font-medium">#{r.store.storeNumber} {r.store.city}, {r.store.state}</div><div className="text-xs text-slate-500">{r.deal.name}</div>{!isLiq && <ContactLine label="Consultant" c={consultantFor(r.ds, liqById)} />}</td>
                  <td className="whitespace-nowrap text-sm">{fmtTime12(r.slot.startTime)}–{fmtTime12(r.slot.endTime)}</td>
                  <td>{r.att ? <Link href={`/dashboard/shifts/${r.att.id}`} className="text-brand-700 hover:underline">{r.worker?.name}</Link> : r.worker?.name ?? <Link href={`/dashboard/deals/${r.deal.id}`} className="text-slate-400 hover:underline">Unfilled →</Link>}{isLiq && reportsTo[r.slot.id] && <ContactLine label={reportsTo[r.slot.id]!.role} c={reportsTo[r.slot.id]} />}</td>
                  <td><span className={`rounded border px-2 py-0.5 text-xs ${STATUS_META[r.st].cell}`}>{STATUS_META[r.st].label}</span>{r.att?.flags.length && !isLiq ? <span className="ml-1 text-red-600" title={r.att.flags.join(", ")}>⚑</span> : null}</td>
                  <td className="text-sm">{r.att ? fmtLocal(r.att.adjustedInAt ?? r.att.clockInAt, r.store.timezone) : "—"}</td>
                  <td className="text-sm">{r.att?.clockOutAt || r.att?.adjustedOutAt ? fmtLocal(r.att.adjustedOutAt ?? r.att.clockOutAt, r.store.timezone) : "—"}</td>
                  <td className="text-sm">{r.att ? fmtHours(attHours(r.att, now)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
