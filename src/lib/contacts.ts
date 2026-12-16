import "server-only";
import { and, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { formatPhone, normalizePhone } from "./phone";

export type ContactInfo = { name: string; phone: string | null; role: string };

type DsLike = { repMemberId: string | null; approverMemberId: string | null };

/**
 * Batch version of resolveApprover(): for each (deal store, worker) pair, the manager the walker
 * reports to on that shift — the store's Team Manager if one is set, else the RM's per-worker
 * delegate, else the store's Regional Manager. Returns name + phone keyed by the caller's key.
 */
export async function reportsToBatch(items: { key: string; ds: DsLike; workerId: string | null }[]): Promise<Record<string, ContactInfo | null>> {
  const need = items.filter((i) => i.workerId && !i.ds.approverMemberId && i.ds.repMemberId);
  const wIds = [...new Set(need.map((i) => i.workerId!))];
  const rIds = [...new Set(need.map((i) => i.ds.repMemberId!))];
  const delegates = wIds.length && rIds.length
    ? await db
        .select({ w: t.workerManagers.workerId, m: t.workerManagers.memberId, d: t.workerManagers.delegateMemberId })
        .from(t.workerManagers)
        .where(and(inArray(t.workerManagers.workerId, wIds), inArray(t.workerManagers.memberId, rIds)))
    : [];
  const delegateOf = new Map(delegates.filter((d) => d.d).map((d) => [`${d.w}:${d.m}`, d.d!]));

  const memberIdOf = (i: (typeof items)[number]) =>
    i.ds.approverMemberId ?? (i.workerId && i.ds.repMemberId ? delegateOf.get(`${i.workerId}:${i.ds.repMemberId}`) : undefined) ?? i.ds.repMemberId;

  const ids = [...new Set(items.map(memberIdOf).filter((x): x is string => !!x))];
  const ms = ids.length
    ? await db.select({ id: t.members.id, name: t.members.name, phone: t.members.phone, role: t.members.role }).from(t.members).where(inArray(t.members.id, ids))
    : [];
  const byId = Object.fromEntries(ms.map((m) => [m.id, m]));
  const out: Record<string, ContactInfo | null> = {};
  for (const i of items) {
    const m = byId[memberIdOf(i) ?? ""];
    out[i.key] = m ? { name: m.name, phone: m.phone ? formatPhone(m.phone) : null, role: m.role === "assistant" ? "Team manager" : m.role === "owner" ? "Owner" : "Regional manager" } : null;
  }
  return out;
}

/**
 * The consultant for a deal store: the name/phone from the deal spreadsheet, falling back to the
 * linked Consultant login's profile when the sheet left them blank.
 */
export function consultantFor(
  ds: { consultantName: string | null; consultantPhone: string | null; liquidatorMemberId: string | null },
  membersById: Record<string, { name: string; phone?: string | null }>,
): ContactInfo | null {
  const m = ds.liquidatorMemberId ? membersById[ds.liquidatorMemberId] : undefined;
  const name = ds.consultantName?.trim() || m?.name;
  if (!name) return null;
  const phone = ds.consultantPhone?.trim() || m?.phone || null;
  return { name, phone: phone ? formatPhone(normalizePhone(phone) ?? phone) : null, role: "Consultant" };
}
