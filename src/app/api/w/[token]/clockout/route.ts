import { after } from "next/server";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db, t } from "@/db";
import { resolveLink } from "@/lib/worker-link";
import { distanceOrNull } from "@/lib/geo";
import { savePhoto } from "@/lib/storage";
import { onClockOut } from "@/lib/events";
import { err, json, num, parseMeta, photoFile, sanitizeCapturedAt } from "@/lib/worker-api";

export async function POST(req: Request, { params }: RouteContext<"/api/w/[token]/clockout">) {
  const { token } = await params;
  const lc = await resolveLink(token);
  if (!lc) return err("This link is no longer valid. Ask your manager for a new one.", 404);
  const form = await req.formData();
  const attendanceId = String(form.get("attendanceId") || "");
  const [row] = await db
    .select({ att: t.attendance, store: t.stores })
    .from(t.attendance)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .where(and(eq(t.attendance.id, attendanceId), eq(t.attendance.workerId, lc.worker.id), isNull(t.attendance.clockOutAt), ne(t.attendance.status, "rejected")));
  if (!row) return err("You're not clocked in.", 409);
  const photo = await photoFile(form.get("photo_signout_sheet"));
  if (!photo) return err("Take a photo of the sign-out sheet.");
  const meta = parseMeta(form.get("meta_signout_sheet"));
  const lat = num(form.get("lat")), lng = num(form.get("lng")), acc = num(form.get("acc"));
  const now = new Date();
  const path = await savePhoto(`${lc.org.id}/${attendanceId}/signout_sheet-${row.att.attempt}.jpg`, photo);
  const dOut = distanceOrNull(row.store, { lat, lng });
  await db.transaction(async (tx) => {
    await tx
      .update(t.attendance)
      .set({ clockOutAt: now, clockoutLat: lat, clockoutLng: lng, clockoutAccuracy: acc, clockoutDistanceM: dOut })
      .where(eq(t.attendance.id, attendanceId));
    await tx.insert(t.photos).values({
      attendanceId, attempt: row.att.attempt, kind: "signout_sheet", blobPath: path,
      capturedAt: sanitizeCapturedAt(meta?.capturedAt ?? "", now), lat: meta?.lat, lng: meta?.lng, accuracy: meta?.acc,
      distanceM: distanceOrNull(row.store, meta ?? {}),
    });
    if (lat != null) await tx.insert(t.pings).values({ attendanceId, at: now, lat, lng, accuracy: acc, distanceM: dOut });
    await tx.insert(t.auditLog).values({ orgId: lc.org.id, action: "attendance.clockout", entityType: "attendance", entityId: attendanceId });
  });
  after(() => onClockOut(attendanceId));
  return json({ ok: true });
}
