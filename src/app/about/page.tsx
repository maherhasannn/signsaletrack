import Link from "next/link";
import { Logo } from "@/components/ui";
import { SiteFooter } from "@/components/site-footer";
import { CONTACT_EMAIL, LEGAL_NAME } from "@/lib/company";

export const metadata = {
  title: "About",
  description: "SignSaleTrack schedules sign walkers at store sales and verifies every shift with photo and GPS check-ins.",
};

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="pt-4 text-lg font-semibold text-slate-900">{children}</h2>;
}

const STEPS = [
  { t: "Schedule", d: "A manager creates a sale for a store, picks the dates and hours, and assigns sign walkers." },
  { t: "Send the link", d: "Each walker gets a personal check-in link by text or email. No app to download and no password." },
  { t: "Check in on site", d: "At the store the walker opens the link, takes a photo and checks in. The phone's location confirms they are on site." },
  { t: "Review and export", d: "Managers watch check-ins live, approve hours and export billable hours to Excel." },
];

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-12 text-sm leading-relaxed text-slate-700">
      <Link href="/" aria-label="SignSaleTrack home" className="inline-block text-xl"><Logo /></Link>
      <h1 className="pt-2 text-2xl font-semibold text-slate-900">About SignSaleTrack</h1>
      <p className="text-base text-slate-600">
        SignSaleTrack is scheduling and check-in software for the sign walkers who promote store sales, such as liquidation and store-closing sales.
        It lets a company know that every walker showed up at the right store, at the right time, for the hours it is billing.
      </p>

      <H>Who we are</H>
      <p>
        SignSaleTrack is built and operated by {LEGAL_NAME}, a company that staffs sign walkers for retail store sales. We built SignSaleTrack to replace
        phone calls, group texts and paper timesheets with a simple record of every shift.
      </p>

      <H>How it works</H>
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.t} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-semibold text-orange-700">{i + 1}</span>
            <span><strong className="text-slate-900">{s.t}.</strong> {s.d}</span>
          </li>
        ))}
      </ol>

      <H>Who uses it</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Companies and managers</strong> who run sign crews: owners, regional managers and team managers.</li>
        <li><strong>Store consultants</strong>, who get view-only access to check-ins at their stores.</li>
        <li><strong>Sign walkers</strong>, who apply online and check in from their own phones.</li>
      </ul>

      <H>Text messages</H>
      <p>
        We send text messages only to people who have agreed to receive them: walkers get their shift check-in links and schedule updates, and managers
        get the alerts they turn on. We never send marketing texts. Reply STOP to any message to opt out. See our{" "}
        <Link href="/terms" className="underline">Terms &amp; Conditions</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.
      </p>

      <H>Get in touch</H>
      <p>
        Questions about SignSaleTrack, or want to use it for your crew? <Link href="/contact" className="underline">Contact us</Link> or email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>. Looking for work as a sign walker?{" "}
        <Link href="/join" className="underline">Apply here</Link>.
      </p>

      <SiteFooter className="border-t border-slate-200 pt-6" />
    </main>
  );
}
