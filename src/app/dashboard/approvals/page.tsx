import { and, asc, desc, eq, inArray, gte } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { Empty, PageHeader } from "@/components/ui";
import { fmtLocal, fmtTime12, daysAgo } from "@/lib/time";
import { ApprovalList, type Item } from "./list";

export const metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const ctx = await requireCtx(["owner", "regional", "assistant"]);
  const base = () =>
    db
      .select({ att: t.attendance, slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals, worker: t.workers })
      .from(t.attendance)
      .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
      .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .innerJoin(t.workers, eq(t.workers.id, t.attendance.workerId));
  const pending = await base().where(and(slotScope(ctx), eq(t.attendance.status, "pending"))).orderBy(asc(t.attendance.clockInAt)).limit(300);
  const rejected = await base()
    .where(and(slotScope(ctx), eq(t.attendance.status, "rejected"), gte(t.attendance.reviewedAt, daysAgo(2))))
    .orderBy(desc(t.attendance.reviewedAt))
    .limit(100);

  const ids = pending.map((p) => p.att.id);
  const photos = ids.length ? await db.select({ id: t.photos.id, attendanceId: t.photos.attendanceId, kind: t.photos.kind, attempt: t.photos.attempt }).from(t.photos).where(inArray(t.photos.attendanceId, ids)) : [];
  const mem = await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(eq(t.members.orgId, ctx.org.id));
  const mName = Object.fromEntries(mem.map((m) => [m.id, m.name]));

  const items: Item[] = pending.map((p) => ({
    id: p.att.id,
    worker: p.worker.name,
    nameEntered: p.att.nameEntered,
    store: `${p.store.brand} #${p.store.storeNumber} · ${p.store.city}, ${p.store.state}`,
    deal: p.deal.name,
    shift: `${p.slot.date.slice(5)} ${fmtTime12(p.slot.startTime)}–${fmtTime12(p.slot.endTime)}`,
    checkedIn: fmtLocal(p.att.clockInAt, p.store.timezone),
    distance: p.att.checkinDistanceM,
    flags: p.att.flags,
    photos: photos.filter((ph) => ph.attendanceId === p.att.id && ph.attempt === p.att.attempt && ph.kind !== "signout_sheet").map((ph) => ph.id),
    delegated: p.ds.approverMemberId && p.ds.approverMemberId !== ctx.member.id ? mName[p.ds.approverMemberId] : null,
    attempt: p.att.attempt,
  }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Approvals"
        subtitle={ctx.member.role === "owner" ? "All pending check-ins. Regional managers normally approve these. Step in as backup when needed." : "Check-ins waiting for your approval. Approved check-ins appear on the liquidator's dashboard."}
      />
      {items.length === 0 ? <Empty>Nothing waiting for approval. 🎉</Empty> : <ApprovalList items={items} geofence={ctx.org.settings.geofenceMeters} />}
      {rejected.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Recently rejected: resend links</h2>
          <div className="card overflow-hidden">
            <table className="table">
              <thead><tr><th>Worker</th><th>Store</th><th>Reason</th><th></th></tr></thead>
              <tbody>
                {rejected.map((r) => (
                  <tr key={r.att.id}>
                    <td>{r.worker.name}</td>
                    <td className="text-sm">{r.store.brand} #{r.store.storeNumber} · {r.store.city}, {r.store.state}</td>
                    <td className="text-sm text-red-700">{r.att.rejectReason}</td>
                    <td className="text-right"><a className="btn-secondary px-2 py-1 text-xs" href={`/dashboard/deals/${r.deal.id}`}>Open deal → Resend link</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
