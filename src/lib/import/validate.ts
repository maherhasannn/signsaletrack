import type { Draft, DraftRow } from "./types";

export type RowIssue = { field: string; message: string };

export type Lookups = {
  aliases: Record<string, string>; // ALIAS → memberId
  companies: Record<string, string>; // CODE → companyId
};

export function rowIssues(row: DraftRow, dates: string[], lk: Lookups): RowIssue[] {
  const issues: RowIssue[] = [];
  if (!row.include) return issues;
  if (!row.storeNumber) issues.push({ field: "storeNumber", message: "Store # missing" });
  if (!row.brand) issues.push({ field: "brand", message: "Brand missing" });
  if (!row.address) issues.push({ field: "address", message: "Address missing" });
  if (!row.city) issues.push({ field: "city", message: "City missing" });
  if (!row.state) issues.push({ field: "state", message: "State missing" });
  if (!row.walkers || row.walkers < 1) issues.push({ field: "walkers", message: "Walkers missing" });
  // Company is optional. A live-edited store keeps its current manager while its REP is unchanged.
  const keepsRep = row.live && row.rep === row.live.rep && !!row.live.repMemberId;
  if (!row.rep && !keepsRep) issues.push({ field: "rep", message: "REP missing" });
  else if (!keepsRep && !lk.aliases[row.rep.toUpperCase()]) issues.push({ field: "rep", message: `REP "${row.rep}" isn't mapped to a manager` });
  for (const d of dates) {
    const c = row.days[d];
    if (!c || c.kind === "missing") issues.push({ field: `day:${d}`, message: `${d}: shift time or Closed needed` });
    else if (c.kind === "marked") issues.push({ field: `day:${d}`, message: `${d}: shift time needed` });
  }
  return issues;
}

export function draftIssues(draft: Draft, lk: Lookups) {
  const top: string[] = [];
  if (!draft.name.trim()) top.push("Deal name is required");
  if (!draft.startDate || !draft.endDate) top.push("Deal start and end dates are required");
  else if (draft.startDate > draft.endDate) top.push("Start date is after end date");
  const byRow: Record<string, RowIssue[]> = {};
  let count = 0;
  for (const r of draft.rows) {
    const iss = rowIssues(r, draft.dates, lk);
    if (iss.length) {
      byRow[r.key] = iss;
      count += iss.length;
    }
  }
  if (!draft.rows.some((r) => r.include)) top.push("No stores included");
  return { top, byRow, count: count + top.length };
}
