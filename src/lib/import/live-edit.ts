import "server-only";
import { and, asc, eq, gt, inArray, isNull, notExists, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { dateRange, fmtTime12, todayIn } from "../time";
import type { DayCell, Draft, DraftRow } from "./types";
import { draftIssues } from "./validate";
import { dealStoreValues, ensureCompanies, loadLookups, resolveContacts, resolveStores, slotValues } from "./publish";

/**
 * Editing a deal that is already published ("live").
 *
 * The owner edits a copy of the deal in the same grid used for imports (kept in deals.draft while
 * the deal stays published). Applying it diffs the grid against the real deal_stores/slots:
 *  - A day is LOCKED for a store once any of its shifts has started or has a check-in, and every
 *    day before the store's local "today" is locked. Locked days are never touched.
 *  - Removing / moving (time change) / reducing walkers on an unlocked day deletes or updates those
 *    slots. If a walker is assigned to one, they are listed as "affected" and the owner must confirm
 *    before they are unassigned.
 *  - Unticking a store removes its future shifts; the store is dropped entirely only if nothing
 *    has been worked there.
 */

export type Affected = { slotId: string; worker: string; store: string; date: string; time: string; reason: "removed" | "time changed" };
export type Locks = Record<string, string[]>; // dealStoreId → locked dates

type SlotRow = { slot: typeof t.slots.$inferSelect; attId: string | null };

async function loadDeal(dealId: string) {
  const dss = await db
    .select({ ds: t.dealStores, store: t.stores, companyCode: t.liquidatorCompanies.code })
    .from(t.dealStores)
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .leftJoin(t.liquidatorCompanies, eq(t.liquidatorCompanies.id, t.dealStores.liquidatorCompanyId))
    .where(eq(t.dealStores.dealId, dealId))
    .orderBy(asc(t.stores.state), asc(t.stores.city), asc(t.stores.storeNumber));
  const ids = dss.map((d) => d.ds.id);
  const slots: SlotRow[] = ids.length
    ? await db
        .select({ slot: t.slots, attId: t.attendance.id })
        .from(t.slots)
        .leftJoin(t.attendance, eq(t.attendance.slotId, t.slots.id))
        .where(inArray(t.slots.dealStoreId, ids))
    : [];
  const byDs = new Map<string, SlotRow[]>();
  for (const s of slots) (byDs.get(s.slot.dealStoreId) ?? byDs.set(s.slot.dealStoreId, []).get(s.slot.dealStoreId)!).push(s);
  return { dss, byDs };
}

const isLocked = (s: SlotRow, now: Date) => !!s.attId || s.slot.startsAt.getTime() <= now.getTime();

function computeLocks(dss: Awaited<ReturnType<typeof loadDeal>>["dss"], byDs: Map<string, SlotRow[]>, dates: string[], now: Date): Locks {
  const locks: Locks = {};
  for (const { ds, store } of dss) {
    const today = todayIn(store.timezone, now);
    const slots = byDs.get(ds.id) ?? [];
    const lockedDates = new Set<string>(dates.filter((d) => d < today));
    for (const s of slots) if (isLocked(s, now) || s.slot.date < today) lockedDates.add(s.slot.date);
    locks[ds.id] = [...lockedDates].sort();
  }
  return locks;
}

/** Earliest date a NEW store may get shifts: today in the westernmost US zone (never "past" anywhere). */
export const newRowFirstDate = (now = new Date()) => todayIn("Pacific/Honolulu", now);

/** Build the editable grid from the deal as it is now. */
export async function draftFromDeal(dealId: string): Promise<Draft> {
  const [deal] = await db.select().from(t.deals).where(eq(t.deals.id, dealId));
  const { dss, byDs } = await loadDeal(dealId);
  const dates = deal.startDate && deal.endDate ? dateRange(deal.startDate, deal.endDate) : [];
  const rows: DraftRow[] = dss.map(({ ds, store, companyCode }) => {
    const slots = byDs.get(ds.id) ?? [];
    const days: Record<string, DayCell> = {};
    for (const d of dates) {
      const first = slots.filter((s) => s.slot.date === d).sort((a, b) => a.slot.position - b.slot.position)[0];
      days[d] = first ? { kind: "shift", start: first.slot.startTime, end: first.slot.endTime } : { kind: "closed" };
    }
    // Walker count = most positions on any day (normally the same every day).
    const perDay = new Map<string, number>();
    for (const s of slots) perDay.set(s.slot.date, Math.max(perDay.get(s.slot.date) ?? 0, s.slot.position));
    return {
      key: ds.id,
      include: true,
      storeNumber: store.storeNumber,
      brand: store.brand,
      locationName: store.locationName ?? "",
      address: store.address,
      city: store.city,
      state: store.state,
      zip: store.zip ?? "",
      country: store.country,
      liquidatorCode: companyCode ?? "",
      consultantName: ds.consultantName ?? "",
      consultantPhone: ds.consultantPhone ?? "",
      consultantEmail: ds.consultantEmail ?? "",
      liquidatorMemberId: ds.liquidatorMemberId,
      createContact: false,
      rep: ds.repRaw ?? "",
      walkers: Math.max(0, ...perDay.values()) || null,
      discountMessage: ds.discountMessage ?? "",
      banner: ds.banner ?? "",
      days,
      live: { dealStoreId: ds.id, rep: ds.repRaw ?? "", repMemberId: ds.repMemberId, liquidatorMemberId: ds.liquidatorMemberId },
    };
  });
  return {
    fileName: deal.sourceFileName ?? "",
    name: deal.name,
    brand: deal.brand,
    startDate: deal.startDate,
    endDate: deal.endDate,
    dates,
    rows,
    notes: ["Editing a live deal. Days that have started or have check-ins are locked. Changes go live when you apply them."],
    unmappedColumns: [],
  };
}

/** Locked dates per deal store, plus each store's local "today" (every earlier date is locked too). */
export async function liveLocks(dealId: string, dates: string[]) {
  const { dss, byDs } = await loadDeal(dealId);
  const all = new Set(dates);
  for (const [, slots] of byDs) for (const s of slots) all.add(s.slot.date);
  const now = new Date();
  const todays = Object.fromEntries(dss.map(({ ds, store }) => [ds.id, todayIn(store.timezone, now)]));
  // Dates with shifts that started or were worked: these must stay inside the deal's date range.
  const workedDates = [...new Set([...byDs.values()].flat().filter((s) => isLocked(s, now)).map((s) => s.slot.date))].sort();
  return { locks: computeLocks(dss, byDs, [...all].sort(), now), todays, workedDates };
}

/**
 * Diff + apply. With confirmIds omitted (or missing some affected slot), nothing is written and the
 * affected walkers are returned for confirmation.
 */
export async function applyLiveEdit(orgId: string, dealId: string, draft: Draft, actorMemberId: string, confirmIds?: string[]): Promise<{ applied: boolean; affected: Affected[] }> {
  const lk = await loadLookups(orgId);
  const issues = draftIssues(draft, lk);
  if (issues.count > 0) throw new Error(`The grid still has ${issues.count} issue(s) to fix.`);
  const now = new Date();
  const { dss, byDs } = await loadDeal(dealId);
  const workerIds = [...new Set([...byDs.values()].flat().map((s) => s.slot.workerId).filter((x): x is string => !!x))];
  const workers = workerIds.length ? await db.select({ id: t.workers.id, name: t.workers.name }).from(t.workers).where(inArray(t.workers.id, workerIds)) : [];
  const wName = Object.fromEntries(workers.map((w) => [w.id, w.name]));
  const rowByDs = new Map(draft.rows.filter((r) => r.live).map((r) => [r.live!.dealStoreId, r]));
  const newDates = new Set(draft.dates);

  const affected: Affected[] = [];
  const deleteSlotIds: string[] = [];
  const updateSlots: { id: string; startTime: string; endTime: string; startsAt: Date; endsAt: Date; unassign: boolean }[] = [];
  const insertSlots: (typeof t.slots.$inferInsert)[] = [];
  const deleteDs: string[] = [];
  const keptRows: { r: DraftRow; ds: (typeof dss)[number]["ds"] }[] = [];
  const label = (store: { brand: string; storeNumber: string; city: string; state: string }) => `${store.brand} #${store.storeNumber}, ${store.city} ${store.state}`;
  const hit = (s: SlotRow, store: Parameters<typeof label>[0], reason: Affected["reason"]) => {
    if (s.slot.workerId) affected.push({ slotId: s.slot.id, worker: wName[s.slot.workerId] ?? "Walker", store: label(store), date: s.slot.date, time: `${fmtTime12(s.slot.startTime)}–${fmtTime12(s.slot.endTime)}`, reason });
  };

  for (const { ds, store } of dss) {
    const row = rowByDs.get(ds.id);
    if (row && (row.storeNumber !== store.storeNumber || row.brand !== store.brand)) {
      throw new Error(`Store # and brand can't change for ${label(store)} — untick it and add the other store instead.`);
    }
    const slots = byDs.get(ds.id) ?? [];
    const today = todayIn(store.timezone, now);
    const lockedDates = new Set(slots.filter((s) => isLocked(s, now) || s.slot.date < today).map((s) => s.slot.date));

    // Dates that had worked shifts can't be dropped from the deal's date range.
    for (const d of lockedDates) if (!newDates.has(d) && slots.some((s) => s.slot.date === d && isLocked(s, now))) {
      throw new Error(`${label(store)} has shifts on ${d} that already started or were worked. Keep that date in the deal.`);
    }

    if (!row || !row.include) {
      if (!slots.some((s) => isLocked(s, now))) {
        slots.forEach((s) => hit(s, store, "removed"));
        deleteDs.push(ds.id);
      } else {
        for (const s of slots) if (!lockedDates.has(s.slot.date)) { hit(s, store, "removed"); deleteSlotIds.push(s.slot.id); }
      }
      continue;
    }
    keptRows.push({ r: row, ds });

    const dates = new Set([...draft.dates, ...slots.map((s) => s.slot.date)]);
    for (const date of dates) {
      if (lockedDates.has(date) || date < today) continue;
      const daySlots = slots.filter((s) => s.slot.date === date);
      const cell = newDates.has(date) ? row.days[date] : undefined;
      if (cell?.kind !== "shift") {
        for (const s of daySlots) { hit(s, store, "removed"); deleteSlotIds.push(s.slot.id); }
        continue;
      }
      const want = row.walkers ?? 0;
      for (const s of daySlots) {
        if (s.slot.position > want) { hit(s, store, "removed"); deleteSlotIds.push(s.slot.id); }
        else if (s.slot.startTime !== cell.start || s.slot.endTime !== cell.end) {
          hit(s, store, "time changed");
          const [v] = slotValues(ds.id, row, [date], store.timezone, [s.slot.position]);
          updateSlots.push({ id: s.slot.id, startTime: cell.start, endTime: cell.end, startsAt: v.startsAt as Date, endsAt: v.endsAt as Date, unassign: !!s.slot.workerId });
        }
      }
      const have = new Set(daySlots.map((s) => s.slot.position));
      const missing = Array.from({ length: want }, (_, i) => i + 1).filter((p) => !have.has(p));
      if (missing.length) insertSlots.push(...slotValues(ds.id, row, [date], store.timezone, missing));
    }
  }

  const confirmed = new Set(confirmIds ?? []);
  if (affected.some((a) => !confirmed.has(a.slotId))) return { applied: false, affected };

  // New stores + any store detail changes (geocoding etc.) happen before the transaction.
  const newRows = draft.rows.filter((r) => r.include && !r.live);
  const included = [...keptRows.map((k) => k.r), ...newRows];
  await ensureCompanies(orgId, included, lk);
  const storeIds = await resolveStores(orgId, included);
  const contactIds = await resolveContacts(orgId, included, lk, actorMemberId);
  const inDeal = new Set(dss.filter((d) => !deleteDs.includes(d.ds.id)).map((d) => d.store.id));
  for (const r of newRows) {
    if (inDeal.has(storeIds[r.key].id)) throw new Error(`${r.brand} #${r.storeNumber} is already in this deal.`);
    inDeal.add(storeIds[r.key].id);
  }

  // Re-check at write time: a walker may have checked in, a shift may have started, or a walker may
  // have been assigned since the diff. Any such slot must not be touched — abort instead.
  const writeNow = new Date();
  const okIds = new Set(affected.map((a) => a.slotId));
  const untouchable = (slotIdCol: typeof t.slots.id) =>
    and(
      gt(t.slots.startsAt, writeNow),
      notExists(db.select({ x: sql`1` }).from(t.attendance).where(eq(t.attendance.slotId, slotIdCol))),
      or(isNull(t.slots.workerId), okIds.size ? inArray(t.slots.id, [...okIds]) : sql`false`),
    );
  const CHANGED = "This deal changed while you were editing (a walker checked in, a shift started, or someone was assigned). Reload the editor and apply again.";

  await db.transaction(async (tx) => {
    if (deleteSlotIds.length) {
      const del = await tx.delete(t.slots).where(and(inArray(t.slots.id, deleteSlotIds), untouchable(t.slots.id))).returning({ id: t.slots.id });
      if (del.length !== deleteSlotIds.length) throw new Error(CHANGED);
    }
    if (deleteDs.length) {
      // Only stores whose every slot is still untouched (cascade would otherwise remove worked data).
      const blocked = await tx
        .select({ id: t.slots.id })
        .from(t.slots)
        .where(and(inArray(t.slots.dealStoreId, deleteDs), sql`not (${untouchable(t.slots.id)})`));
      if (blocked.length) throw new Error(CHANGED);
      await tx.delete(t.dealStores).where(inArray(t.dealStores.id, deleteDs));
    }
    for (const u of updateSlots) {
      const upd = await tx
        .update(t.slots)
        .set({ startTime: u.startTime, endTime: u.endTime, startsAt: u.startsAt, endsAt: u.endsAt, noShowAt: null, ...(u.unassign ? { workerId: null, assignedByMemberId: null } : {}) })
        .where(and(eq(t.slots.id, u.id), untouchable(t.slots.id)))
        .returning({ id: t.slots.id });
      if (!upd.length) throw new Error(CHANGED);
    }
    if (insertSlots.length) await tx.insert(t.slots).values(insertSlots);
    for (const { r, ds } of keptRows) {
      const v = dealStoreValues(r, lk, contactIds[r.key] ?? null);
      // Keep what's on the deal NOW for anything the editor didn't change (someone may have changed
      // the manager or Consultant on the deal page while this edit was open).
      if (r.live && r.rep === r.live.rep) { v.repMemberId = ds.repMemberId; v.repRaw = ds.repRaw ?? r.rep; }
      if (r.live && r.live.liquidatorMemberId !== undefined && r.liquidatorMemberId === r.live.liquidatorMemberId && !r.createContact) v.liquidatorMemberId = ds.liquidatorMemberId;
      // A new manager means the old manager's Team Manager no longer approves this store.
      const approver = v.repMemberId !== ds.repMemberId ? { approverMemberId: null } : {};
      await tx.update(t.dealStores).set({ ...v, ...approver }).where(eq(t.dealStores.id, ds.id));
    }
    for (const r of newRows) {
      const store = storeIds[r.key];
      const [ds] = await tx.insert(t.dealStores).values({ dealId, storeId: store.id, ...dealStoreValues(r, lk, contactIds[r.key] ?? null) }).returning({ id: t.dealStores.id });
      const today = todayIn(store.timezone, now);
      const slotRows = slotValues(ds.id, r, draft.dates.filter((d) => d >= today), store.timezone);
      if (slotRows.length) await tx.insert(t.slots).values(slotRows);
    }
    await tx
      .update(t.deals)
      .set({ name: draft.name, brand: draft.brand, startDate: draft.startDate, endDate: draft.endDate, draft: null })
      .where(eq(t.deals.id, dealId));
    await tx.insert(t.auditLog).values({
      orgId,
      actorMemberId,
      action: "deal.edited",
      entityType: "deal",
      entityId: dealId,
      data: { removedSlots: deleteSlotIds.length, removedStores: deleteDs.length, changedSlots: updateSlots.length, addedSlots: insertSlots.length, addedStores: newRows.length, unassigned: affected },
    });
  });
  return { applied: true, affected };
}
