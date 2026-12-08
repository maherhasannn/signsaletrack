"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";

export async function addCompany(form: FormData) {
  const ctx = await actionCtx(["owner"]);
  const code = String(form.get("code") || "").trim().toUpperCase();
  const name = String(form.get("name") || "").trim() || code;
  if (!code) return { ok: false, error: "Code required" };
  await db
    .insert(t.liquidatorCompanies)
    .values({ orgId: ctx.org.id, code, name })
    .onConflictDoUpdate({ target: [t.liquidatorCompanies.orgId, t.liquidatorCompanies.code], set: { name } });
  revalidatePath("/dashboard/liquidators");
  return { ok: true };
}

/** Assign (or clear) the liquidator contact for a set of deal stores. */
export async function assignLiquidator(dealStoreIds: string[], memberId: string | null) {
  const ctx = await actionCtx(["owner"]);
  if (memberId) {
    const [m] = await db.select().from(t.members).where(and(eq(t.members.id, memberId), eq(t.members.orgId, ctx.org.id), eq(t.members.role, "liquidator")));
    if (!m) return { ok: false, error: "Not a liquidator contact" };
  }
  for (const id of dealStoreIds) {
    const [ds] = await db
      .select({ id: t.dealStores.id })
      .from(t.dealStores)
      .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
      .where(and(eq(t.dealStores.id, id), eq(t.deals.orgId, ctx.org.id)));
    if (ds) await db.update(t.dealStores).set({ liquidatorMemberId: memberId }).where(eq(t.dealStores.id, id));
  }
  await audit(ctx, ctx.org.id, "liquidator.assigned", "member", memberId ?? "none", { dealStoreIds });
  revalidatePath("/dashboard/liquidators");
  revalidatePath("/dashboard/deals");
  return { ok: true };
}
