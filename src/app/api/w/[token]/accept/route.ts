import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { resolveLink } from "@/lib/worker-link";
import { err, json } from "@/lib/worker-api";

export async function POST(req: Request, { params }: RouteContext<"/api/w/[token]/accept">) {
  const { token } = await params;
  const lc = await resolveLink(token);
  if (!lc) return err("Link no longer valid", 404);
  const body = (await req.json().catch(() => ({}))) as { rules?: boolean; consent?: boolean; language?: string };
  const patch: Partial<typeof t.workerLinks.$inferInsert> = {};
  if (body.rules) patch.rulesAcceptedAt = new Date();
  if (body.consent) patch.consentAt = new Date();
  if (Object.keys(patch).length) await db.update(t.workerLinks).set(patch).where(eq(t.workerLinks.id, lc.link.id));
  if (body.language === "en" || body.language === "es") await db.update(t.workers).set({ language: body.language }).where(eq(t.workers.id, lc.worker.id));
  return json({ ok: true });
}
