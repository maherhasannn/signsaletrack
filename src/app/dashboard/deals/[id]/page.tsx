import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray, isNull, asc } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { Badge, ContactLine, Empty, PageHeader } from "@/components/ui";
import { consultantFor, reportsToBatch } from "@/lib/contacts";
import { slotStatus, STATUS_META, attHours } from "@/lib/status";
import { fmtTime12, weekdayShort, dateRange, fmtHours, todayIn } from "@/lib/time";
import { formatPhone } from "@/lib/phone";
import { surgeConfigured } from "@/lib/surge";
import { SlotCell, SendLinksButton, WorkerLinkRow, StoreControls, EditDealButton, DeleteDealButton } from "./client";
import { StickyScroll } from "@/components/sticky-scroll";
import { LiquidatorSelect } from "./liquidator-select";

export const metadata = { title: "Deal" };

export default async function DealPage({ params, searchParams }: PageProps<"/dashboard/deals/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireCtx();
  const role = ctx.member.role;
  const isLiq = role === "liquidator";
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, id), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) notFound();
  if (deal.status === "draft") {
    if (role === "owner") redirect(`/dashboard/deals/${id}/import`);
    notFound();
  }

  const rows = await db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores, att: t.attendance })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .where(and(eq(t.deals.id, id), slotScope(ctx)))
    .orderBy(asc(t.stores.state), asc(t.stores.city), asc(t.slots.date), asc(t.slots.position));

  const workerIds = [...new Set(rows.map((r) => r.slot.workerId).filter((x): x is string => !!x))];
  const workers = workerIds.length ? await db.select().from(t.workers).where(inArray(t.workers.id, workerIds)) : [];
  const wById = Object.fromEntries(workers.map((w) => [w.id, w]));
  const links = workerIds.length && !isLiq
    ? await db.select().from(t.workerLinks).where(and(eq(t.workerLinks.dealId, id), isNull(t.workerLinks.revokedAt), inArray(t.workerLinks.workerId, workerIds)))
    : [];
  const linkBy = Object.fromEntries(links.map((l) => [l.workerId, l]));

  const members = await db.select({ id: t.members.id, name: t.members.name, phone: t.members.phone, role: t.members.role, parent: t.members.parentMemberId }).from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.hidden, false)));
  const mById = Object.fromEntries(members.map((m) => [m.id, m]));
  const liqContacts = role === "owner" ? members.filter((m) => m.role === "liquidator") : [];

  // Group by deal store
  type G = { ds: (typeof rows)[number]["ds"]; store: (typeof rows)[number]["store"]; maxPos: number; byDate: Record<string, typeof rows> };
  const groups = new Map<string, G>();
  for (const r of rows) {
    let g = groups.get(r.ds.id);
    if (!g) groups.set(r.ds.id, (g = { ds: r.ds, store: r.store, maxPos: 0, byDate: {} }));
    g.maxPos = Math.max(g.maxPos, r.slot.position);
    (g.byDate[r.slot.date] ??= []).push(r);
  }
  const dates = deal.startDate && deal.endDate ? dateRange(deal.startDate, deal.endDate) : [];
  const now = new Date();
  const filterRep = typeof sp.rep === "string" ? sp.rep : "";
  const list = [...groups.values()].filter((g) => !filterRep || g.ds.repMemberId === filterRep);
  const reps = [...new Set([...groups.values()].map((g) => g.ds.repMemberId).filter(Boolean))] as string[];

  const total = rows.length;
  const filled = rows.filter((r) => r.slot.workerId).length;
  // Consultants see the fill rate for today's shifts only (each store's local date), not the whole deal.
  const todays = rows.filter((r) => r.slot.date === todayIn(r.store.timezone, now));
  const todayFilled = todays.filter((r) => r.slot.workerId).length;
  const fillLabel = isLiq
    ? todays.length ? `${todayFilled}/${todays.length} of today's shifts filled (${Math.round((100 * todayFilled) / todays.length)}%)` : "No shifts today"
    : `${filled}/${total} shifts filled`;
  const reportsTo = isLiq
    ? await reportsToBatch(rows.filter((r) => r.att?.status === "approved").map((r) => ({ key: r.slot.id, ds: r.ds, workerId: r.slot.workerId })))
    : {};
  const sms = surgeConfigured() && !!ctx.org.settings.smsEnabled;
  const unsent = workerIds.filter((w) => !linkBy[w] && (wById[w]?.email || (sms && wById[w]?.phone))).length;

  return (
    <div className="space-y-6">
      <Link href="/dashboard/deals" className="-mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-brand-700">← All deals</Link>
      <PageHeader
        title={deal.name}
        subtitle={<>{deal.startDate} → {deal.endDate} · {groups.size} stores · {fillLabel} {deal.status === "archived" && <Badge>Archived</Badge>}</>}
        actions={
          !isLiq && (
            <>
              {role === "owner" && deal.status === "published" && <EditDealButton dealId={deal.id} inProgress={!!deal.draft} />}
              <SendLinksButton dealId={deal.id} unsent={unsent} sms={sms} />
              <Link href={`/dashboard/export?deal=${deal.id}`} className="btn-secondary">Export hours</Link>
              {role === "owner" && <DeleteDealButton dealId={deal.id} />}
            </>
          )
        }
      />

      {role === "owner" && !!deal.draft && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          You have unapplied edits to this deal. <Link href={`/dashboard/deals/${deal.id}/import`} className="font-semibold underline">Continue editing</Link> to apply or discard them.
        </div>
      )}

      {role === "owner" && reps.length > 1 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/dashboard/deals/${id}`} className={`rounded-full px-3 py-1 ${!filterRep ? "bg-slate-900 text-white" : "bg-white border"}`}>All managers</Link>
          {reps.map((r) => (
            <Link key={r} href={`?rep=${r}`} className={`rounded-full px-3 py-1 ${filterRep === r ? "bg-slate-900 text-white" : "bg-white border"}`}>{mById[r]?.name ?? "?"}</Link>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(STATUS_META).map(([k, m]) => (!isLiq || ["on_post", "done", "open"].includes(k)) && (
          <span key={k} className={`rounded border px-2 py-0.5 ${m.cell}`}>{m.label}</span>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty>No stores in your scope for this deal.</Empty>
      ) : (
        <StickyScroll className="card">
          <table className="table min-w-max">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-slate-50">Store</th>
                {dates.map((d) => <th key={d} className="text-center">{weekdayShort(d)} {d.slice(5)}</th>)}
              </tr>
            </thead>
            <tbody>
              {list.map((g) => {
                const assistants = members.filter((m) => m.role === "assistant" && m.parent === g.ds.repMemberId);
                return (
                  <tr key={g.ds.id}>
                    <td className="sticky left-0 z-10 min-w-64 bg-white">
                      <div className="font-medium">#{g.store.storeNumber} · {g.store.city}, {g.store.state}</div>
                      <div className="text-xs text-slate-500">{g.store.brand}{g.store.locationName ? ` · ${g.store.locationName}` : ""}</div>
                      <div className="text-xs text-slate-500">{g.store.address}</div>
                      {!isLiq && (
                        <div className="mt-1 space-y-1 text-xs text-slate-600">
                          <div>REP: <b>{g.ds.repMemberId ? mById[g.ds.repMemberId]?.name : g.ds.repRaw}</b>{g.ds.discountMessage ? ` · ${g.ds.discountMessage}` : ""}</div>
                          <ContactLine label="Consultant" c={consultantFor(g.ds, mById)} />
                          {(role === "owner" || role === "regional") && (
                            <StoreControls
                              dealStoreId={g.ds.id}
                              isOwner={role === "owner"}
                              repId={g.ds.repMemberId}
                              approverId={g.ds.approverMemberId}
                              assistants={assistants.map((a) => ({ id: a.id, name: a.name }))}
                              regionals={role === "owner" ? members.filter((m) => m.role === "regional" || m.role === "owner").map((m) => ({ id: m.id, name: m.name })) : []}
                            />
                          )}
                          {role === "owner" && (
                            <LiquidatorSelect dealStoreId={g.ds.id} value={g.ds.liquidatorMemberId} contacts={liqContacts.map((c) => ({ id: c.id, name: c.name }))} />
                          )}
                        </div>
                      )}
                    </td>
                    {dates.map((d) => {
                      const cells = g.byDate[d] ?? [];
                      if (!cells.length) return <td key={d} className="text-center text-xs text-slate-400">Closed</td>;
                      return (
                        <td key={d} className="min-w-40">
                          <div className="mb-1 text-[11px] text-slate-500">{fmtTime12(cells[0].slot.startTime)}–{fmtTime12(cells[0].slot.endTime)}</div>
                          <div className="space-y-1">
                            {cells.map((c) => {
                              const st = slotStatus(c.slot, c.att, now, ctx.org.settings.noShowMinutes);
                              const w = c.slot.workerId ? wById[c.slot.workerId] : null;
                              if (isLiq) {
                                const visible = c.att?.status === "approved";
                                return (
                                  <div key={c.slot.id} className={`rounded border px-2 py-1 text-xs ${visible ? STATUS_META[st].cell : STATUS_META.open.cell}`}>
                                    {visible ? (
                                      <>
                                        <Link href={`/dashboard/shifts/${c.att!.id}`} className="hover:underline">{w?.name} · {STATUS_META[st].label}</Link>
                                        {reportsTo[c.slot.id] && <ContactLine label={reportsTo[c.slot.id]!.role} c={reportsTo[c.slot.id]} />}
                                      </>
                                    ) : "—"}
                                  </div>
                                );
                              }
                              return (
                                <SlotCell
                                  key={c.slot.id}
                                  slotId={c.slot.id}
                                  status={st}
                                  label={STATUS_META[st].label}
                                  cls={STATUS_META[st].cell}
                                  worker={w ? { id: w.id, name: w.name } : null}
                                  attendanceId={c.att?.id ?? null}
                                  hours={c.att ? fmtHours(attHours(c.att, now)) : null}
                                  flags={c.att?.flags ?? []}
                                />
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </StickyScroll>
      )}

      {!isLiq && workers.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 font-semibold">Workers on this deal &amp; their links</div>
          <table className="table">
            <thead><tr><th>Worker</th><th>Contact</th><th>Link</th><th></th></tr></thead>
            <tbody>
              {workers.sort((a, b) => a.name.localeCompare(b.name)).map((w) => (
                <WorkerLinkRow
                  key={w.id}
                  dealId={deal.id}
                  sms={sms}
                  worker={{ id: w.id, name: w.name, contact: [formatPhone(w.phone), w.email].filter(Boolean).join(" · "), phone: w.phone, email: w.email, firstName: w.name.split(" ")[0], es: w.language === "es" }}
                  link={linkBy[w.id] ? { lastSentAt: linkBy[w.id].lastSentAt?.toISOString() ?? null, sendCount: linkBy[w.id].sendCount } : null}
                />
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
