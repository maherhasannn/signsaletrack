import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import type { NotifyEvent } from "@/db/schema";
import { notifyMember, appUrl } from "./notify";
import { resolveApprover } from "./scope";
import { fmtLocal } from "./time";

async function loadAtt(attendanceId: string) {
  const [r] = await db
    .select({ att: t.attendance, slot: t.slots, ds: t.dealStores, store: t.stores, worker: t.workers, deal: t.deals })
    .from(t.attendance)
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.workers, eq(t.workers.id, t.attendance.workerId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(eq(t.attendance.id, attendanceId));
  return r;
}

async function membersByIds(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length) return [];
  return db.select().from(t.members).where(and(inArray(t.members.id, list), eq(t.members.status, "active")));
}

async function owners(orgId: string) {
  return db.select().from(t.members).where(and(eq(t.members.orgId, orgId), eq(t.members.role, "owner"), eq(t.members.status, "active"), eq(t.members.hidden, false)));
}

/** Managers who care about a store: the RM, the approver (delegate), and owners (owners default to no alerts). */
async function managersFor(r: NonNullable<Awaited<ReturnType<typeof loadAtt>>>) {
  const approver = await resolveApprover(r.ds, r.worker.id);
  const ms = await membersByIds([r.ds.repMemberId, approver]);
  const os = await owners(r.deal.orgId);
  const seen = new Set<string>();
  return [...ms, ...os].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

function storeLine(r: NonNullable<Awaited<ReturnType<typeof loadAtt>>>) {
  return `#${r.store.storeNumber} ${r.store.city}, ${r.store.state} (${r.deal.name})`;
}

async function fanout(r: NonNullable<Awaited<ReturnType<typeof loadAtt>>>, event: NotifyEvent, subject: string, body: string, includeLiquidator: boolean) {
  const ms = await managersFor(r);
  for (const m of ms) {
    const def = m.role === "owner" ? "none" : "email";
    await notifyMember(m, event, subject, body, def);
  }
  if (includeLiquidator && r.ds.liquidatorMemberId) {
    const [liq] = await membersByIds([r.ds.liquidatorMemberId]);
    if (liq) await notifyMember(liq, event, subject, body, "email");
  }
}

export async function onCheckinSubmitted(attendanceId: string) {
  const r = await loadAtt(attendanceId);
  if (!r) return;
  const tz = r.store.timezone;
  const link = appUrl(`/dashboard/shifts/${attendanceId}`);
  const flags = r.att.flags.length ? `\nFlags: ${r.att.flags.join(", ")}` : "";
  await fanout(r, "checkin_submitted", `Check-in needs approval: ${r.worker.name}`, `${r.worker.name} checked in at ${fmtLocal(r.att.clockInAt, tz)} — ${storeLine(r)}.${flags}\nReview: ${link}`, false);
  if (r.att.flags.length) {
    await fanout(r, "flagged", `Flagged check-in: ${r.worker.name}`, `${r.worker.name} — ${storeLine(r)}\nFlags: ${r.att.flags.join(", ")}\n${link}`, false);
  }
}

export async function onReviewed(attendanceId: string, approved: boolean) {
  const r = await loadAtt(attendanceId);
  if (!r) return;
  const tz = r.store.timezone;
  if (approved) {
    await fanout(r, "checkin_approved", `Checked in: ${r.worker.name}`, `${r.worker.name} is on-site at ${storeLine(r)} since ${fmtLocal(r.att.adjustedInAt ?? r.att.clockInAt, tz)}.\n${appUrl(`/dashboard/shifts/${attendanceId}`)}`, true);
  } else {
    await fanout(r, "checkin_rejected", `Check-in rejected: ${r.worker.name}`, `${r.worker.name} — ${storeLine(r)}\nReason: ${r.att.rejectReason ?? "—"}\nResend their link from the deal page when ready.`, false);
  }
}

export async function onClockOut(attendanceId: string) {
  const r = await loadAtt(attendanceId);
  if (!r) return;
  const tz = r.store.timezone;
  const hrs = ((new Date(r.att.clockOutAt!).getTime() - new Date(r.att.clockInAt).getTime()) / 3_600_000).toFixed(2);
  await fanout(r, "clock_out", `Clocked out: ${r.worker.name}`, `${r.worker.name} clocked out at ${fmtLocal(r.att.clockOutAt, tz)} — ${storeLine(r)}. ${hrs} hrs.\nSign-out photo & details: ${appUrl(`/dashboard/shifts/${attendanceId}`)}`, r.att.status === "approved");
}

export async function onNoShow(slotId: string) {
  const [r] = await db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores, worker: t.workers, deal: t.deals })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.workers, eq(t.workers.id, t.slots.workerId))
    .where(eq(t.slots.id, slotId));
  if (!r) return;
  const approver = await resolveApprover(r.ds, r.worker.id);
  const ms = [...(await membersByIds([r.ds.repMemberId, approver])), ...(await owners(r.deal.orgId))];
  const seen = new Set<string>();
  for (const m of ms) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    await notifyMember(m, "no_show", `No-show: ${r.worker.name}`, `${r.worker.name} hasn't checked in for the ${fmtLocal(r.slot.startsAt, r.store.timezone)} shift at #${r.store.storeNumber} ${r.store.city}, ${r.store.state} (${r.deal.name}).\n${appUrl(`/dashboard/deals/${r.deal.id}`)}`, m.role === "owner" ? "none" : "email");
  }
}

export async function onLongShift(attendanceId: string) {
  const r = await loadAtt(attendanceId);
  if (!r) return;
  const ms = await managersFor(r);
  for (const m of ms) {
    await notifyMember(m, "long_shift", `Still clocked in: ${r.worker.name}`, `${r.worker.name} has not clocked out 6 hours after the shift start at ${storeLine(r)}.\n${appUrl(`/dashboard/shifts/${attendanceId}`)}`, m.role === "owner" ? "none" : "email");
  }
}
