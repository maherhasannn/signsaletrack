import "server-only";
import { and, eq, isNull, asc } from "drizzle-orm";
import { db, t } from "@/db";
import { hashToken } from "./tokens";
import { todayIn } from "./time";

export async function resolveLink(token: string) {
  if (!token || token.length < 20 || token.length > 64) return null;
  const [row] = await db
    .select({ link: t.workerLinks, worker: t.workers, deal: t.deals, org: t.orgs })
    .from(t.workerLinks)
    .innerJoin(t.workers, eq(t.workers.id, t.workerLinks.workerId))
    .innerJoin(t.deals, eq(t.deals.id, t.workerLinks.dealId))
    .innerJoin(t.orgs, eq(t.orgs.id, t.deals.orgId))
    .where(and(eq(t.workerLinks.tokenHash, hashToken(token)), isNull(t.workerLinks.revokedAt)));
  if (!row || row.worker.status === "blocked" || row.deal.status !== "published" || row.org.status !== "active") return null;
  return row;
}

export type LinkCtx = NonNullable<Awaited<ReturnType<typeof resolveLink>>>;

/** All of this worker's shifts in the deal, with store + attendance, ordered by start. */
export async function workerShifts(lc: LinkCtx) {
  return db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores, att: t.attendance })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .where(and(eq(t.dealStores.dealId, lc.deal.id), eq(t.slots.workerId, lc.worker.id)))
    .orderBy(asc(t.slots.startsAt));
}

export type ShiftRow = Awaited<ReturnType<typeof workerShifts>>[number];

/** The shift that's actionable right now: an open (clocked-in) one, else today's next not-done one. */
export function currentShift(shifts: ShiftRow[], now = new Date()) {
  const open = shifts.find((s) => s.att && !s.att.clockOutAt && s.att.status !== "rejected");
  if (open) return open;
  const today = shifts.filter((s) => s.slot.date === todayIn(s.store.timezone, now));
  return today.find((s) => !s.att || s.att.status === "rejected") ?? null;
}
