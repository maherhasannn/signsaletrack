import Link from "next/link";
import { and, desc, eq, sql, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { todayIn } from "@/lib/time";

export const metadata = { title: "Deals" };

export default async function DealsPage() {
  const ctx = await requireCtx();
  const isOwner = ctx.member.role === "owner";
  const isLiq = ctx.member.role === "liquidator";
  const stats = await db
    .select({
      dealId: t.deals.id,
      stores: sql<number>`count(distinct ${t.dealStores.id})::int`,
      slots: sql<number>`count(${t.slots.id})::int`,
      filled: sql<number>`count(${t.slots.workerId})::int`,
      // Today's shifts in each store's local time zone (Consultants see only these).
      todaySlots: sql<number>`count(${t.slots.id}) filter (where ${t.slots.date} = (now() at time zone ${t.stores.timezone})::date)::int`,
      todayFilled: sql<number>`count(${t.slots.workerId}) filter (where ${t.slots.date} = (now() at time zone ${t.stores.timezone})::date)::int`,
    })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(slotScope(ctx))
    .groupBy(t.deals.id);
  const sById = Object.fromEntries(stats.map((s) => [s.dealId, s]));
  const ids = stats.map((s) => s.dealId);
  const deals = isOwner
    ? await db.select().from(t.deals).where(eq(t.deals.orgId, ctx.org.id)).orderBy(desc(t.deals.startDate), desc(t.deals.createdAt))
    : ids.length
      ? await db.select().from(t.deals).where(and(eq(t.deals.orgId, ctx.org.id), inArray(t.deals.id, ids))).orderBy(desc(t.deals.startDate))
      : [];

  return (
    <div>
      <PageHeader
        title="Deals"
        subtitle={isOwner ? "Weekly store lists. Import a spreadsheet to create a deal." : "Deals with stores assigned to you."}
        actions={isOwner && <Link href="/dashboard/deals/new" className="btn-primary">Import deal</Link>}
      />
      {deals.length === 0 ? (
        <Empty>{isOwner ? "No deals yet. Import your first weekly spreadsheet." : "No deals assigned to you yet."}</Empty>
      ) : (
        <div className="card overflow-hidden">
          <table className="table">
            <thead><tr><th>Deal</th><th>Dates</th><th>Status</th><th>Stores</th><th>{isLiq ? "Today's shifts filled" : "Shifts filled"}</th></tr></thead>
            <tbody>
              {deals.map((d) => {
                const s = sById[d.id];
                const today = todayIn("America/Chicago");
                const live = d.status === "published" && d.startDate && d.endDate && d.startDate <= today && today <= d.endDate;
                return (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td><Link href={`/dashboard/deals/${d.id}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link><div className="text-xs text-slate-500">{d.sourceFileName}</div></td>
                    <td className="text-sm">{d.startDate ?? "?"} → {d.endDate ?? "?"}</td>
                    <td>{d.status === "draft" ? <Badge color="yellow">Draft</Badge> : d.status === "archived" ? <Badge>Archived</Badge> : live ? <Badge color="green">Live</Badge> : <Badge color="blue">Published</Badge>}</td>
                    <td>{s?.stores ?? (d.status === "draft" ? "—" : 0)}</td>
                    <td>{isLiq ? (s && s.todaySlots ? <>{s.todayFilled}/{s.todaySlots} <span className="text-xs text-slate-500">({Math.round((100 * s.todayFilled) / s.todaySlots)}%)</span></> : <span className="text-xs text-slate-400">No shifts today</span>) : s ? <>{s.filled}/{s.slots} <span className="text-xs text-slate-500">({s.slots ? Math.round((100 * s.filled) / s.slots) : 0}%)</span></> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
