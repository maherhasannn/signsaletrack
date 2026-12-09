import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { onLongShift, onNoShow } from "@/lib/events";

export const maxDuration = 300;

/** Every 5 minutes: mark no-shows, long shifts, missed hourly pings. */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return new Response("Unauthorized", { status: 401 });
  const now = new Date();
  const orgs = await db.select().from(t.orgs).where(eq(t.orgs.status, "active"));
  const result = { noShows: 0, longShifts: 0, missedPings: 0 };

  for (const org of orgs) {
    const s = org.settings;

    // 1) No-shows: assigned, no attendance, past start + N minutes (only last 24h).
    const due = await db
      .select({ id: t.slots.id })
      .from(t.slots)
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
      .where(
        and(
          eq(t.deals.orgId, org.id),
          eq(t.deals.status, "published"),
          sql`${t.slots.workerId} is not null`,
          isNull(t.slots.noShowAt),
          isNull(t.attendance.id),
          lt(t.slots.startsAt, new Date(now.getTime() - s.noShowMinutes * 60_000)),
          gt(t.slots.startsAt, new Date(now.getTime() - 24 * 3_600_000)),
        ),
      )
      .limit(2000);
    for (const d of due) {
      const updated = await db.update(t.slots).set({ noShowAt: now }).where(and(eq(t.slots.id, d.id), isNull(t.slots.noShowAt))).returning({ id: t.slots.id });
      if (updated.length) {
        result.noShows++;
        await onNoShow(d.id).catch((e) => console.error("noShow notify", e));
      }
    }

    // 2) Long shifts: still clocked in N hours after the scheduled start.
    const long = await db
      .select({ id: t.attendance.id, flags: t.attendance.flags })
      .from(t.attendance)
      .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(
        and(
          eq(t.deals.orgId, org.id),
          isNull(t.attendance.clockOutAt),
          isNull(t.attendance.adjustedOutAt),
          ne(t.attendance.status, "rejected"),
          isNull(t.attendance.longShiftAlertedAt),
          lt(t.slots.startsAt, new Date(now.getTime() - s.longShiftHours * 3_600_000)),
        ),
      )
      .limit(2000);
    for (const a of long) {
      await db
        .update(t.attendance)
        .set({ longShiftAlertedAt: now, flags: [...new Set([...a.flags, "long_shift" as const])] })
        .where(eq(t.attendance.id, a.id));
      result.longShifts++;
      await onLongShift(a.id).catch((e) => console.error("longShift notify", e));
    }

    // 3) Missed hourly "I'm on post" (flag only; hours are unaffected).
    const grace = (s.pingIntervalMinutes + 15) * 60_000;
    const missed = await db
      .select({ id: t.attendance.id, flags: t.attendance.flags })
      .from(t.attendance)
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(
        and(
          eq(t.deals.orgId, org.id),
          isNull(t.attendance.clockOutAt),
          ne(t.attendance.status, "rejected"),
          lt(t.attendance.lastPingAt, new Date(now.getTime() - grace)),
          sql`not ('missed_ping' = any(${t.attendance.flags}))`,
        ),
      )
      .limit(2000);
    for (const a of missed) {
      await db.update(t.attendance).set({ flags: [...a.flags, "missed_ping"] }).where(eq(t.attendance.id, a.id));
      result.missedPings++;
    }
  }
  return Response.json({ ok: true, ...result });
}
