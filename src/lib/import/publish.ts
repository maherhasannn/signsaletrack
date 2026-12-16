import "server-only";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { fallbackTimezone, geocode } from "../geo";
import { localToUtc } from "../time";
import type { Draft, DraftRow } from "./types";
import { draftIssues, type Lookups } from "./validate";

export async function loadLookups(orgId: string): Promise<Lookups> {
  const [aliases, companies] = await Promise.all([
    db.select().from(t.repAliases).where(eq(t.repAliases.orgId, orgId)),
    db.select().from(t.liquidatorCompanies).where(eq(t.liquidatorCompanies.orgId, orgId)),
  ]);
  return {
    aliases: Object.fromEntries(aliases.map((a) => [a.alias, a.memberId])),
    companies: Object.fromEntries(companies.map((c) => [c.code, c.id])),
  };
}

/** Create companies that were typed in but don't exist yet (blank = no company). */
export async function ensureCompanies(orgId: string, rows: DraftRow[], lk: Lookups) {
  for (const code of new Set(rows.map((r) => r.liquidatorCode.trim().toUpperCase()).filter(Boolean))) {
    if (!lk.companies[code]) {
      const [c] = await db
        .insert(t.liquidatorCompanies)
        .values({ orgId, code, name: code })
        .onConflictDoNothing()
        .returning();
      if (c) lk.companies[code] = c.id;
      else {
        const [ex] = await db.select({ id: t.liquidatorCompanies.id }).from(t.liquidatorCompanies).where(and(eq(t.liquidatorCompanies.orgId, orgId), eq(t.liquidatorCompanies.code, code)));
        if (ex) lk.companies[code] = ex.id;
      }
    }
  }
}

export const companyIdFor = (r: DraftRow, lk: Lookups) => (r.liquidatorCode.trim() ? lk.companies[r.liquidatorCode.trim().toUpperCase()] ?? null : null);

/** Upsert stores (geocode new ones / changed addresses / never geocoded). Runs 8 at a time. */
export async function resolveStores(orgId: string, rows: DraftRow[]) {
  const existingStores = await db.select().from(t.stores).where(eq(t.stores.orgId, orgId));
  const byKey = new Map(existingStores.map((s) => [`${s.brand}\u0000${s.storeNumber}`, s]));
  const storeIds: Record<string, { id: string; timezone: string }> = {};
  await mapLimit(rows, 8, async (r) => {
    const existing = byKey.get(`${r.brand}\u0000${r.storeNumber}`);
    const addrChanged = existing && (existing.address !== r.address || existing.city !== r.city || existing.state !== r.state);
    let geo: Awaited<ReturnType<typeof geocode>> = null;
    if (!existing || addrChanged || existing.lat == null) {
      geo = await geocode(`${r.address}, ${r.city}, ${r.state} ${r.zip}, ${r.country}`);
    }
    const timezone = geo?.timezone || existing?.timezone || fallbackTimezone(r.state, r.country);
    const values = {
      orgId,
      brand: r.brand,
      storeNumber: r.storeNumber,
      locationName: r.locationName || null,
      address: r.address,
      city: r.city,
      state: r.state,
      zip: r.zip || null,
      country: r.country,
      timezone,
      ...(geo ? { lat: geo.lat, lng: geo.lng, geocodedAt: new Date() } : {}),
    };
    const [s] = await db
      .insert(t.stores)
      .values(values)
      .onConflictDoUpdate({ target: [t.stores.orgId, t.stores.brand, t.stores.storeNumber], set: values })
      .returning({ id: t.stores.id });
    storeIds[r.key] = { id: s.id, timezone };
  });
  return storeIds;
}

