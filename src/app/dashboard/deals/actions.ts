"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";
import { parseWorkbook } from "@/lib/import/parse";
import { publishDraft } from "@/lib/import/publish";
import type { Draft } from "@/lib/import/types";
import { applyLiveEdit, draftFromDeal, type Affected } from "@/lib/import/live-edit";
import { deletePhotos } from "@/lib/storage";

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
  await autofill(ctx.org.id, draft);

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

/**
 * Auto-fill from what we already know (never overwrites a value from the sheet):
 *  - Consultant login: matched by the sheet's consultant email, else by a unique exact name match.
 *  - Company: the matched Consultant's company, else the company used with this consultant on an
 *    earlier deal. Anything still blank stays optional and can be picked per store.
 */
async function autofill(orgId: string, draft: Draft) {
  const contacts = await db
    .select({ id: t.members.id, email: t.members.email, name: t.members.name, code: t.liquidatorCompanies.code })
    .from(t.members)
    .leftJoin(t.liquidatorCompanies, eq(t.liquidatorCompanies.id, t.members.liquidatorCompanyId))
    .where(and(eq(t.members.orgId, orgId), eq(t.members.role, "liquidator")));
  const byEmail = Object.fromEntries(contacts.map((c) => [c.email.toLowerCase(), c]));
  const nameCount = new Map<string, number>();
  for (const c of contacts) nameCount.set(c.name.trim().toLowerCase(), (nameCount.get(c.name.trim().toLowerCase()) ?? 0) + 1);
  const byName = Object.fromEntries(contacts.filter((c) => nameCount.get(c.name.trim().toLowerCase()) === 1).map((c) => [c.name.trim().toLowerCase(), c]));

  const emails = [...new Set(draft.rows.map((r) => r.consultantEmail.toLowerCase()).filter(Boolean))];
  const past = emails.length
    ? await db
        .select({ email: t.dealStores.consultantEmail, code: t.liquidatorCompanies.code })
        .from(t.dealStores)
        .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
        .innerJoin(t.liquidatorCompanies, eq(t.liquidatorCompanies.id, t.dealStores.liquidatorCompanyId))
        .where(and(eq(t.deals.orgId, orgId), isNotNull(t.dealStores.consultantEmail), inArray(sql`lower(${t.dealStores.consultantEmail})`, emails)))
    : [];
  const pastCode = Object.fromEntries(past.map((p) => [p.email!.toLowerCase(), p.code]));

  for (const r of draft.rows) {
    const email = r.consultantEmail.toLowerCase();
    const c = (email && byEmail[email]) || (r.consultantName.trim() && byName[r.consultantName.trim().toLowerCase()]) || null;
    if (c && !r.liquidatorMemberId) r.liquidatorMemberId = c.id;
    if (!r.liquidatorCode) r.liquidatorCode = c?.code ?? (email && pastCode[email]) ?? "";
  }
}

async function ownDraft(dealId: string) {
  const ctx = await actionCtx(["owner"]);
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, dealId), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) throw new Error("Deal not found");
  if (deal.status !== "draft") throw new Error("Deal already published");
  return { ctx, deal };
}

async function ownDeal(dealId: string) {
  const ctx = await actionCtx(["owner"]);
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, dealId), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) throw new Error("Deal not found");
  return { ctx, deal };
}

