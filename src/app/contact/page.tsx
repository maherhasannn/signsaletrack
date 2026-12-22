import Link from "next/link";
import { Logo } from "@/components/ui";
import { SiteFooter } from "@/components/site-footer";
import { CONTACT_EMAIL, LEGAL_NAME } from "@/lib/company";
import { ContactForm } from "./form";

export const metadata = { title: "Contact", description: "Contact the SignSaleTrack team." };

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-12 text-sm leading-relaxed text-slate-700">
      <Link href="/" aria-label="SignSaleTrack home" className="inline-block text-xl"><Logo /></Link>
      <h1 className="pt-2 text-2xl font-semibold text-slate-900">Contact us</h1>
      <p className="text-base text-slate-600">
        Questions about SignSaleTrack, help with your account, or interested in using it for your company? Send us a message and we&apos;ll reply by email.
      </p>

      <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="font-semibold text-slate-900">Email</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="whitespace-nowrap underline">{CONTACT_EMAIL}</a>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="font-semibold text-slate-900">Sign walkers</p>
          <p>Want work? <Link href="/join" className="underline">Apply here</Link>. For shift questions, contact the manager who scheduled you.</p>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="font-semibold text-slate-900">Text messages</p>
          <p>Reply HELP to any text for help, or STOP to opt out.</p>
        </div>
      </div>

      <div className="card p-6">
        <ContactForm />
      </div>

      <p className="text-slate-500">SignSaleTrack is operated by {LEGAL_NAME}</p>

      <SiteFooter className="border-t border-slate-200 pt-6" />
    </main>
  );
}
