import { Resend } from "resend";
import { db, t } from "@/db";
import type { NotifyChannel, NotifyEvent } from "@/db/schema";
import { eq } from "drizzle-orm";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = process.env.EMAIL_FROM || "SignSaleTrack <notifications@signsaletrack.com>";

export function appUrl(path = "") {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "") + path;
}

async function log(orgId: string, channel: string, to: string, event: string, body: string, status: string, subject?: string, error?: string) {
  await db.insert(t.notificationLog).values({ orgId, channel, to, event, body, status, subject, error });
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

export async function sendSms(orgId: string, to: string, body: string, event = "generic") {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM;
  const [org] = await db.select({ settings: t.orgs.settings }).from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!sid || !token || !from || !org?.settings.smsEnabled) {
    console.log(`[sms:skipped] to=${to}\n${body}`);
    await log(orgId, "sms", to, event, body, "skipped", undefined, "SMS not enabled");
    return false;
  }
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: from, Body: body }),
    });
    if (!res.ok) throw new Error(await res.text());
    await log(orgId, "sms", to, event, body, "sent");
    return true;
  } catch (e) {
    await log(orgId, "sms", to, event, body, "failed", undefined, String(e));
    return false;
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
  if (ch === "sms" && member.phone) return sendSms(member.orgId, member.phone, `${subject}\n${text}`, event);
  return sendEmail(member.orgId, member.email, subject, text, event);
}
