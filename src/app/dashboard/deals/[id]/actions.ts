"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit, type Ctx } from "@/lib/session";
import { surgeConfigured } from "@/lib/surge";
import { slotScope, workerScope, dealStoreScope } from "@/lib/scope";
import { issueWorkerLink, type LinkChannel, managerOf, upsertWorker, attachWorkerToManager, type NewWorker } from "@/lib/workers";

type R = { ok: boolean; error?: string; url?: string; count?: number; texted?: number; emailed?: number; smsError?: string };
const fail = (e: unknown): R => ({ ok: false, error: (e as Error).message });

async function scopedSlot(ctx: Ctx, slotId: string) {
  const [row] = await db
    .select({ slot: t.slots, ds: t.dealStores, deal: t.deals })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(and(eq(t.slots.id, slotId), slotScope(ctx)));
  if (!row) throw new Error("Shift not found or not in your scope");
  return row;
}

async function canUseWorker(ctx: Ctx, workerId: string) {
  const scope = workerScope(ctx);
  if (!scope) return false;
  const rows = await db.select({ id: t.workers.id }).from(t.workers).where(and(eq(t.workers.id, workerId), scope));
  return rows.length > 0;
}

async function assignInternal(ctx: Ctx, slotId: string, workerId: string, allDays: boolean) {
  const { slot, ds, deal } = await scopedSlot(ctx, slotId);
  // Workers belong to the store's regional manager's database so they can see them too.
  await attachWorkerToManager(workerId, ds.repMemberId);
  const targets = allDays
    ? await db
        .select({ id: t.slots.id, workerId: t.slots.workerId })
        .from(t.slots)
        .where(and(eq(t.slots.dealStoreId, ds.id), eq(t.slots.position, slot.position)))
    : [{ id: slot.id, workerId: slot.workerId }];
  let n = 0;
  for (const s of targets) {
    if (allDays && s.workerId && s.workerId !== workerId) continue; // never overwrite someone else on other days
    const [att] = await db.select({ id: t.attendance.id }).from(t.attendance).where(eq(t.attendance.slotId, s.id));
    if (att) continue; // already checked in — can't reassign
    await db.update(t.slots).set({ workerId, assignedByMemberId: ctx.member.id }).where(eq(t.slots.id, s.id));
    n++;
  }
  const [w] = await db.select({ first: t.workers.firstShiftStoreId }).from(t.workers).where(eq(t.workers.id, workerId));
  if (w && !w.first) await db.update(t.workers).set({ firstShiftStoreId: ds.storeId }).where(eq(t.workers.id, workerId));
  await audit(ctx, ctx.org.id, "slot.assigned", "slot", slotId, { workerId, allDays, n });
  revalidatePath(`/dashboard/deals/${deal.id}`);
  return n;
}

export async function assignWorker(slotId: string, workerId: string, allDays: boolean): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    if (!(await canUseWorker(ctx, workerId))) throw new Error("Worker not in your database");
    return { ok: true, count: await assignInternal(ctx, slotId, workerId, allDays) };
  } catch (e) {
    return fail(e);
  }
}

export async function createAndAssign(slotId: string, w: NewWorker, allDays: boolean): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const { ds } = await scopedSlot(ctx, slotId);
    const workerId = await upsertWorker(ctx, w, managerOf(ctx) ?? ds.repMemberId);
    return { ok: true, count: await assignInternal(ctx, slotId, workerId, allDays) };
  } catch (e) {
    return fail(e);
  }
}

