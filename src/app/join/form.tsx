"use client";
import { useActionState, useState } from "react";
import { applyToWork } from "./actions";

const T = {
  en: { title: "Apply to work as a sign walker", sub: "Hold signs at store sales near you. Paid by the hour.", name: "Full name", phone: "Mobile number", email: "Email (optional)", city: "City", state: "State / Province", country: "Country", lang: "Preferred language", mgr: "Manager who referred you (optional)", none: "None / not sure", consent: "I agree to receive automated texts from SignSaleTrack about my shifts, check-in links and schedules.", disclosure: "Optional. Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to opt out. Consent is not required to apply or for any purchase.", terms: "Terms of service", privacy: "Privacy policy", submit: "Submit application", done: "Thanks! A manager will contact you when there's work near you.", toggle: "Español" },
  es: { title: "Solicite trabajo como portador de letreros", sub: "Sostenga letreros en ventas de tiendas cerca de usted. Pago por hora.", name: "Nombre completo", phone: "Número de celular", email: "Correo (opcional)", city: "Ciudad", state: "Estado / Provincia", country: "País", lang: "Idioma preferido", mgr: "Gerente que le recomendó (opcional)", none: "Ninguno / no estoy seguro", consent: "Acepto recibir mensajes de texto automáticos de SignSaleTrack sobre mis turnos, enlaces de registro y horarios.", disclosure: "Opcional. La frecuencia de los mensajes varía. Pueden aplicar tarifas de mensajes y datos. Responda HELP para ayuda o STOP para cancelar. El consentimiento no es necesario para presentar su solicitud ni para ninguna compra.", terms: "Términos del servicio", privacy: "Política de privacidad", submit: "Enviar solicitud", done: "¡Gracias! Un gerente le contactará cuando haya trabajo cerca de usted.", toggle: "English" },
};

export function JoinForm({ managers, orgSlug }: { managers: { id: string; name: string }[]; orgSlug: string }) {
  const [lang, setLang] = useState<"en" | "es">("en");
  const [state, action, pending] = useActionState(applyToWork, null);
  const s = T[lang];
  if (state?.ok) return <div className="card p-6 text-center text-lg">{s.done}</div>;
  return (
    <form action={action} className="card space-y-4 p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{s.title}</h1>
          <p className="text-sm text-slate-500">{s.sub}</p>
        </div>
        <button type="button" className="rounded-full border px-3 py-1 text-sm" onClick={() => setLang(lang === "en" ? "es" : "en")}>{s.toggle}</button>
      </div>
      <input type="hidden" name="language" value={lang} />
      <input type="hidden" name="org" value={orgSlug} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div><label className="label">{s.name}</label><input name="name" required className="input py-3" autoComplete="name" /></div>
      <div className="space-y-2">
        <div><label className="label" htmlFor="phone">{s.phone}</label><input id="phone" name="phone" type="tel" required className="input py-3" autoComplete="tel" placeholder="(202) 555-0142" /></div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="flex items-start gap-2 text-sm text-slate-800">
            <input type="checkbox" name="smsConsent" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{s.consent}</span>
          </label>
          <p className="mt-1.5 pl-6 text-xs text-slate-500">{s.disclosure}</p>
          <p className="mt-1 pl-6 text-xs">
            <a href="/terms" target="_blank" rel="noopener" className="text-slate-600 underline">{s.terms}</a>
            <span className="text-slate-400"> · </span>
            <a href="/privacy" target="_blank" rel="noopener" className="text-slate-600 underline">{s.privacy}</a>
          </p>
        </div>
      </div>
      <div><label className="label">{s.email}</label><input name="email" type="email" className="input py-3" autoComplete="email" /></div>
      <div className="flex gap-2">
        <div className="flex-1"><label className="label">{s.city}</label><input name="city" required className="input py-3" /></div>
        <div className="w-28"><label className="label">{s.state}</label><input name="state" required className="input py-3 uppercase" maxLength={3} /></div>
      </div>
      <div><label className="label">{s.country}</label><select name="country" className="input py-3"><option value="US">United States</option><option value="CA">Canada</option><option value="MX">México</option></select></div>
      {managers.length > 0 && (
        <div><label className="label">{s.mgr}</label><select name="managerId" className="input py-3"><option value="">{s.none}</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn-primary w-full py-3 text-base" disabled={pending}>{s.submit}</button>
    </form>
  );
}
