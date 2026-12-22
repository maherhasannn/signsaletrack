import { Resend } from "resend";
import { db, t } from "@/db";
import type { NotifyChannel, NotifyEvent } from "@/db/schema";
import { eq } from "drizzle-orm";
import { normalizePhone } from "./phone";
import { SurgeError, surgeConfigured, surgeSend } from "./surge";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = process.env.EMAIL_FROM || "SignSaleTrack <notifications@signsaletrack.com>";

export function appUrl(path = "") {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "") + path;
}

async function log(orgId: string, channel: string, to: string, event: string, body: string, status: string, subject?: string, error?: string, providerId?: string) {
  await db.insert(t.notificationLog).values({ orgId, channel, to, event, body, status, subject, error, providerId });
}

export type EmailOpts = { attachments?: { filename: string; content: Buffer }[]; replyTo?: string };

export async function sendEmail(orgId: string, to: string, subject: string, text: string, event = "generic", opts: EmailOpts = {}) {
  if (!resend) {
    console.log(`[email:skipped] to=${to} subject=${subject}\n${text}`);
    await log(orgId, "email", to, event, text, "skipped", subject, "RESEND_API_KEY not set");
    return false;
  }
  try {
    const r = await resend.emails.send({ from: FROM, to, subject, text, attachments: opts.attachments, replyTo: opts.replyTo });
    if (r.error) throw new Error(r.error.message);
    await log(orgId, "email", to, event, text, "sent", subject);
    return true;
  } catch (e) {
    await log(orgId, "email", to, event, text, "failed", subject, String(e));
    return false;
  }
}

/** True when Surge is configured and the org's owner has turned texting on. */
export async function smsOn(orgId: string, settings?: { smsEnabled?: boolean }) {
  if (!surgeConfigured()) return false;
  if (settings) return !!settings.smsEnabled;
  const [org] = await db.select({ settings: t.orgs.settings }).from(t.orgs).where(eq(t.orgs.id, orgId));
  return !!org?.settings.smsEnabled;
}

const SMS_MAX = 1600;

/** Plain-language reason a text wasn't sent, for showing to managers. */
export function smsReason(error: string) {
  if (error.startsWith("unregistered_number")) return "texting isn't active yet: the number is still waiting for carrier verification";
  if (error.startsWith("opted_out") || error === "Recipient replied STOP") return "this person replied STOP to texts";
  if (error.startsWith("invalid_api_key") || error.startsWith("http_401")) return "texting is misconfigured (bad Surge key)";
  if (error === "SMS not enabled") return "texting is turned off in Settings";
  if (error === "Invalid phone number") return "the phone number isn't valid";
  return error;
}

export async function sendSms(orgId: string, to: string, body: string, event = "generic") {
  return (await sendSmsDetailed(orgId, to, body, event)).ok;
}

export async function sendSmsDetailed(orgId: string, to: string, body: string, event = "generic"): Promise<{ ok: boolean; error?: string }> {
  const phone = normalizePhone(to);
  let text = body.startsWith("SignSaleTrack") ? body : `SignSaleTrack: ${body}`;
  if (text.length > SMS_MAX) text = text.slice(0, SMS_MAX - 1) + "…";
  if (!phone) {
    await log(orgId, "sms", to, event, text, "skipped", undefined, "Invalid phone number");
    return { ok: false, error: "Invalid phone number" };
  }
  if (!(await smsOn(orgId))) {
    console.log(`[sms:skipped] to=${phone}\n${text}`);
    await log(orgId, "sms", phone, event, text, "skipped", undefined, "SMS not enabled");
    return { ok: false, error: "SMS not enabled" };
  }
  const [opted] = await db.select({ phone: t.smsOptOuts.phone }).from(t.smsOptOuts).where(eq(t.smsOptOuts.phone, phone));
  if (opted) {
    await log(orgId, "sms", phone, event, text, "skipped", undefined, "Recipient replied STOP");
    return { ok: false, error: "Recipient replied STOP" };
  }
  try {
    const r = await surgeSend(phone, text);
    await log(orgId, "sms", phone, event, text, "sent", undefined, undefined, r.id);
    return { ok: true };
  } catch (e) {
    if (e instanceof SurgeError && e.type === "opted_out") {
      await db.insert(t.smsOptOuts).values({ phone, source: "api_error" }).onConflictDoNothing();
    }
    const error = String(e instanceof Error ? e.message : e);
    await log(orgId, "sms", phone, event, text, "failed", undefined, error);
    return { ok: false, error };
  }
}

export const EVENT_LABELS: Record<NotifyEvent, string> = {
  checkin_submitted: "Check-in submitted (needs approval)",
  checkin_approved: "Check-in approved",
  checkin_rejected: "Check-in rejected",
  clock_out: "Clock-out",
  no_show: "No-show",
  long_shift: "Still clocked in 6h after start",
  flagged: "Flagged check-in (no GPS / outside geofence)",
};

/** Notify a member on an event according to their channel preference. */
export async function notifyMember(
  member: { orgId: string; email: string; phone: string | null; notifyPrefs: Partial<Record<NotifyEvent, NotifyChannel>> },
  event: NotifyEvent,
  subject: string,
  text: string,
  defaultChannel: NotifyChannel = "email",
) {
  const ch = member.notifyPrefs?.[event] ?? defaultChannel;
  if (ch === "none") return;
  if (ch === "sms" && member.phone) {
    if (await sendSms(member.orgId, member.phone, `${subject}\n${text}`, event)) return true;
    // Texting unavailable or failed: fall back to email so the alert isn't lost.
  }
  return sendEmail(member.orgId, member.email, subject, text, event);
}
