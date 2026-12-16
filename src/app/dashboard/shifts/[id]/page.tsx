import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { Badge, ContactLine, PageHeader } from "@/components/ui";
import { consultantFor, reportsToBatch } from "@/lib/contacts";
import { ShiftMap, MapLegend, type MapPoint } from "@/components/shift-map";
import { fmtLocal, fmtTime12, fmtHours } from "@/lib/time";
import { attHours, slotStatus, STATUS_META } from "@/lib/status";
import { formatPhone } from "@/lib/phone";
import { ReviewButtons, AdjustForm, ManagerClockOut, SendToFinance } from "./client";

export const metadata = { title: "Shift" };

const KIND_LABEL = { signin_sheet: "Sign-in sheet", signs: "Signs", signout_sheet: "Sign-out sheet" } as const;
const FLAG_LABEL: Record<string, string> = { no_gps: "No GPS", far: "Outside geofence", missed_ping: "Missed hourly check", long_shift: "Not clocked out 6h after start", late: "Checked in late" };

export default async function ShiftPage({ params }: PageProps<"/dashboard/shifts/[id]">) {
  const { id } = await params;
  const ctx = await requireCtx();
  const isLiq = ctx.member.role === "liquidator";
  const [row] = await db
    .select({ att: t.attendance, slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals, worker: t.workers })
    .from(t.attendance)
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.workers, eq(t.workers.id, t.attendance.workerId))
    .where(and(eq(t.attendance.id, id), slotScope(ctx)));
  if (!row || (isLiq && row.att.status !== "approved")) notFound();
  const { att, slot, ds, store, deal, worker } = row;
  const tz = store.timezone;

  const photos = await db.select().from(t.photos).where(eq(t.photos.attendanceId, id)).orderBy(desc(t.photos.attempt), asc(t.photos.createdAt));
  const pings = await db.select().from(t.pings).where(eq(t.pings.attendanceId, id)).orderBy(asc(t.pings.at));
  const history = isLiq ? [] : await db.select().from(t.auditLog).where(and(eq(t.auditLog.entityType, "attendance"), eq(t.auditLog.entityId, id))).orderBy(asc(t.auditLog.createdAt));
  const actorIds = [...new Set([...history.map((h) => h.actorMemberId), att.reviewedByMemberId, att.adjustedByMemberId, ds.liquidatorMemberId].filter((x): x is string => !!x))];
  const actors = actorIds.length ? await db.select({ id: t.members.id, name: t.members.name, phone: t.members.phone }).from(t.members).where(inArray(t.members.id, actorIds)) : [];
  const actorName = Object.fromEntries(actors.map((a) => [a.id, a.name]));
  const manager = (await reportsToBatch([{ key: "x", ds, workerId: worker.id }])).x;
  const consultant = consultantFor(ds, Object.fromEntries(actors.map((a) => [a.id, a])));
  const completed = !!(att.clockOutAt || att.adjustedOutAt);

  const geofence = ctx.org.settings.geofenceMeters;
  const current = photos.filter((p) => p.attempt === att.attempt);
  const older = photos.filter((p) => p.attempt !== att.attempt);
  const points: MapPoint[] = [];
  if (store.lat != null && store.lng != null) points.push({ lat: store.lat, lng: store.lng, kind: "store", label: `Store #${store.storeNumber}` });
  for (const p of current) if (p.lat != null && p.lng != null) points.push({ lat: p.lat, lng: p.lng, kind: p.kind === "signout_sheet" ? "clockout" : "photo", label: `${KIND_LABEL[p.kind]} · ${fmtLocal(p.capturedAt, tz)} · ${p.distanceM ?? "?"} m`, far: (p.distanceM ?? 0) > geofence });
  for (const p of pings) if (p.lat != null && p.lng != null) points.push({ lat: p.lat, lng: p.lng, kind: "ping", label: `Ping · ${fmtLocal(p.at, tz)} · ${p.distanceM ?? "?"} m`, far: (p.distanceM ?? 0) > geofence });

  const st = slotStatus(slot, att, new Date(), ctx.org.settings.noShowMinutes);
  const hours = attHours(att, new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title={worker.name}
        subtitle={
          <>
            <Link href={`/dashboard/deals/${deal.id}`} className="text-brand-700 hover:underline">{deal.name}</Link> · {store.brand} #{store.storeNumber}, {store.city}, {store.state} · {slot.date} {fmtTime12(slot.startTime)}–{fmtTime12(slot.endTime)} ({tz.replace("America/", "")})
          </>
        }
        actions={<Badge color={STATUS_META[st].color}>{STATUS_META[st].label}</Badge>}
      />

      {att.flags.length > 0 && !isLiq && (
        <div className="flex flex-wrap gap-2">
          {att.flags.map((f) => <Badge key={f} color="red">⚑ {FLAG_LABEL[f] ?? f}</Badge>)}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Check-in photos{att.attempt > 1 && <span className="ml-2 text-xs font-normal text-slate-500">attempt {att.attempt}</span>}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {current.map((p) => (
                <figure key={p.id} className="overflow-hidden rounded-lg border border-slate-200">
                  {p.blobPath ? (
                    <a href={`/api/photos/${p.id}`} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/photos/${p.id}`} alt={KIND_LABEL[p.kind]} className="aspect-[3/4] w-full bg-slate-100 object-cover" loading="lazy" />
                    </a>
                  ) : (
                    <div className="flex aspect-[3/4] items-center justify-center bg-slate-100 text-xs text-slate-400">Deleted after retention period</div>
                  )}
                  <figcaption className="p-2 text-xs">
                    <div className="font-medium">{KIND_LABEL[p.kind]}</div>
                    <div className="text-slate-500">{fmtLocal(p.capturedAt, tz, "MMM d, h:mm:ss a")}</div>
                    <div className={(p.distanceM ?? 0) > geofence ? "font-medium text-red-600" : "text-slate-500"}>
                      {p.lat == null ? "No GPS" : `${p.distanceM ?? "?"} m from store ±${Math.round(p.accuracy ?? 0)} m`}
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
            {older.length > 0 && !isLiq && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-slate-500">Earlier attempts ({older.length} photos)</summary>
                <div className="mt-2 grid grid-cols-3 gap-2 md:grid-cols-6">
                  {older.map((p) => p.blobPath && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a key={p.id} href={`/api/photos/${p.id}`} target="_blank" rel="noreferrer"><img src={`/api/photos/${p.id}`} alt="" className="aspect-square w-full rounded object-cover" loading="lazy" /></a>
                  ))}
                </div>
              </details>
            )}
          </div>

          <div className="card space-y-3 p-4">
            <h2 className="font-semibold">Locations</h2>
            <ShiftMap points={points} />
            <MapLegend />
            <table className="table text-xs">
              <thead><tr><th>Time</th><th>Event</th><th>Distance</th><th>Accuracy</th></tr></thead>
              <tbody>
                {[
                  ...current.map((p) => ({ at: p.capturedAt, ev: KIND_LABEL[p.kind] + " photo", d: p.distanceM, a: p.accuracy, has: p.lat != null, lat: p.lat, lng: p.lng })),
                  ...pings.map((p) => ({ at: p.at, ev: "Location ping", d: p.distanceM, a: p.accuracy, has: p.lat != null, lat: p.lat, lng: p.lng })),
                ]
                  .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
                  .map((e, i) => (
                    <tr key={i}>
                      <td>{fmtLocal(e.at, tz, "h:mm a")}</td>
                      <td>{e.ev}</td>
                      <td className={(e.d ?? 0) > geofence ? "font-medium text-red-600" : ""}>
                        {e.has ? <a className="hover:underline" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${e.lat},${e.lng}`}>{e.d ?? "?"} m</a> : "No GPS"}
                      </td>
                      <td>{e.a != null ? `±${Math.round(e.a)} m` : "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {att.locationPurgedAt && <p className="text-xs text-slate-500">Location history was deleted after the retention period.</p>}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card space-y-3 p-4 text-sm">
            <h2 className="font-semibold">Time</h2>
            <div className="flex justify-between"><span className="text-slate-500">Scheduled</span><span>{fmtTime12(slot.startTime)}–{fmtTime12(slot.endTime)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Checked in</span><span>{fmtLocal(att.clockInAt, tz)}{att.adjustedInAt && <> → <b>{fmtLocal(att.adjustedInAt, tz)}</b></>}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Clocked out</span><span>{att.clockOutAt ? fmtLocal(att.clockOutAt, tz) : "—"}{att.adjustedOutAt && <> → <b>{fmtLocal(att.adjustedOutAt, tz)}</b></>}</span></div>
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Billable hours</span><span>{fmtHours(hours)}{!att.clockOutAt && !att.adjustedOutAt && " (so far)"}</span></div>
            {att.adjustReason && !isLiq && <p className="text-xs text-slate-500">Adjusted by {actorName[att.adjustedByMemberId ?? ""] ?? "manager"}: {att.adjustReason}</p>}
            {!isLiq && (
              <>
                <div className="flex justify-between"><span className="text-slate-500">Name entered</span><span>{att.nameEntered}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Contact</span><span>{[formatPhone(worker.phone), worker.email].filter(Boolean).join(" · ")}</span></div>
              </>
            )}
          </div>

          <div className="card space-y-2 p-4">
            <h2 className="font-semibold">Contacts</h2>
            <ContactLine label={manager?.role ?? "Manager"} c={manager} />
            {!isLiq && <ContactLine label="Consultant" c={consultant} />}
          </div>

          {!isLiq && completed && (
            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">Send to finance</h2>
              <SendToFinance id={att.id} recent={ctx.org.settings.financeRecipients ?? []} />
            </div>
          )}

          {!isLiq && (
            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">Review</h2>
              {att.status === "pending" && <ReviewButtons ids={[att.id]} />}
              {att.status === "approved" && <p className="text-sm text-emerald-700">Approved by {actorName[att.reviewedByMemberId ?? ""] ?? "manager"} {att.reviewedAt && fmtLocal(att.reviewedAt, tz, "MMM d h:mm a")}</p>}
              {att.status === "rejected" && (
                <>
                  <p className="text-sm text-red-700">Rejected: {att.rejectReason}</p>
                  <p className="text-xs text-slate-500">Resend the worker&apos;s link from the <Link className="underline" href={`/dashboard/deals/${deal.id}`}>deal page</Link> so they can check in again.</p>
                  <ReviewButtons ids={[att.id]} approveOnly />
                </>
              )}
            </div>
          )}

          {!isLiq && att.status !== "rejected" && (
            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">Correct times</h2>
              <AdjustForm id={att.id} defaultIn={fmtLocal(att.adjustedInAt ?? att.clockInAt, tz, "HH:mm")} defaultOut={att.adjustedOutAt || att.clockOutAt ? fmtLocal(att.adjustedOutAt ?? att.clockOutAt, tz, "HH:mm") : ""} />
              {!att.clockOutAt && <ManagerClockOut id={att.id} />}
            </div>
          )}

          {!isLiq && history.length > 0 && (
            <div className="card p-4">
              <h2 className="mb-2 font-semibold">History</h2>
              <ul className="space-y-1 text-xs text-slate-600">
                {history.map((h) => (
                  <li key={h.id}>{fmtLocal(h.createdAt, tz, "MMM d h:mm a")} · {h.action.replace("attendance.", "")}{h.actorMemberId ? ` by ${actorName[h.actorMemberId] ?? "?"}` : " (worker)"}</li>
                ))}
              </ul>
            </div>
          )}
          {ds.discountMessage && <p className="text-xs text-slate-500">Sign message: {ds.discountMessage}</p>}
        </div>
      </div>
    </div>
  );
}