export async function saveDraft(dealId: string, draft: Draft) {
  const { deal } = await ownDeal(dealId);
  if (deal.status !== "draft") {
    // Live edit in progress: keep the copy only. The live deal changes when the edit is applied.
    const r = await db.update(t.deals).set({ draft }).where(and(eq(t.deals.id, dealId), isNotNull(t.deals.draft))).returning({ id: t.deals.id });
    if (!r.length) throw new Error("This edit was already applied or discarded. Reload the page.");
    return { ok: true };
  }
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

/* ───────────────────────── Live (published) deal editing — owners only ───────────────────────── */

export async function startLiveEdit(dealId: string) {
  const { ctx, deal } = await ownDeal(dealId);
  if (deal.status === "draft") redirect(`/dashboard/deals/${dealId}/import`);
  if (!deal.draft) {
    await db.update(t.deals).set({ draft: await draftFromDeal(dealId) }).where(eq(t.deals.id, dealId));
    await audit(ctx, ctx.org.id, "deal.edit_started", "deal", dealId);
  }
  redirect(`/dashboard/deals/${dealId}/import`);
}

export async function discardLiveEdit(dealId: string) {
  const { deal } = await ownDeal(dealId);
  if (deal.status !== "draft") await db.update(t.deals).set({ draft: null }).where(eq(t.deals.id, dealId));
  redirect(`/dashboard/deals/${dealId}`);
}

export async function applyLiveEditAction(dealId: string, draft: Draft, confirmIds?: string[]): Promise<{ ok: boolean; error?: string; affected?: Affected[] }> {
  try {
    const { ctx, deal } = await ownDeal(dealId);
    if (deal.status === "draft") return { ok: false, error: "This deal isn't published yet" };
    const saved = await db.update(t.deals).set({ draft }).where(and(eq(t.deals.id, dealId), isNotNull(t.deals.draft))).returning({ id: t.deals.id });
    if (!saved.length) return { ok: false, error: "This edit was already applied or discarded. Reload the page." };
    const r = await applyLiveEdit(ctx.org.id, dealId, draft, ctx.member.id, confirmIds);
    if (!r.applied) return { ok: false, affected: r.affected };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/dashboard/deals");
  revalidatePath(`/dashboard/deals/${dealId}`);
  revalidatePath("/dashboard");
  redirect(`/dashboard/deals/${dealId}`);
}

/* ───────────────────────── Delete deal — owners only ───────────────────────── */

/** What deleting would remove (for the confirmation dialog). */
export async function dealDeletionImpact(dealId: string) {
  const { deal } = await ownDeal(dealId);
  const [c] = await db
    .select({
      stores: sql<number>`count(distinct ${t.dealStores.id})::int`,
      shifts: sql<number>`count(distinct ${t.slots.id})::int`,
      worked: sql<number>`count(distinct ${t.attendance.id})::int`,
      photos: sql<number>`count(distinct ${t.photos.id})::int`,
    })
    .from(t.dealStores)
    .leftJoin(t.slots, eq(t.slots.dealStoreId, t.dealStores.id))
    .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
    .leftJoin(t.photos, eq(t.photos.attendanceId, t.attendance.id))
    .where(eq(t.dealStores.dealId, dealId));
  return { name: deal.name, ...(c ?? { stores: 0, shifts: 0, worked: 0, photos: 0 }) };
}

/**
 * Permanently delete a deal and everything under it: its stores-in-deal, shifts, check-ins, photos
 * (including the stored image files), location pings and worker links. Worker contacts, store
 * records, companies and Consultant logins are kept. The owner must type the deal name to confirm.
 */
export async function deleteDeal(dealId: string, typedName: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { ctx, deal } = await ownDeal(dealId);
    if (typedName.trim() !== deal.name.trim()) return { ok: false, error: "The name you typed doesn't match the deal name" };
    const impact = await dealDeletionImpact(dealId);
    const blobs = await db
      .select({ path: t.photos.blobPath })
      .from(t.photos)
      .innerJoin(t.attendance, eq(t.attendance.id, t.photos.attendanceId))
      .innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId))
      .where(and(eq(t.dealStores.dealId, dealId), isNotNull(t.photos.blobPath)));
    const attIds = db.select({ id: t.attendance.id }).from(t.attendance).innerJoin(t.dealStores, eq(t.dealStores.id, t.attendance.dealStoreId)).where(eq(t.dealStores.dealId, dealId));
    await db.transaction(async (tx) => {
      // attendance → photos/pings cascade; deal → deal_stores → slots, and worker_links cascade.
      await tx.delete(t.attendance).where(inArray(t.attendance.id, attIds));
      await tx.delete(t.deals).where(eq(t.deals.id, dealId));
    });
    // Image files last (DB rows are already gone, so a storage hiccup can't leave orphans visible).
    const paths = blobs.map((b) => b.path!).filter(Boolean);
    for (let i = 0; i < paths.length; i += 500) await deletePhotos(paths.slice(i, i + 500)).catch((e) => console.error("[deleteDeal] blob delete failed", e));
    await audit(ctx, ctx.org.id, "deal.deleted", "deal", dealId, impact);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  revalidatePath("/dashboard/deals");
  revalidatePath("/dashboard");
  redirect("/dashboard/deals");
}
