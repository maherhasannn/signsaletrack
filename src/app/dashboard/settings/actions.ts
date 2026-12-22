"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { NotifyChannel, NotifyEvent, NotifyPrefs, OrgSettings } from "@/db/schema";
import { actionCtx, audit } from "@/lib/session";
import { normalizePhone } from "@/lib/phone";
import { surgeConfigured } from "@/lib/surge";

const EVENTS: NotifyEvent[] = ["checkin_submitted", "checkin_approved", "checkin_rejected", "clock_out", "no_show", "long_shift", "flagged"];
const LIQ_EVENTS: NotifyEvent[] = ["checkin_approved", "clock_out"];

export async function saveMyAlerts(f: FormData) {
  const ctx = await actionCtx();
  const allowed = ctx.member.role === "liquidator" ? LIQ_EVENTS : EVENTS;
  const sms = surgeConfigured() && !!ctx.org.settings.smsEnabled;
  const prefs: NotifyPrefs = {};
  for (const e of allowed) {
    const v = String(f.get(e) || "none") as NotifyChannel;
    prefs[e] = v === "email" || (v === "sms" && sms) ? v : "none";
  }
  const rawPhone = String(f.get("phone") || "").trim();
  const phone = normalizePhone(rawPhone);
  if (rawPhone && !phone) return { ok: false, error: "That mobile number doesn't look right" };
  if (Object.values(prefs).includes("sms") && !phone) return { ok: false, error: "Add a mobile number to receive texts" };
  await db.update(t.members).set({ notifyPrefs: prefs, phone }).where(eq(t.members.id, ctx.member.id));
  revalidatePath("/dashboard/settings");
  return { ok: true };
}

export async function saveOrgSettings(f: FormData) {
  const ctx = await actionCtx(["owner"]);
  const n = (k: string, min: number, max: number, def: number) => {
    const v = Number(f.get(k));
    return Number.isFinite(v) && v >= min && v <= max ? v : def;
  };
  const s = ctx.org.settings;
  const next: OrgSettings = {
    ...s,
    noShowMinutes: n("noShowMinutes", 5, 240, s.noShowMinutes),
    longShiftHours: n("longShiftHours", 1, 24, s.longShiftHours),
    geofenceMeters: n("geofenceMeters", 50, 10000, s.geofenceMeters),
    pingIntervalMinutes: n("pingIntervalMinutes", 10, 240, s.pingIntervalMinutes),
    liquidatorHistoryDays: n("liquidatorHistoryDays", 1, 90, s.liquidatorHistoryDays),
    shiftRulesEn: String(f.get("shiftRulesEn") ?? s.shiftRulesEn),
    shiftRulesEs: String(f.get("shiftRulesEs") ?? s.shiftRulesEs),
    canadaConsentEn: String(f.get("canadaConsentEn") ?? s.canadaConsentEn),
    canadaConsentEs: String(f.get("canadaConsentEs") ?? s.canadaConsentEs),
    // The toggle is only rendered when Surge is configured; otherwise keep the saved value.
    smsEnabled: surgeConfigured() ? f.get("smsEnabled") === "on" : s.smsEnabled,
  };
  await db.update(t.orgs).set({ settings: next, name: String(f.get("orgName") || ctx.org.name) }).where(eq(t.orgs.id, ctx.org.id));
  await audit(ctx, ctx.org.id, "org.settings", "org", ctx.org.id);
  revalidatePath("/dashboard/settings");
  return { ok: true };
}
