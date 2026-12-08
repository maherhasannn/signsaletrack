import { and, eq, isNull, ne } from "drizzle-orm";
import { db, t } from "@/db";
import { resolveLink } from "@/lib/worker-link";
import { distanceOrNull } from "@/lib/geo";
import { err, json, num } from "@/lib/worker-api";

export async function POST(req: Request, { params }: RouteContext<"/api/w/[token]/ping">) {
  const { token } = await params;
  const lc = await resolveLink(token);
  if (!lc) return err("Link no longer valid", 404);
  const form = await req.formData();
  const attendanceId = String(form.get("attendanceId") || "");
  const [row] = await db
    .select({ att: t.attendance, store: t.stores })
    .from(t.attendance)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .where(and(eq(t.attendance.id, attendanceId), eq(t.attendance.workerId, lc.worker.id), isNull(t.attendance.clockOutAt), ne(t.attendance.status, "rejected")));
  if (!row) return err("Not clocked in", 409);
  const lat = num(form.get("lat")), lng = num(form.get("lng")), acc = num(form.get("acc"));
  const now = new Date();
  await db.insert(t.pings).values({ attendanceId, at: now, lat, lng, accuracy: acc, distanceM: distanceOrNull(row.store, { lat, lng }) });
  await db.update(t.attendance).set({ lastPingAt: now }).where(eq(t.attendance.id, attendanceId));
  return json({ ok: true, at: now.toISOString() });
}