/** Consultant logins per row: the one picked, or one created from the sheet's consultant info. */
export async function resolveContacts(orgId: string, rows: DraftRow[], lk: Lookups, actorMemberId: string) {
  const contactIds: Record<string, string> = {};
  const valid = new Set(
    (await db.select({ id: t.members.id }).from(t.members).where(and(eq(t.members.orgId, orgId), eq(t.members.role, "liquidator")))).map((m) => m.id),
  );
  for (const r of rows) {
    if (r.liquidatorMemberId) {
      // Only a Consultant login of this org can be attached.
      if (valid.has(r.liquidatorMemberId)) contactIds[r.key] = r.liquidatorMemberId;
      continue;
    }
    if (r.createContact && r.consultantEmail) {
      const email = r.consultantEmail.toLowerCase();
      const [m] = await db
        .insert(t.members)
        .values({
          orgId,
          email,
          name: r.consultantName || email,
          phone: r.consultantPhone || null,
          role: "liquidator",
          status: "invited",
          liquidatorCompanyId: companyIdFor(r, lk),
          invitedByMemberId: actorMemberId,
          notifyPrefs: { checkin_approved: "email", clock_out: "email" },
        })
        .onConflictDoNothing()
        .returning({ id: t.members.id });
      if (m) contactIds[r.key] = m.id;
      else {
        const [ex] = await db
          .select({ id: t.members.id, role: t.members.role })
          .from(t.members)
          .where(and(eq(t.members.orgId, orgId), eq(t.members.email, email)));
        if (ex?.role === "liquidator") contactIds[r.key] = ex.id;
      }
    }
  }
  return contactIds;
}

/** deal_stores column values for a draft row. */
export function dealStoreValues(r: DraftRow, lk: Lookups, contactId: string | null) {
  // Live edit: an unchanged REP keeps the manager it already had (it may have been set by hand).
  const keepRep = r.live && r.rep === r.live.rep && r.live.repMemberId;
  return {
    liquidatorCompanyId: companyIdFor(r, lk),
    liquidatorMemberId: contactId,
    consultantName: r.consultantName || null,
    consultantEmail: r.consultantEmail || null,
    consultantPhone: r.consultantPhone || null,
    repRaw: r.rep,
    repMemberId: keepRep ? r.live!.repMemberId : lk.aliases[r.rep.toUpperCase()],
    discountMessage: r.discountMessage || null,
    banner: r.banner || null,
  };
}

/** Slots for one row on the given dates (one per walker per working day). */
export function slotValues(dealStoreId: string, r: DraftRow, dates: string[], timezone: string, positions?: number[]) {
  const out: (typeof t.slots.$inferInsert)[] = [];
  for (const date of dates) {
    const cell = r.days[date];
    if (cell?.kind !== "shift") continue;
    for (const p of positions ?? Array.from({ length: r.walkers ?? 0 }, (_, i) => i + 1)) {
      out.push({
        dealStoreId,
        date,
        startTime: cell.start,
        endTime: cell.end,
        startsAt: localToUtc(date, cell.start, timezone),
        endsAt: localToUtc(date, cell.end, timezone),
        position: p,
      });
    }
  }
  return out;
}

/** Publish a validated draft: upsert stores, create deal_stores and one slot per walker per working day. */
export async function publishDraft(orgId: string, dealId: string, draft: Draft, actorMemberId: string) {
  const lk = await loadLookups(orgId);
  const issues = draftIssues(draft, lk);
  if (issues.count > 0) throw new Error(`Draft still has ${issues.count} issue(s) to fix.`);

  const rows = draft.rows.filter((r) => r.include);
  await ensureCompanies(orgId, rows, lk);
  const storeIds = await resolveStores(orgId, rows);
  const contactIds = await resolveContacts(orgId, rows, lk, actorMemberId);

  await db.transaction(async (tx) => {
    for (const r of rows) {
      const store = storeIds[r.key];
      const [ds] = await tx
        .insert(t.dealStores)
        .values({ dealId, storeId: store.id, ...dealStoreValues(r, lk, contactIds[r.key] ?? null) })
        .returning({ id: t.dealStores.id });
      const slotRows = slotValues(ds.id, r, draft.dates, store.timezone);
      if (slotRows.length) await tx.insert(t.slots).values(slotRows);
    }
    await tx
      .update(t.deals)
      .set({
        status: "published",
        publishedAt: new Date(),
        name: draft.name,
        brand: draft.brand,
        startDate: draft.startDate,
        endDate: draft.endDate,
        draft: null,
      })
      .where(eq(t.deals.id, dealId));
    await tx.insert(t.auditLog).values({
      orgId,
      actorMemberId,
      action: "deal.published",
      entityType: "deal",
      entityId: dealId,
      data: { stores: rows.length },
    });
  });
}

export async function mapLimit<T>(items: T[], limit: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}
