"use client";
import { useState, useTransition } from "react";
import type { NotifyPrefs, OrgSettings } from "@/db/schema";
import { authClient } from "@/lib/auth-client";
import { saveMyAlerts, saveOrgSettings } from "./actions";
import { CONTRACTOR_CLAUSE_EN, CONTRACTOR_CLAUSE_ES } from "@/lib/defaults";
import { formatPhone } from "@/lib/phone";

export function AlertsForm({ events, prefs, phone, sms }: { events: { key: string; label: string }[]; prefs: NotifyPrefs; phone: string; sms: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState(false);
  const channels = sms ? ["email", "sms", "none"] : ["email", "none"];
  const label: Record<string, string> = { email: "Email", sms: "Text", none: "None" };
  return (
    <form
      // onSubmit (not action=) so React doesn't reset the choices when the save returns an error.
      onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => { const r = await saveMyAlerts(f); setErr(!r.ok); setMsg(r.ok ? "Saved" : r.error ?? "Failed"); }); }}
      className="space-y-3"
    >
      {sms ? (
        <div className="max-w-xs"><label className="label">Mobile number (for text alerts)</label><input name="phone" type="tel" defaultValue={formatPhone(phone)} placeholder="(555) 123-4567" className="input" /></div>
      ) : (
        <input type="hidden" name="phone" defaultValue={phone} />
      )}
      <table className="table">
        <thead><tr><th>Event</th>{channels.map((c) => <th key={c}>{label[c]}</th>)}</tr></thead>
        <tbody>
          {events.map((e) => {
            const v = (prefs as Record<string, string>)[e.key] ?? "none";
            const cur = !sms && v === "sms" ? "email" : v;
            return (
              <tr key={e.key}>
                <td className="text-sm">{e.label}</td>
                {channels.map((c) => <td key={c}><input type="radio" name={e.key} value={c} defaultChecked={cur === c} /></td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
      {sms && <p className="text-xs text-slate-500">By choosing Text you agree to receive SignSaleTrack alert texts at this number. Message frequency varies; message &amp; data rates may apply. Reply STOP to opt out, HELP for help. If a text can&apos;t be sent, you&apos;ll get the alert by email instead.</p>}
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={pending}>Save alerts</button>{msg && <span className={`text-sm ${err ? "text-red-600" : "text-emerald-700"}`}>{msg}</span>}</div>
    </form>
  );
}

export function PasswordForm() {
  const [msg, setMsg] = useState("");
  return (
    <form
      className="flex max-w-xl flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const { error } = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword: String(f.get("next")), revokeOtherSessions: true });
        setMsg(error ? error.message ?? "Failed" : "Password changed");
      }}
    >
      <div><label className="label">Current</label><input name="current" type="password" required className="input" /></div>
      <div><label className="label">New (8+)</label><input name="next" type="password" minLength={8} required className="input" /></div>
      <button className="btn-secondary">Change</button>
      {msg && <span className="text-sm">{msg}</span>}
    </form>
  );
}

export function OrgForm({ name, s, smsReady }: { name: string; s: OrgSettings; smsReady: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <form action={(f) => start(async () => { const r = await saveOrgSettings(f); setMsg(r.ok ? "Saved" : "Failed"); })} className="space-y-4">
      <div><label className="label">Organization name</label><input name="orgName" defaultValue={name} className="input" /></div>
      <div className="grid gap-3 md:grid-cols-3">
        <div><label className="label">No-show after (min past start)</label><input name="noShowMinutes" type="number" defaultValue={s.noShowMinutes} className="input" /></div>
        <div><label className="label">Long-shift alert (hrs after start)</label><input name="longShiftHours" type="number" defaultValue={s.longShiftHours} className="input" /></div>
        <div><label className="label">Geofence (meters)</label><input name="geofenceMeters" type="number" defaultValue={s.geofenceMeters} className="input" /></div>
        <div><label className="label">&quot;I&apos;m on site&quot; interval (min)</label><input name="pingIntervalMinutes" type="number" defaultValue={s.pingIntervalMinutes} className="input" /></div>
        <div><label className="label">Consultant history (days)</label><input name="liquidatorHistoryDays" type="number" defaultValue={s.liquidatorHistoryDays} className="input" /></div>
      </div>
      {smsReady && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="smsEnabled" defaultChecked={s.smsEnabled} className="mt-1" />
          <span>Send text messages: walker check-in links, and alerts for managers who choose Text. <span className="text-slate-500">Each text costs about 1–2¢.</span></span>
        </label>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <div><label className="label">Walker rules: English</label><textarea name="shiftRulesEn" defaultValue={s.shiftRulesEn} rows={12} className="input font-mono text-xs" /></div>
        <div><label className="label">Walker rules: Español</label><textarea name="shiftRulesEs" defaultValue={s.shiftRulesEs} rows={12} className="input font-mono text-xs" /></div>
        <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <div className="mb-1 font-semibold">Always shown at the bottom of the rules (locked). Walkers must tick it before they can check in:</div>
          <div>EN: {CONTRACTOR_CLAUSE_EN}</div>
          <div>ES: {CONTRACTOR_CLAUSE_ES}</div>
        </div>
        <div><label className="label">Canada privacy notice: English</label><textarea name="canadaConsentEn" defaultValue={s.canadaConsentEn} rows={5} className="input text-xs" /></div>
        <div><label className="label">Canada privacy notice: Español</label><textarea name="canadaConsentEs" defaultValue={s.canadaConsentEs} rows={5} className="input text-xs" /></div>
      </div>
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={pending}>Save organization settings</button>{msg && <span className="text-sm text-emerald-700">{msg}</span>}</div>
    </form>
  );
}
