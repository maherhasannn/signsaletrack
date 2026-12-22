import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/company";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Text messaging terms" };

/** Public page describing the SMS program: carriers check this during toll-free verification. */
export default function SmsTermsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-12 text-sm leading-relaxed text-slate-700">
      <Link href="/" className="text-sm font-medium text-slate-500 hover:text-slate-800">← SignSaleTrack</Link>
      <h1 className="text-2xl font-semibold text-slate-900">SignSaleTrack text messaging</h1>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-900">What we send</h2>
        <p>
          SignSaleTrack sends operational text messages only. Sign walkers receive their personal check-in link for each sale they are scheduled
          to work. Managers and store consultants who choose text alerts in their settings receive shift alerts: check-ins awaiting approval,
          approvals, clock-outs, no-shows and flagged check-ins. We never send marketing messages.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-900">How you opt in</h2>
        <p>
          Sign walkers opt in by ticking the text-message consent box when they apply at signsaletrack.com/join, or by giving their mobile number
          to their manager to receive their check-in link when they are scheduled. Managers and consultants opt in by entering a mobile number
          and choosing &quot;Text&quot; for an alert in their account settings.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-900">Frequency, cost and help</h2>
        <p>Message frequency varies. Sign walkers typically receive one text per sale they are scheduled for (plus any resent link). Managers and consultants receive one text per alert they turn on, which can be several a day during a sale. Message and data rates may apply.</p>
        <p>Reply <strong>STOP</strong> at any time to stop receiving texts, and <strong>START</strong> to resume. Reply <strong>HELP</strong> for help, or email <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.</p>
        <p>Carriers are not liable for delayed or undelivered messages. Full terms: <Link href="/terms" className="underline">Terms &amp; Conditions</Link>.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-slate-900">Privacy</h2>
        <p>
          Your mobile number is used only to send the messages described above. We do not sell, rent or share mobile numbers or text-messaging
          opt-in data with third parties or affiliates for marketing purposes. See our full{" "}
          <Link href="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      </section>
      <section lang="es" className="space-y-2 border-t border-slate-200 pt-5">
        <h2 className="font-semibold text-slate-900">En español</h2>
        <p>
          SignSaleTrack envía solo mensajes operativos: enlaces de registro para portadores de letreros y alertas de turnos para gerentes.
          La frecuencia varía. Pueden aplicar tarifas de mensajes y datos. Responda STOP para cancelar, START para reanudar y HELP para ayuda.
          No vendemos ni compartimos su número de celular con terceros para fines de mercadeo.
        </p>
      </section>
      <SiteFooter className="border-t border-slate-200 pt-6" />
    </main>
  );
}