export async function unassign(slotId: string): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const { slot, deal } = await scopedSlot(ctx, slotId);
    const [att] = await db.select({ id: t.attendance.id }).from(t.attendance).where(eq(t.attendance.slotId, slot.id));
    if (att) throw new Error("This worker already checked in for this shift");
    await db.update(t.slots).set({ workerId: null, noShowAt: null }).where(eq(t.slots.id, slotId));
    await audit(ctx, ctx.org.id, "slot.unassigned", "slot", slotId, { workerId: slot.workerId });
    revalidatePath(`/dashboard/deals/${deal.id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Send (or resend) personal links to workers assigned in this deal within the caller's scope. */
export async function sendLinks(dealId: string, workerIds: string[] | "unsent", via: LinkChannel[] = ["sms", "email"]): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const sms = surgeConfigured() && !!ctx.org.settings.smsEnabled;
    const rows = await db
      .selectDistinct({ workerId: t.slots.workerId })
      .from(t.slots)
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(and(eq(t.deals.id, dealId), slotScope(ctx)));
    let ids = rows.map((r) => r.workerId).filter((x): x is string => !!x);
    if (workerIds === "unsent") {
      const sent = await db
        .select({ workerId: t.workerLinks.workerId })
        .from(t.workerLinks)
        .where(and(eq(t.workerLinks.dealId, dealId), isNull(t.workerLinks.revokedAt), inArray(t.workerLinks.workerId, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])));
      const sentSet = new Set(sent.map((s) => s.workerId));
      const contacts = ids.length ? await db.select({ id: t.workers.id, email: t.workers.email, phone: t.workers.phone }).from(t.workers).where(inArray(t.workers.id, ids)) : [];
      const reachable = new Set(contacts.filter((w) => (w.email && via.includes("email")) || (sms && w.phone && via.includes("sms"))).map((w) => w.id));
      ids = ids.filter((i) => !sentSet.has(i) && reachable.has(i));
    } else {
      ids = ids.filter((i) => workerIds.includes(i));
    }
    let n = 0, texted = 0, emailed = 0;
    let smsError: string | undefined;
    for (const id of ids) {
      const r = await issueWorkerLink(ctx.org.id, id, dealId, { send: true, via });
      if (r.sent) n++;
      if (r.texted) texted++;
      if (r.emailed) emailed++;
      if (r.smsError) smsError = r.smsError;
      await audit(ctx, ctx.org.id, "link.sent", "worker", id, { dealId, delivered: r.sent, texted: r.texted, emailed: r.emailed });
    }
    revalidatePath(`/dashboard/deals/${dealId}`);
    return { ok: true, count: n, texted, emailed, smsError };
  } catch (e) {
    return fail(e);
  }
}

/** Generate a fresh link to copy (previous link for this deal stops working). */
export async function copyLink(dealId: string, workerId: string): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const rows = await db
      .select({ id: t.slots.id })
      .from(t.slots)
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(and(eq(t.deals.id, dealId), eq(t.slots.workerId, workerId), slotScope(ctx)))
      .limit(1);
    if (!rows.length) throw new Error("Worker isn't assigned in your stores for this deal");
    const r = await issueWorkerLink(ctx.org.id, workerId, dealId, { send: false });
    await audit(ctx, ctx.org.id, "link.copied", "worker", workerId, { dealId });
    revalidatePath(`/dashboard/deals/${dealId}`);
    return { ok: true, url: r.url };
  } catch (e) {
    return fail(e);
  }
}

/** Owner or the store's RM: delegate approvals for a store to an assistant (or clear). */
export async function setStoreApprover(dealStoreId: string, assistantId: string | null): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional"]);
    const [row] = await db
      .select({ ds: t.dealStores, deal: t.deals })
      .from(t.dealStores)
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(and(eq(t.dealStores.id, dealStoreId), dealStoreScope(ctx)));
    if (!row) throw new Error("Store not in your scope");
    if (assistantId) {
      const [a] = await db.select().from(t.members).where(and(eq(t.members.id, assistantId), eq(t.members.role, "assistant"), eq(t.members.orgId, ctx.org.id)));
      if (!a || (row.ds.repMemberId && a.parentMemberId !== row.ds.repMemberId)) throw new Error("Pick a team manager of this store's regional manager");
    }
    await db.update(t.dealStores).set({ approverMemberId: assistantId }).where(eq(t.dealStores.id, dealStoreId));
    await audit(ctx, ctx.org.id, "store.approver", "deal_store", dealStoreId, { assistantId });
    revalidatePath(`/dashboard/deals/${row.deal.id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Owner: change which regional manager owns a store in this deal. */
export async function setStoreRep(dealStoreId: string, memberId: string): Promise<R> {
  try {
    const ctx = await actionCtx(["owner"]);
    const [row] = await db
      .select({ deal: t.deals })
      .from(t.dealStores)
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(and(eq(t.dealStores.id, dealStoreId), eq(t.deals.orgId, ctx.org.id)));
    if (!row) throw new Error("Not found");
    await db.update(t.dealStores).set({ repMemberId: memberId, approverMemberId: null }).where(eq(t.dealStores.id, dealStoreId));
    await audit(ctx, ctx.org.id, "store.rep", "deal_store", dealStoreId, { memberId });
    revalidatePath(`/dashboard/deals/${row.deal.id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Search the caller's worker database (for the assignment picker). */
export async function searchWorkers(q: string) {
  const ctx = await actionCtx(["owner", "regional", "assistant"]);
  const scope = workerScope(ctx);
  if (!scope) return [];
  const { ilike, or, desc } = await import("drizzle-orm");
  const term = `%${q.trim()}%`;
  return db
    .select({ id: t.workers.id, name: t.workers.name, phone: t.workers.phone, email: t.workers.email, city: t.workers.city, state: t.workers.state })
    .from(t.workers)
    .where(and(scope, eq(t.workers.status, "active"), q.trim() ? or(ilike(t.workers.name, term), ilike(t.workers.phone, term), ilike(t.workers.email, term), ilike(t.workers.city, term)) : undefined))
    .orderBy(desc(t.workers.createdAt))
    .limit(20);
}
