import Link from "next/link";
import { CONTACT_EMAIL, LEGAL_NAME } from "@/lib/company";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Privacy Policy" };

const EFFECTIVE = "December 21, 2026";
const CONTACT = CONTACT_EMAIL;

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="pt-2 text-lg font-semibold text-slate-900">{children}</h2>;
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-12 text-sm leading-relaxed text-slate-700">
      <Link href="/" className="text-sm font-medium text-slate-500 hover:text-slate-800">← SignSaleTrack</Link>
      <h1 className="text-2xl font-semibold text-slate-900">Privacy Policy</h1>
      <p className="text-slate-500">Effective {EFFECTIVE}</p>
      <p>
        SignSaleTrack (signsaletrack.com) is operated by {LEGAL_NAME} (&quot;we&quot;, &quot;us&quot;). SignSaleTrack is a tool that companies use to
        schedule sign walkers at store sales, record their check-ins and hours, and keep their managers and store consultants informed. This policy
        explains what information we collect, how we use it, who we share it with, and the choices you have.
      </p>

      <p>Use of SignSaleTrack is also governed by our <Link href="/terms" className="underline">Terms &amp; Conditions</Link>.</p>

      <H>Information we collect</H>
      <p><strong>Sign walkers.</strong> When a manager schedules you or you apply to work, we collect:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Your name, mobile number, email address (optional), city, state or province, country and preferred language.</li>
        <li>Whether you agreed to receive text messages, the shift rules, the contractor acknowledgment and, in Canada, the privacy notice, with the time you agreed.</li>
        <li>
          When you check in and clock out: photos you take with your phone&apos;s camera (for example, the store&apos;s sign-in sheet and the signs you are holding),
          the time, and your device&apos;s location (GPS coordinates and accuracy) if you allow it.
        </li>
        <li>While you are on a shift: your location at regular intervals (and whenever you tap &quot;I&apos;m on site&quot;), if you allow it.</li>
        <li>Your shift times, hours worked, and any notes or adjustments a manager makes.</li>
      </ul>
      <p>
        We only collect location while your check-in page is open on your screen: when you check in or clock out, when you tap &quot;I&apos;m on site&quot;, and at regular
        intervals during your shift. We do not track your location when the page is closed or in the background.
        If you deny location access you can still check in; the check-in is marked for your manager to review.
      </p>
      <p><strong>Managers and store consultants.</strong> When you have an account we collect your name, email address, password (stored only in hashed form), mobile number if you add one, role, and alert preferences.</p>
      <p>
        <strong>Technical information.</strong> When you sign in we store a session cookie and record the IP address and browser type for that session, to keep you signed in
        and protect your account. We also keep a log of actions taken in the app (for example, approving a check-in or editing a deal) and of the emails and texts it sends.
      </p>

      <H>How we use information</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>To send sign walkers their personal check-in links and to record check-ins, clock-outs and hours.</li>
        <li>To confirm that a walker was at the right store at the right time, and to flag check-ins with no location or far from the store.</li>
        <li>To alert managers and consultants about check-ins, approvals, clock-outs, no-shows and long shifts by email or text, as they choose.</li>
        <li>To produce hours reports and shift records for payroll, billing and resolving disputes.</li>
        <li>To operate, secure and improve the service, and to comply with the law.</li>
      </ul>
      <p>We do not sell personal information, and we do not use it for advertising.</p>

      <H>Who can see your information</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Your company&apos;s managers</strong> (owners, regional managers and team managers) see the walkers, check-ins, photos, locations and hours for the stores they manage.</li>
        <li><strong>Store consultants</strong> for a sale see approved check-ins at their stores, the walker&apos;s name, and the walker&apos;s manager&apos;s contact details, for a limited period.</li>
        <li><strong>Recipients a manager chooses.</strong> A manager can email a completed shift record (including its photos, locations and history) to a person such as a finance or billing contact, for payroll or dispute resolution.</li>
        <li>
          <strong>Service providers</strong> that run the service for us, under contract and only for that purpose: Vercel (hosting and photo storage), Neon (database),
          Resend (email delivery), Surge (text-message delivery) and Google Maps Platform (maps and addresses).
        </li>
        <li><strong>Legal reasons.</strong> We may disclose information if required by law, or to protect the rights, safety or property of our users, the public or us.</li>
      </ul>

      <H>Text messages</H>
      <p>
        We text sign walkers their check-in links and text managers and consultants the alerts they choose. Message frequency varies, and message and data rates may apply.
        Reply STOP to stop receiving texts, START to resume, or HELP for help. We do not sell, rent or share mobile numbers or text-message opt-in information with
        third parties or affiliates for their marketing purposes.
      </p>

      <H>How long we keep information</H>
      <p>
        Check-in photos and location data are deleted automatically 6 months after the shift. Shift times and hours are kept as long as the company using
        SignSaleTrack keeps its account, because they are needed for payroll and billing records. Account information is kept until the account is removed.
        We may keep limited records longer where the law requires.
      </p>

      <H>Cookies</H>
      <p>We use only the cookies needed to keep you signed in. We do not use advertising or analytics cookies.</p>

      <H>Security</H>
      <p>
        Information is sent over encrypted connections (HTTPS). Photos are stored privately and are only shown to signed-in users with access to that store.
        Each walker&apos;s check-in link is unique and stops working when it is replaced. No system is perfectly secure, but we work to protect your information.
      </p>

      <H>Your choices and rights</H>
      <p>
        You can ask to see, correct or delete your personal information by emailing <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>. Managers can update their
        own details and alert choices in Settings. Depending on where you live (for example California or Canada), you may have additional rights under local law,
        and we will respond to requests as those laws require. If you work for a company that uses SignSaleTrack, we may forward your request to that company,
        since it decides how your work records are used.
      </p>

      <H>Children</H>
      <p>SignSaleTrack is not directed to children under 13, and we do not knowingly collect information from them.</p>

      <H>Changes to this policy</H>
      <p>If we change this policy we will post the new version on this page with a new effective date.</p>

      <H>Contact us</H>
      <p>{LEGAL_NAME} · <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a></p>

      <p className="border-t border-slate-200 pt-4">
        All the above categories exclude text messaging originator opt-in data and consent; this information will not be shared with any third parties.
      </p>
      <SiteFooter className="border-t border-slate-200 pt-6" />
    </main>
  );
}
