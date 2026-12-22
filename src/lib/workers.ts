import "server-only";
import { and, eq, or } from "drizzle-orm";
import { db, t } from "@/db";
import type { Ctx } from "./session";
import { normalizePhone } from "./phone";
import { newToken, hashToken } from "./tokens";
import { appUrl, sendEmail, sendSmsDetailed, smsReason } from "./notify";

/** The regional manager whose worker database a member writes into. */
export function managerOf(ctx: Ctx): string | null {
  if (ctx.member.role === "regional") return ctx.member.id;
  if (ctx.member.role === "assistant") return ctx.member.parentMemberId;
  return null;
}

export async function attachWorkerToManager(workerId: string, managerId: string | null) {
  if (!managerId) return;
  await db.insert(t.workerManagers).values({ workerId, memberId: managerId }).onConflictDoNothing();
}

export type NewWorker = { name: string; phone?: string; email?: string; city?: string; state?: string; language?: string; country?: string };

/** Create a worker (or reuse one with the same phone/email in this org) and attach to the manager's database. */
export async function upsertWorker(ctx: Ctx, w: NewWorker, managerId: string | null) {
  const phone = normalizePhone(w.phone, w.country);
  const email = w.email?.trim().toLowerCase() || null;
  if (!w.name.trim()) throw new Error("Worker name is required");
  if (!phone && !email) throw new Error("A mobile number or email is required to send the check-in link");
  const conds = [phone ? eq(t.workers.phone, phone) : undefined, email ? eq(t.workers.email, email) : undefined].filter(Boolean);
  const [existing] = await db.select().from(t.workers).where(and(eq(t.workers.orgId, ctx.org.id), or(...conds)));
  let id: string;
  if (existing) {
    id = existing.id;
    await db
      .update(t.workers)
      .set({
        name: w.name.trim() || existing.name,
        phone: phone ?? existing.phone,
        email: email ?? existing.email,
        city: w.city?.trim() || existing.city,
        state: w.state?.trim().toUpperCase() || existing.state,
        status: existing.status === "pending" ? "active" : existing.status,
      })
      .where(eq(t.workers.id, existing.id));
  } else {
    const [row] = await db
      .insert(t.workers)
      .values({
        orgId: ctx.org.id,
        name: w.name.trim(),
        phone,
        email,
        city: w.city?.trim() || null,
        state: w.state?.trim().toUpperCase() || null,
        country: w.country || "US",
        language: w.language === "es" ? "es" : "en",
        status: "active",
        source: "manual",
        createdByMemberId: ctx.member.id,
      })
      .returning({ id: t.workers.id });
    id = row.id;
  }
  await attachWorkerToManager(id, managerId);
  return id;
}

/** Create (rotating any previous) the worker's personal link for a deal and send it by SMS and/or email. */
export type LinkChannel = "sms" | "email";

export async function issueWorkerLink(orgId: string, workerId: string, dealId: string, opts: { send: boolean; via?: LinkChannel[] }) {
  const [w] = await db.select().from(t.workers).where(eq(t.workers.id, workerId));
  const [deal] = await db.select().from(t.deals).where(eq(t.deals.id, dealId));
  if (!w || !deal) throw new Error("Not found");
  const token = newToken();
  const prev = await db
    .select()
    .from(t.workerLinks)
    .where(and(eq(t.workerLinks.workerId, workerId), eq(t.workerLinks.dealId, dealId)));
  const carry = prev.find((p) => !p.revokedAt);
  if (prev.length) {
    await db
      .update(t.workerLinks)
      .set({ revokedAt: new Date() })
      .where(and(eq(t.workerLinks.workerId, workerId), eq(t.workerLinks.dealId, dealId)));
  }
  const [link] = await db
    .insert(t.workerLinks)
    .values({
      workerId,
      dealId,
      tokenHash: hashToken(token),
      lastSentAt: carry?.lastSentAt ?? null,
      sendCount: carry?.sendCount ?? 0,
      rulesAcceptedAt: carry?.rulesAcceptedAt ?? null,
      contractorAckAt: carry?.contractorAckAt ?? null,
      consentAt: carry?.consentAt ?? null,
    })
    .returning({ id: t.workerLinks.id });
  const url = appUrl(`/w/${token}`);
  let sent = false;
  let texted = false;
  let emailed = false;
  let smsError: string | undefined;
  const via = opts.via ?? ["sms", "email"];
  if (opts.send) {
    const es = w.language === "es";
    const text = es
      ? `SignSaleTrack: Hola ${w.name.split(" ")[0]}, este es su enlace para ${deal.name}. Úselo para registrarse y salir cada día: ${url}`
      : `SignSaleTrack: Hi ${w.name.split(" ")[0]}, here's your check-in link for ${deal.name}. Use it to check in and clock out each day: ${url}`;
    if (w.phone && via.includes("sms")) {
      const r = await sendSmsDetailed(orgId, w.phone, text + (es ? " Responda STOP para cancelar." : " Reply STOP to opt out."), "worker_link");
      texted = r.ok;
      if (r.error) smsError = smsReason(r.error);
    }
    if (w.email && via.includes("email")) emailed = await sendEmail(orgId, w.email, es ? `Su enlace de registro — ${deal.name}` : `Your check-in link — ${deal.name}`, text, "worker_link");
    sent = texted || emailed;
    if (sent) await db.update(t.workerLinks).set({ lastSentAt: new Date(), sendCount: (carry?.sendCount ?? 0) + 1 }).where(eq(t.workerLinks.id, link.id));
  }
  return { url, sent, texted, emailed, smsError };
}
