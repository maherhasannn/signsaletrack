import Link from "next/link";
import { CONTACT_EMAIL, LEGAL_NAME } from "@/lib/company";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Terms & Conditions" };

const EFFECTIVE = "December 21, 2026";
const CONTACT = CONTACT_EMAIL;

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="pt-2 text-lg font-semibold text-slate-900">{children}</h2>;
}

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-12 text-sm leading-relaxed text-slate-700">
      <Link href="/" className="text-sm font-medium text-slate-500 hover:text-slate-800">← SignSaleTrack</Link>
      <h1 className="text-2xl font-semibold text-slate-900">Terms &amp; Conditions</h1>
      <p className="text-slate-500">Effective {EFFECTIVE}</p>
      <p>
        These Terms &amp; Conditions (&quot;Terms&quot;) govern your use of SignSaleTrack (signsaletrack.com and its check-in links and messages), operated by
        {LEGAL_NAME} (&quot;we&quot;, &quot;us&quot;). By creating an account, applying to work, opening a check-in link or otherwise using SignSaleTrack, you agree to
        these Terms and to our <Link href="/privacy" className="underline">Privacy Policy</Link>. If you do not agree, do not use SignSaleTrack.
      </p>

      <H>1. What SignSaleTrack is</H>
      <p>
        SignSaleTrack is software that companies use to schedule sign walkers at store sales, record check-ins, clock-outs and hours, and keep managers and
        store consultants informed. SignSaleTrack is a record-keeping and communication tool. It does not itself hire, employ, supervise or pay anyone.
      </p>

      <H>2. Who uses it</H>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Companies</strong> (organizations) that sign up to manage their sales, and their <strong>managers</strong>: owners, regional managers and team managers.</li>
        <li><strong>Store consultants</strong> who are given view-only access to check-ins at their stores.</li>
        <li><strong>Sign walkers</strong> who apply to work or are scheduled by a manager and use a personal check-in link.</li>
      </ul>

      <H>3. Sign walkers</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Your work arrangement, including pay, is between you and the company or manager that scheduled you, not with {LEGAL_NAME} and not with the store.
          By checking in you acknowledge that you are not a representative of any store or company but a private contractor, as stated in the shift rules.
        </li>
        <li>Your check-in link is personal. Do not share it or let anyone else check in for you.</li>
        <li>
          Information you submit must be true: photos must be taken at the time and place of your shift, and you must not falsify locations, times or photos.
          Check-ins with no location, or far from the store, are flagged for your manager.
        </li>
        <li>Follow the shift rules shown on your check-in page and the instructions of the store and your manager.</li>
      </ul>

      <H>4. Accounts and companies</H>
      <ul className="list-disc space-y-1 pl-5">
        <li>You must give accurate information and keep your password secure. You are responsible for activity under your account; tell us promptly if you think it has been misused.</li>
        <li>
          A company that uses SignSaleTrack is responsible for the people it invites and schedules, for having a lawful basis to collect and use their information
          (including any consent needed to text them), and for how it uses the records SignSaleTrack produces, such as hours for payroll.
        </li>
        <li>Managers must review check-ins, hours and adjustments for accuracy. SignSaleTrack records what is submitted; it does not guarantee that hours are correct.</li>
      </ul>

      <H>5. Text messages</H>
      <p>
        By giving us your mobile number for this purpose (for example, by ticking the text-message box when you apply, giving your number to your manager to
        receive your check-in link, or choosing text alerts in Settings), you agree to receive text messages from SignSaleTrack: check-in links for sign walkers,
        and shift alerts for managers and consultants. These are operational messages, not marketing.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Message frequency varies. Sign walkers typically receive one text per sale they are scheduled for (plus any resent link). Managers and consultants receive one text per alert they turn on, which can be several a day during a sale. Message and data rates may apply.</li>
        <li>Reply <strong>STOP</strong> to cancel at any time; you will receive no further texts unless you reply <strong>START</strong>. Reply <strong>HELP</strong> for help, or email {CONTACT}.</li>
        <li>Carriers are not liable for delayed or undelivered messages.</li>
        <li>Consent to receive texts is not a condition of any purchase. Your mobile number and text-message consent are not shared with any third parties. See our <Link href="/privacy" className="underline">Privacy Policy</Link>.</li>
      </ul>

      <H>6. Acceptable use</H>
      <p>You agree not to:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>submit false, misleading or someone else&apos;s information, photos or locations;</li>
        <li>access data or accounts you are not authorized to see, or share check-in links or login details;</li>
        <li>interfere with, probe, overload or attempt to break the security of SignSaleTrack, or scrape or copy it by automated means;</li>
        <li>use SignSaleTrack to harass anyone, to send spam, or for any unlawful purpose.</li>
      </ul>

      <H>7. Your content</H>
      <p>
        Photos, notes and other information you submit remain yours or your company&apos;s. You give us permission to store, process, display and transmit them
        as needed to provide SignSaleTrack, as described in the <Link href="/privacy" className="underline">Privacy Policy</Link>. Photos and location data are
        deleted automatically 6 months after the shift.
      </p>

      <H>8. Our service</H>
      <p>
        SignSaleTrack, including its software, design and name, belongs to {LEGAL_NAME} We may change, suspend or discontinue features at any time. We may
        suspend or end access for anyone who breaks these Terms or puts the service or other users at risk. A company may remove its users at any time.
      </p>

      <H>9. Disclaimers</H>
      <p>
        SignSaleTrack is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent permitted by law, we make no warranties of any kind, express or implied,
        including that the service will be uninterrupted or error-free, that locations reported by devices are accurate, or that messages will be delivered.
      </p>

      <H>10. Limitation of liability</H>
      <p>
        To the fullest extent permitted by law, {LEGAL_NAME} will not be liable for any indirect, incidental, special, consequential or punitive damages, or
        for lost wages, profits, revenue or data, arising from your use of SignSaleTrack. Our total liability for any claim relating to SignSaleTrack is limited to
        the greater of the amount you paid us for SignSaleTrack in the 12 months before the claim, or US $100. Some jurisdictions do not allow these
        limitations, so they may not apply to you.
      </p>

      <H>11. Indemnity</H>
      <p>
        If you use SignSaleTrack for a company, that company agrees to defend and indemnify {LEGAL_NAME} against claims arising from its workers, its use of
        the records SignSaleTrack produces, or its breach of these Terms or the law.
      </p>

      <H>12. Changes to these Terms</H>
      <p>
        We may update these Terms. We will post the new version on this page with a new effective date. Continuing to use SignSaleTrack after a change means
        you accept the updated Terms.
      </p>

      <H>13. Contact us</H>
      <p>{LEGAL_NAME} · <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
      <SiteFooter className="border-t border-slate-200 pt-6" />
    </main>
  );
}
