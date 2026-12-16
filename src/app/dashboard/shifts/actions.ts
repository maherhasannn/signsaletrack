"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";
import { slotScope } from "@/lib/scope";
import { onReviewed } from "@/lib/events";
import { localToUtc } from "@/lib/time";
import { sendEmail } from "@/lib/notify";
import { buildShiftReport, isCompleted, loadShiftForReport } from "@/lib/shift-report";

type R = { ok: boolean; error?: string };

async function load(attendanceId: string) {
  const ctx = await actionCtx(["owner", "regional", "assistant"]);
  const [row] = await db
    .select({ att: t.attendance, slot: t.slots, ds: t.dealStores, store: t.stores, deal: t.deals })
    .from(t.attendance)
    .innerJoin(t.slots, eq(t.slots.id, t.attendance.slotId))
    .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .where(and(eq(t.attendance.id, attendanceId), slotScope(ctx)));
  if (!row) throw new Error("Not found or not in your scope");
  return { ctx, ...row };
}

function refresh(id: string, dealId: string) {
  revalidatePath(`/dashboard/shifts/${id}`);
  revalidatePath("/dashboard/approvals");
  revalidatePath("/dashboard");
  revalidatePath(`/dashboard/deals/${dealId}`);
}

export async function review(attendanceIds: string[], approve: boolean, reason?: string): Promise<R & { count?: number }> {
  try {
    if (!approve && !reason?.trim()) return { ok: false, error: "Give a reason so the worker knows what to fix" };
    let n = 0;
    for (const id of attendanceIds) {
      const { ctx, att, deal } = await load(id);
      if (att.status !== "pending" && !(att.status === "rejected" && approve)) continue;
      await db
        .update(t.attendance)
        .set({ status: approve ? "approved" : "rejected", reviewedAt: new Date(), reviewedByMemberId: ctx.member.id, rejectReason: approve ? null : reason!.trim() })
        .where(eq(t.attendance.id, id));
      await audit(ctx, ctx.org.id, approve ? "attendance.approved" : "attendance.rejected", "attendance", id, { reason });
      after(() => onReviewed(id, approve));
      refresh(id, deal.id);
      n++;
    }
    return { ok: true, count: n };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Manager time correction. Times are entered in the store's local time (HH:MM) on the shift date. */
export async function adjustTimes(attendanceId: string, form: FormData): Promise<R> {
  try {
    const { ctx, att, slot, store, deal } = await load(attendanceId);
    const inStr = String(form.get("in") || "").trim();
    const outStr = String(form.get("out") || "").trim();
    const reason = String(form.get("reason") || "").trim();
    if (!reason) return { ok: false, error: "A reason is required for time corrections" };
    const re = /^\d{2}:\d{2}$/;
    if (inStr && !re.test(inStr)) return { ok: false, error: "Use HH:MM for clock-in" };
    if (outStr && !re.test(outStr)) return { ok: false, error: "Use HH:MM for clock-out" };
    const adjIn = inStr ? localToUtc(slot.date, inStr, store.timezone) : null;
    let adjOut = outStr ? localToUtc(slot.date, outStr, store.timezone) : null;
    if (adjOut && adjIn && adjOut <= adjIn) adjOut = new Date(adjOut.getTime() + 86_400_000); // past midnight
    const effIn = adjIn ?? att.clockInAt;
    const effOut = adjOut ?? att.clockOutAt;
    if (effOut && effOut <= effIn) return { ok: false, error: "Clock-out must be after clock-in" };
    await db
      .update(t.attendance)
      .set({ adjustedInAt: adjIn, adjustedOutAt: adjOut, adjustReason: reason, adjustedByMemberId: ctx.member.id })
      .where(eq(t.attendance.id, attendanceId));
    await audit(ctx, ctx.org.id, "attendance.adjusted", "attendance", attendanceId, { in: inStr, out: outStr, reason });
    refresh(attendanceId, deal.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Manager clocks a worker out (e.g. phone died). Requires a reason; recorded in the audit log. */
export async function managerClockOut(attendanceId: string, form: FormData): Promise<R> {
  try {
    const { ctx, att, slot, store, deal } = await load(attendanceId);
    if (att.clockOutAt) return { ok: false, error: "Already clocked out" };
    const outStr = String(form.get("out") || "").trim();
    const reason = String(form.get("reason") || "").trim();
    if (!/^\d{2}:\d{2}$/.test(outStr) || !reason) return { ok: false, error: "Time (HH:MM) and reason are required" };
    let out = localToUtc(slot.date, outStr, store.timezone);
    if (out <= att.clockInAt) out = new Date(out.getTime() + 86_400_000);
    await db.update(t.attendance).set({ clockOutAt: out, adjustReason: `Manager clock-out: ${reason}`, adjustedByMemberId: ctx.member.id }).where(eq(t.attendance.id, attendanceId));
    await audit(ctx, ctx.org.id, "attendance.manager_clockout", "attendance", attendanceId, { out: outStr, reason });
    refresh(attendanceId, deal.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Email the full shift record (PDF) to someone outside SignSaleTrack, e.g. Finance, for disputes.
 * Managers only (owner / regional / team manager), completed shifts only. Remembers recent recipients.
 */
export async function sendShiftToFinance(attendanceId: string, toRaw: string, note?: string): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const to = toRaw.trim().toLowerCase();
    if (!EMAIL_RE.test(to) || to.length > 200) return { ok: false, error: "Enter a valid email address" };
    const row = await loadShiftForReport(ctx, attendanceId);
    if (!row) return { ok: false, error: "Not found or not in your scope" };
    if (!isCompleted(row.att)) return { ok: false, error: "Only completed (clocked-out) shifts can be sent" };
    // Throttle: at most 20 finance emails per manager per hour.
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(t.auditLog)
      .where(and(eq(t.auditLog.actorMemberId, ctx.member.id), eq(t.auditLog.action, "attendance.sent_to_finance"), gt(t.auditLog.createdAt, new Date(Date.now() - 3_600_000))));
    if (n >= 20) return { ok: false, error: "You've sent 20 shift records in the last hour. Please try again later." };
    const report = await buildShiftReport(ctx, attendanceId);
    if (!report) return { ok: false, error: "Not found" };
    const msg = (note?.trim() ? `${note.trim().slice(0, 2000)}\n\n` : "") +
      `${ctx.member.name} (${ctx.org.name}) sent you the attached shift record from SignSaleTrack.\n\n${report.summary}\n\n` +
      `The PDF includes check-in/out times, billable hours, approval, all photos, and every GPS location ping with a map. No account is needed.\n` +
      `Questions? Reply to this email to reach ${ctx.member.name}.`;
    const sent = await sendEmail(ctx.org.id, to, `Shift record: ${report.title}`, msg, "finance_export", {
      attachments: [{ filename: report.filename, content: Buffer.from(report.pdf) }],
      replyTo: ctx.member.email,
    });
    if (!sent) return { ok: false, error: "Email could not be sent (check the email settings)" };
    // Remember recent recipients (most recent first, max 8). Only this key is written, atomically,
    // so a concurrent Settings save can't be overwritten.
    await db.execute(sql`
      update orgs set settings = jsonb_set(settings, '{financeRecipients}', (
        select coalesce(jsonb_agg(e), '[]'::jsonb) from (
          select e from (
            select ${to}::text as e, 0 as ord
            union all
            select value, ord from jsonb_array_elements_text(coalesce(settings->'financeRecipients', '[]'::jsonb)) with ordinality as x(value, ord)
            where value <> ${to}
          ) u order by ord limit 8
        ) l
      ))
      where id = ${ctx.org.id}`);
    await audit(ctx, ctx.org.id, "attendance.sent_to_finance", "attendance", attendanceId, { to });
    revalidatePath(`/dashboard/shifts/${attendanceId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed" };
  }
}
