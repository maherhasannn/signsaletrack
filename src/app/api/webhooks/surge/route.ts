import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { normalizePhone } from "@/lib/phone";
import { surgeContactPhone, surgeSend, verifySurgeWebhook } from "@/lib/surge";

export const dynamic = "force-dynamic";

const NO_ORG = "00000000-0000-0000-0000-000000000000";
const HELP_WORDS = new Set(["HELP", "INFO", "AYUDA"]);
const HELP_TEXT =
  "SignSaleTrack: shift check-in links and alerts for sign walkers and managers. Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out. Help: signsaletrack.com/sms";

type Msg = { id?: string; body?: string; failure_reason?: string; conversation?: { contact?: { phone_number?: string } } };
type Evt = { type?: string; data?: Msg & { id?: string } };

/** The org that last texted this number, so inbound messages land in the right log. */
async function orgForPhone(phone: string) {
  const [r] = await db
    .select({ orgId: t.notificationLog.orgId })
    .from(t.notificationLog)
    .where(and(eq(t.notificationLog.channel, "sms"), eq(t.notificationLog.to, phone)))
    .orderBy(desc(t.notificationLog.createdAt))
    .limit(1);
  return r?.orgId ?? NO_ORG;
}

export async function POST(req: Request) {
  const secret = process.env.SURGE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  const raw = await req.text();
  if (!verifySurgeWebhook(raw, req.headers, secret)) return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  let evt: Evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const d = evt.data ?? {};

  switch (evt.type) {
    case "message.delivered":
      if (d.id) {
        await db
          .update(t.notificationLog)
          .set({ status: "delivered" })
          .where(and(eq(t.notificationLog.providerId, d.id), inArray(t.notificationLog.status, ["sent"])));
      }
      break;
    case "message.failed":
      if (d.id) {
        await db
          .update(t.notificationLog)
          .set({ status: "failed", error: d.failure_reason ?? "failed" })
          .where(and(eq(t.notificationLog.providerId, d.id), inArray(t.notificationLog.status, ["sent", "delivered"])));
        const phone = normalizePhone(d.conversation?.contact?.phone_number);
        if (d.failure_reason === "opted_out" && phone) await db.insert(t.smsOptOuts).values({ phone, source: "stop" }).onConflictDoNothing();
      }
      break;
    case "contact.opted_out":
    case "contact.opted_in": {
      const phone = d.id ? normalizePhone(await surgeContactPhone(d.id)) : null;
      if (!phone) break;
      if (evt.type === "contact.opted_out") await db.insert(t.smsOptOuts).values({ phone, source: "stop" }).onConflictDoNothing();
      else await db.delete(t.smsOptOuts).where(eq(t.smsOptOuts.phone, phone));
      break;
    }
    case "message.received": {
      const phone = normalizePhone(d.conversation?.contact?.phone_number);
      if (!phone || !d.id) break;
      // Surge may deliver an event more than once; the inbound message id makes this idempotent.
      const [seen] = await db.select({ id: t.notificationLog.id }).from(t.notificationLog).where(eq(t.notificationLog.providerId, d.id)).limit(1);
      if (seen) break;
      const orgId = await orgForPhone(phone);
      const body = (d.body ?? "").trim();
      await db.insert(t.notificationLog).values({ orgId, channel: "sms_in", to: phone, event: "inbound", body: body || "(no text)", status: "received", providerId: d.id });
      if (HELP_WORDS.has(body.toUpperCase())) {
        try {
          const r = await surgeSend(phone, HELP_TEXT);
          await db.insert(t.notificationLog).values({ orgId, channel: "sms", to: phone, event: "help_reply", body: HELP_TEXT, status: "sent", providerId: r.id });
        } catch (e) {
          console.warn("[surge] HELP reply failed", e);
        }
      }
      break;
    }
  }
  return NextResponse.json({ ok: true });
}
