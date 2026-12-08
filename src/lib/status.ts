import { hoursBetween } from "./time";

export type SlotStatus = "open" | "assigned" | "late" | "no_show" | "pending" | "rejected" | "on_post" | "done";

export type SlotLike = { startsAt: Date; workerId: string | null; noShowAt: Date | null };
export type AttLike = {
  status: "pending" | "approved" | "rejected";
  clockInAt: Date;
  clockOutAt: Date | null;
  adjustedInAt: Date | null;
  adjustedOutAt: Date | null;
} | null;

export function slotStatus(slot: SlotLike, att: AttLike, now = new Date(), noShowMinutes = 30): SlotStatus {
  if (att) {
    if (att.status === "rejected") return "rejected";
    if (att.clockOutAt || att.adjustedOutAt) return "done";
    if (att.status === "pending") return "pending";
    return "on_post";
  }
  if (!slot.workerId) return "open";
  if (slot.noShowAt || now.getTime() > slot.startsAt.getTime() + noShowMinutes * 60_000) return "no_show";
  if (now.getTime() > slot.startsAt.getTime()) return "late";
  return "assigned";
}

export const STATUS_META: Record<SlotStatus, { label: string; color: string; cell: string }> = {
  open: { label: "Open", color: "gray", cell: "border-dashed border-slate-300 bg-white text-slate-400" },
  assigned: { label: "Assigned", color: "blue", cell: "border-sky-200 bg-sky-50 text-sky-900" },
  late: { label: "Late", color: "yellow", cell: "border-amber-300 bg-amber-50 text-amber-900" },
  no_show: { label: "No-show", color: "red", cell: "border-red-300 bg-red-50 text-red-900" },
  pending: { label: "Pending approval", color: "yellow", cell: "border-amber-300 bg-amber-100 text-amber-900" },
  rejected: { label: "Rejected", color: "red", cell: "border-red-300 bg-red-100 text-red-900" },
  on_post: { label: "On post", color: "green", cell: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  done: { label: "Clocked out", color: "purple", cell: "border-violet-200 bg-violet-50 text-violet-900" },
};

/** Billable hours for an attendance record (exact, includes manager adjustments). Open shifts count up to now. */
export function attHours(att: NonNullable<AttLike>, now?: Date) {
  const start = att.adjustedInAt ?? att.clockInAt;
  const end = att.adjustedOutAt ?? att.clockOutAt ?? (now ?? null);
  return hoursBetween(start, end);
}
