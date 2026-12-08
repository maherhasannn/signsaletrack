import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import { db, t } from "@/db";
import { deletePhotos } from "@/lib/storage";

export const maxDuration = 300;
const RETENTION_DAYS = 180; // 6 months

/** Daily: delete photos and location data older than the retention period. Hours records are kept. */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return new Response("Unauthorized", { status: 401 });
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000);
  let photos = 0;
  for (;;) {
    const batch = await db
      .select({ id: t.photos.id, path: t.photos.blobPath })
      .from(t.photos)
      .where(and(lt(t.photos.createdAt, cutoff), isNotNull(t.photos.blobPath)))
      .limit(500);
    if (!batch.length) break;
    await deletePhotos(batch.map((b) => b.path!));
    for (const b of batch) await db.update(t.photos).set({ blobPath: null, lat: null, lng: null, accuracy: null, purgedAt: new Date() }).where(eq(t.photos.id, b.id));
    photos += batch.length;
  }
  const pings = await db.delete(t.pings).where(lt(t.pings.at, cutoff)).returning({ id: t.pings.id });
  const atts = await db
    .update(t.attendance)
    .set({ checkinLat: null, checkinLng: null, checkinAccuracy: null, clockoutLat: null, clockoutLng: null, clockoutAccuracy: null, locationPurgedAt: new Date() })
    .where(and(lt(t.attendance.clockInAt, cutoff), isNull(t.attendance.locationPurgedAt)))
    .returning({ id: t.attendance.id });
  return Response.json({ ok: true, photos, pings: pings.length, attendance: atts.length });
}
