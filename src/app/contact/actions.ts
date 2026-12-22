"use server";

import { Resend } from "resend";
import { CONTACT_EMAIL } from "@/lib/company";

export type ContactValues = { name: string; email: string; company: string; message: string };
export type ContactState = { ok?: boolean; error?: string; values?: ContactValues };

const FROM = process.env.EMAIL_FROM || "SignSaleTrack <notifications@signsaletrack.com>";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function sendContact(_: ContactState, fd: FormData): Promise<ContactState> {
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  // Honeypot: real people never see or fill this field.
  if (get("website")) return { ok: true };

  const name = get("name").slice(0, 120);
  const email = get("email").slice(0, 200);
  const company = get("company").slice(0, 200);
  const message = get("message").slice(0, 5000);
  const values = { name, email, company, message };
  if (!name || !email || !message) return { error: "Please fill in your name, email and message.", values };
  if (!EMAIL_RE.test(email)) return { error: "Please enter a valid email address.", values };

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[contact:skipped] from=${email}\n${message}`);
    return { error: `Sorry, the form isn't working right now. Please email ${CONTACT_EMAIL}.`, values };
  }
  try {
    const r = await new Resend(key).emails.send({
      from: FROM,
      to: CONTACT_EMAIL,
      replyTo: email,
      subject: `Website inquiry from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\nCompany: ${company || "-"}\n\n${message}`,
    });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  } catch (e) {
    console.error("[contact:failed]", e);
    return { error: `Sorry, your message couldn't be sent. Please email ${CONTACT_EMAIL}.`, values };
  }
}
