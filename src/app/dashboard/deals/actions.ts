"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";
import { parseWorkbook } from "@/lib/import/parse";
import { publishDraft } from "@/lib/import/publish";
import type { Draft } from "@/lib/import/types";

export async function uploadDeal(_: { error?: string } | null, form: FormData): Promise<{ error?: string }> {
  const ctx = await actionCtx(["owner"]);
  const file = form.get("file") as File | null;
  if (!file || !file.size) return { error: "Choose an .xlsx file" };
  if (!/\.xlsx$/i.test(file.name)) return { error: "Only .xlsx files are supported (in Excel: File → Save As → .xlsx)" };
  if (file.size > 4_000_000) return { error: "File is too large (4 MB max)" };
  let draft: Draft;
  try {
    draft = await parseWorkbook(await file.arrayBuffer(), file.name);
  } catch (e) {
    return { error: `Couldn't read this spreadsheet: ${(e as Error).message}` };
  }
  // Pre-select liquidator contacts whose email matches the consultant email on the sheet.
  const contacts = await db
    .select({ id: t.members.id, email: t.members.email })
    .from(t.members)
    .where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "liquidator")));
  const byEmail = Object.fromEntries(contacts.map((c) => [c.email, c.id]));
  for (const r of draft.rows) if (r.consultantEmail && byEmail[r.consultantEmail]) r.liquidatorMemberId = byEmail[r.consultantEmail];

  const [deal] = await db
    .insert(t.deals)
    .values({
      orgId: ctx.org.id,
      name: draft.name,
      brand: draft.brand,
      startDate: draft.startDate,
      endDate: draft.endDate,
      status: "draft",
      sourceFileName: file.name,
      draft,
      createdByMemberId: ctx.member.id,
    })
    .returning({ id: t.deals.id });
  await audit(ctx, ctx.org.id, "deal.imported", "deal", deal.id, { file: file.name, rows: draft.rows.length });
  redirect(`/dashboard/deals/${deal.id}/import`);
}

async function ownDraft(dealId: string) {
  const ctx = await actionCtx(["owner"]);
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, dealId), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) throw new Error("Deal not found");
  if (deal.status !== "draft") throw new Error("Deal already published");
  return { ctx, deal };
}

export async function saveDraft(dealId: string, draft: Draft) {
  await ownDraft(dealId);
  await db
    .update(t.deals)
    .set({ draft, name: draft.name, brand: draft.brand, startDate: draft.startDate, endDate: draft.endDate })
    .where(eq(t.deals.id, dealId));
  return { ok: true };
}

export async function publishDeal(dealId: string, draft: Draft): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ctx } = await ownDraft(dealId);
    await saveDraft(dealId, draft);
    await publishDraft(ctx.org.id, dealId, draft, ctx.member.id);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/dashboard/deals");
  redirect(`/dashboard/deals/${dealId}`);
}

export async function deleteDraft(dealId: string) {
  await ownDraft(dealId);
  await db.delete(t.deals).where(eq(t.deals.id, dealId));
  revalidatePath("/dashboard/deals");
  redirect("/dashboard/deals");
}

export async function mapAlias(alias: string, memberId: string) {
  const ctx = await actionCtx(["owner"]);
  const a = alias.trim().toUpperCase();
  await db
    .insert(t.repAliases)
    .values({ orgId: ctx.org.id, alias: a, memberId })
    .onConflictDoUpdate({ target: [t.repAliases.orgId, t.repAliases.alias], set: { memberId } });
  await audit(ctx, ctx.org.id, "alias.set", "rep_alias", a, { memberId });
  return { ok: true };
}

export async function archiveDeal(dealId: string, archived: boolean) {
  const ctx = await actionCtx(["owner"]);
  await db
    .update(t.deals)
    .set({ status: archived ? "archived" : "published" })
    .where(and(eq(t.deals.id, dealId), eq(t.deals.orgId, ctx.org.id)));
  revalidatePath("/dashboard/deals");
}
