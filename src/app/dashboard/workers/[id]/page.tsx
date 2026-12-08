import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { workerScope, slotScope } from "@/lib/scope";
import { Badge, PageHeader } from "@/components/ui";
import { attHours, slotStatus, STATUS_META } from "@/lib/status";
import { fmtHours, fmtTime12, fmtLocal } from "@/lib/time";
import { EditWorkerForm, DelegateSelect } from "../client";

export const metadata = { title: "Worker" };

export default async function WorkerPage({ params }: PageProps<"/dashboard/workers/[id]">) {
  const { id } = await params;
  const ctx = await requireCtx(["owner", "regional", "assistant"]);
  const [w] = await db.select().from(t.workers).where(and(eq(t.workers.id, id), workerScope(ctx)!));
  if (!w) notFound();
  const mgrs = await db
    .select({ wm: t.workerManagers, m: t.members })
    .from(t.workerManagers)
    .innerJoin(t.members, eq(t.members.id, t.workerManagers.memberId))
    .where(eq(t.workerManagers.workerId, id));
  const assistants = await db.select({ id: t.members.id, name: t.members.name, parent: t.members.parentMemberId }).from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "assistant")));
  const history = await db
    .select({ slot: t.slots, store: t.stores, deal: t.deals, att: t.attendance })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .where(and(eq(t.slots.workerId, id), slotScope(ctx)))
    .orderBy(desc(t.slots.startsAt))
    .limit(200);
  const totalHours = history.reduce((n, h) => n + (h.att && h.att.status !== "rejected" ? attHours(h.att) : 0), 0);
  const noShows = history.filter((h) => slotStatus(h.slot, h.att, new Date(), ctx.org.settings.noShowMinutes) === "no_show").length;

  return (
    <div className="space-y-6">
      <PageHeader title={w.name} subtitle={<>{w.source === "self" ? "Applied online" : "Added by manager"} · joined {w.createdAt.toLocaleDateString()} · {history.length} shifts · {fmtHours(totalHours)} hrs · {noShows} no-shows</>} actions={w.status === "blocked" ? <Badge color="red">Blocked</Badge> : undefined} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2"><EditWorkerForm w={w} /></div>
        <div className="card space-y-3 p-4">
          <h2 className="font-semibold">Managers</h2>
          {mgrs.length === 0 && <p className="text-sm text-slate-500">Not in any regional manager&apos;s database.</p>}
          {mgrs.map(({ wm, m }) => {
            const asst = assistants.filter((a) => a.parent === m.id);
            const canEdit = ctx.member.role === "owner" || ctx.member.id === m.id;
            return (
              <div key={m.id} className="space-y-1 text-sm">
                <div className="font-medium">{m.name}</div>
                {asst.length > 0 && canEdit ? (
                  <DelegateSelect workerId={id} managerId={m.id} value={wm.delegateMemberId} assistants={asst.map((a) => ({ id: a.id, name: a.name }))} />
                ) : wm.delegateMemberId ? <div className="text-xs text-slate-500">Approvals by {assistants.find((a) => a.id === wm.delegateMemberId)?.name}</div> : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Date</th><th>Store</th><th>Deal</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th></tr></thead>
          <tbody>
            {history.map((h) => {
              const st = slotStatus(h.slot, h.att, new Date(), ctx.org.settings.noShowMinutes);
              return (
                <tr key={h.slot.id}>
                  <td className="whitespace-nowrap text-sm">{h.slot.date} {fmtTime12(h.slot.startTime)}</td>
                  <td className="text-sm">#{h.store.storeNumber} {h.store.city}, {h.store.state}</td>
                  <td className="text-sm"><Link href={`/dashboard/deals/${h.deal.id}`} className="hover:underline">{h.deal.name}</Link></td>
                  <td>{h.att ? <Link href={`/dashboard/shifts/${h.att.id}`} className={`rounded border px-2 py-0.5 text-xs ${STATUS_META[st].cell}`}>{STATUS_META[st].label}</Link> : <span className={`rounded border px-2 py-0.5 text-xs ${STATUS_META[st].cell}`}>{STATUS_META[st].label}</span>}</td>
                  <td className="text-sm">{h.att ? fmtLocal(h.att.adjustedInAt ?? h.att.clockInAt, h.store.timezone) : "—"}</td>
                  <td className="text-sm">{h.att?.clockOutAt || h.att?.adjustedOutAt ? fmtLocal(h.att.adjustedOutAt ?? h.att.clockOutAt, h.store.timezone) : "—"}</td>
                  <td className="text-sm">{h.att ? fmtHours(attHours(h.att)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
