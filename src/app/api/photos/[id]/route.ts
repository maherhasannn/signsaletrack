import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { getCtx } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { readPhoto } from "@/lib/storage";

export async function GET(_req: Request, { params }: RouteContext<"/api/photos/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  const [row] = await db
    .select({ photo: t.photos, att: t.attendance })
    .from(t.photos)
    .innerJoin(t.attendance, eq(t.attendance.id, t.photos.attendanceId))
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(and(eq(t.photos.id, id), slotScope(ctx)));
  if (!row || !row.photo.blobPath) return new Response("Not found", { status: 404 });
  if (ctx.member.role === "liquidator" && row.att.status !== "approved") return new Response("Not found", { status: 404 });
  const file = await readPhoto(row.photo.blobPath);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body as BodyInit, {
    headers: { "Content-Type": file.contentType, "Cache-Control": "private, max-age=3600" },
  });
}
