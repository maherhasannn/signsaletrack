import "server-only";
import { and, eq, gte, inArray, or, sql, type SQL } from "drizzle-orm";
import { db, t } from "@/db";
import type { Ctx } from "./session";

/**
 * Row-level scope for any query that joins slots ⨝ deal_stores ⨝ deals.
 * owner: whole org · regional: their stores · assistant: delegated stores or delegated workers ·
 * liquidator: their assigned stores, last N days.
 */
export function slotScope(ctx: Ctx): SQL {
  const me = ctx.member.id;
  const org = eq(t.deals.orgId, ctx.org.id);
  switch (ctx.member.role) {
    case "owner":
      return org;
    case "regional":
      return and(org, eq(t.dealStores.repMemberId, me))!;
    case "assistant":
      return and(
        org,
        or(
          eq(t.dealStores.approverMemberId, me),
          inArray(
            t.slots.workerId,
            db.select({ id: t.workerManagers.workerId }).from(t.workerManagers).where(eq(t.workerManagers.delegateMemberId, me)),
          ),
        ),
      )!;
    case "liquidator": {
      const days = ctx.org.settings.liquidatorHistoryDays ?? 14;
      return and(
        org,
        eq(t.dealStores.liquidatorMemberId, me),
        gte(t.slots.date, sql`(current_date - ${days}::int)`),
      )!;
    }
  }
}

/** Deal-store scope (no slot join). Assistants see only stores explicitly delegated to them. */
export function dealStoreScope(ctx: Ctx): SQL {
  const me = ctx.member.id;
  const org = eq(t.deals.orgId, ctx.org.id);
  switch (ctx.member.role) {
    case "owner":
      return org;
    case "regional":
      return and(org, eq(t.dealStores.repMemberId, me))!;
    case "assistant":
      return and(org, eq(t.dealStores.approverMemberId, me))!;
    case "liquidator":
      return and(org, eq(t.dealStores.liquidatorMemberId, me))!;
  }
}

/** Worker database scope. Owner: all workers. RM: workers in their database. Assistant: their RM's database. */
export function workerScope(ctx: Ctx): SQL | null {
  const org = eq(t.workers.orgId, ctx.org.id);
  if (ctx.member.role === "owner") return org;
  const managerId = ctx.member.role === "assistant" ? ctx.member.parentMemberId : ctx.member.id;
  if (!managerId || ctx.member.role === "liquidator") return null;
  return and(
    org,
    inArray(
      t.workers.id,
      db.select({ id: t.workerManagers.workerId }).from(t.workerManagers).where(eq(t.workerManagers.memberId, managerId)),
    ),
  )!;
}

/** The member who should approve a check-in for this slot. */
export async function resolveApprover(dealStore: { repMemberId: string | null; approverMemberId: string | null }, workerId: string) {
  if (dealStore.approverMemberId) return dealStore.approverMemberId;
  if (dealStore.repMemberId) {
    const [wm] = await db
      .select({ d: t.workerManagers.delegateMemberId })
      .from(t.workerManagers)
      .where(and(eq(t.workerManagers.workerId, workerId), eq(t.workerManagers.memberId, dealStore.repMemberId)));
    if (wm?.d) return wm.d;
  }
  return dealStore.repMemberId;
}

/** Can this member approve/reject/adjust attendance on this slot? */
export async function canManageSlot(ctx: Ctx, slotId: string) {
  if (ctx.member.role === "liquidator") return false;
  const rows = await db
    .select({ id: t.slots.id })
    .from(t.slots)
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(and(eq(t.slots.id, slotId), slotScope(ctx)));
  return rows.length > 0;
}
