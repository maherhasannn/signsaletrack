import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { AttendanceFlag } from "@/db/schema";
import { resolveLink } from "@/lib/worker-link";
import { distanceOrNull } from "@/lib/geo";
import { savePhoto } from "@/lib/storage";
import { onCheckinSubmitted } from "@/lib/events";
import { err, json, num, parseMeta, photoFile, sanitizeCapturedAt } from "@/lib/worker-api";
import { todayIn } from "@/lib/time";

export async function POST(req: Request, { params }: RouteContext<"/api/w/[token]/checkin">) {
  const { token } = await params;
  const lc = await resolveLink(token);
  if (!lc) return err("This link is no longer valid. Ask your manager for a new one.", 404);
  const form = await req.formData();
  const slotId = String(form.get("slotId") || "");
  const name = String(form.get("name") || "").trim();
  if (!name) return err("Enter your name");

  const [row] = await db
    .select({ slot: t.slots, ds: t.dealStores, store: t.stores })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .where(and(eq(t.slots.id, slotId), eq(t.slots.workerId, lc.worker.id), eq(t.dealStores.dealId, lc.deal.id)));
  if (!row) return err("Shift not found", 404);
  const now = new Date();
  if (row.slot.date !== todayIn(row.store.timezone, now)) return err("You can only check in on the day of your shift.");
  if (now.getTime() > row.slot.endsAt.getTime()) return err("This shift has already ended.");
  if (!lc.link.rulesAcceptedAt || !lc.link.contractorAckAt) return err("Please read and accept the rules first.");
  if (row.store.country === "CA" && !lc.link.consentAt) return err("Please accept the privacy notice first.");

  const [existing] = await db.select().from(t.attendance).where(eq(t.attendance.slotId, slotId));
  if (existing && existing.status !== "rejected") return err("You're already checked in for this shift.", 409);

  const sheet = await photoFile(form.get("photo_signin_sheet"));
  const signs = await photoFile(form.get("photo_signs"));
  if (!sheet || !signs) return err("Both photos are required.");
  const mSheet = parseMeta(form.get("meta_signin_sheet"));
  const mSigns = parseMeta(form.get("meta_signs"));
  const lat = num(form.get("lat")), lng = num(form.get("lng")), acc = num(form.get("acc"));

  const geofence = lc.org.settings.geofenceMeters ?? 800;
  const dCheckin = distanceOrNull(row.store, { lat, lng });
  const dSheet = distanceOrNull(row.store, mSheet ?? {});
  const dSigns = distanceOrNull(row.store, mSigns ?? {});
  const flags: AttendanceFlag[] = [];
  const anyGps = lat != null || mSheet?.lat != null || mSigns?.lat != null;
  if (!anyGps) flags.push("no_gps");
  if ([dCheckin, dSheet, dSigns].some((d) => d != null && d > geofence)) flags.push("far");
  if (now.getTime() > row.slot.startsAt.getTime() + (lc.org.settings.noShowMinutes ?? 30) * 60_000) flags.push("late");

  const attempt = existing ? existing.attempt + 1 : 1;
  const attendanceId = existing?.id ?? crypto.randomUUID();
  const base = `${lc.org.id}/${attendanceId}`;
  const [pSheet, pSigns] = await Promise.all([
    savePhoto(`${base}/signin_sheet-${attempt}.jpg`, sheet),
    savePhoto(`${base}/signs-${attempt}.jpg`, signs),
  ]);

  const values = {
    slotId,
    workerId: lc.worker.id,
    dealStoreId: row.ds.id,
    attempt,
    status: "pending" as const,
    nameEntered: name.slice(0, 120),
    clockInAt: now,
    clockOutAt: null,
    adjustedInAt: null,
    adjustedOutAt: null,
    reviewedAt: null,
    reviewedByMemberId: null,
    rejectReason: null,
    checkinLat: lat,
    checkinLng: lng,
    checkinAccuracy: acc,
    checkinDistanceM: dCheckin,
    flags,
    lastPingAt: now,
  };
  await db.transaction(async (tx) => {
    if (existing) await tx.update(t.attendance).set(values).where(eq(t.attendance.id, existing.id));
    else await tx.insert(t.attendance).values({ id: attendanceId, ...values });
    await tx.insert(t.photos).values([
      { attendanceId, attempt, kind: "signin_sheet", blobPath: pSheet, capturedAt: sanitizeCapturedAt(mSheet?.capturedAt ?? "", now), lat: mSheet?.lat, lng: mSheet?.lng, accuracy: mSheet?.acc, distanceM: dSheet },
      { attendanceId, attempt, kind: "signs", blobPath: pSigns, capturedAt: sanitizeCapturedAt(mSigns?.capturedAt ?? "", now), lat: mSigns?.lat, lng: mSigns?.lng, accuracy: mSigns?.acc, distanceM: dSigns },
    ]);
    if (lat != null) await tx.insert(t.pings).values({ attendanceId, at: now, lat, lng, accuracy: acc, distanceM: dCheckin });
    await tx.insert(t.auditLog).values({ orgId: lc.org.id, action: "attendance.checkin", entityType: "attendance", entityId: attendanceId, data: { attempt, flags } });
  });
  after(() => onCheckinSubmitted(attendanceId));
  return json({ ok: true, attendanceId, flags });
}
