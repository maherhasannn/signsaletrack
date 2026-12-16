"use client";
import { useState, useTransition } from "react";
import { review, adjustTimes, managerClockOut, sendShiftToFinance } from "../actions";

export const REJECT_REASONS = [
  "Sign-in sheet photo is unclear — retake it",
  "Signs photo is unclear — retake it",
  "Not at the store location",
  "Wrong person / name doesn't match",
  "Not scheduled at this store",
];

export function ReviewButtons({ ids, approveOnly, onDone }: { ids: string[]; approveOnly?: boolean; onDone?: () => void }) {
  const [pending, start] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  if (rejecting) {
    return (
      <div className="space-y-2">
        <select className="input" value={REJECT_REASONS.includes(reason) ? reason : ""} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason…</option>
          {REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        <input className="input" placeholder="…or type a reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="flex gap-2">
          <button className="btn-danger" disabled={pending || !reason.trim()} onClick={() => start(async () => { const r = await review(ids, false, reason); if (!r.ok) setErr(r.error ?? ""); else { setRejecting(false); onDone?.(); } })}>Reject</button>
          <button className="btn-ghost" onClick={() => setRejecting(false)}>Cancel</button>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <button className="btn-success" disabled={pending} onClick={() => start(async () => { const r = await review(ids, true); if (!r.ok) setErr(r.error ?? ""); else onDone?.(); })}>
        {pending ? "…" : ids.length > 1 ? `Approve ${ids.length}` : "Approve"}
      </button>
      {!approveOnly && <button className="btn-secondary text-red-700" disabled={pending} onClick={() => setRejecting(true)}>Reject…</button>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  );
}

export function AdjustForm({ id, defaultIn, defaultOut }: { id: string; defaultIn: string; defaultOut: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <form className="space-y-2" action={(f) => start(async () => { const r = await adjustTimes(id, f); setMsg(r.ok ? "Saved" : r.error ?? "Failed"); })}>
      <div className="flex gap-2">
        <div className="flex-1"><label className="label">Clock-in (store time)</label><input name="in" type="time" defaultValue={defaultIn} className="input" /></div>
        <div className="flex-1"><label className="label">Clock-out (store time)</label><input name="out" type="time" defaultValue={defaultOut} className="input" /></div>
      </div>
      <input name="reason" required placeholder="Reason (required)" className="input" />
      <button className="btn-secondary w-full" disabled={pending}>Save correction</button>
      {msg && <p className={`text-xs ${msg === "Saved" ? "text-emerald-700" : "text-red-600"}`}>{msg}</p>}
    </form>
  );
}

export function ManagerClockOut({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  if (!open) return <button className="btn-ghost w-full text-xs" onClick={() => setOpen(true)}>Clock out on worker&apos;s behalf…</button>;
  return (
    <form className="space-y-2 border-t pt-3" action={(f) => start(async () => { const r = await managerClockOut(id, f); setMsg(r.ok ? "Clocked out" : r.error ?? "Failed"); })}>
      <label className="label">Clock-out time (store time)</label>
      <input name="out" type="time" required className="input" />
      <input name="reason" required placeholder="Reason, e.g. phone died" className="input" />
      <button className="btn-secondary w-full" disabled={pending}>Clock out</button>
      {msg && <p className="text-xs">{msg}</p>}
    </form>
  );
}


/** Email the full shift record (PDF) to an outside address, e.g. Finance. */
export function SendToFinance({ id, recent }: { id: string; recent: string[] }) {
  const [pending, start] = useTransition();
  const [to, setTo] = useState(recent[0] ?? "");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const r = await sendShiftToFinance(id, to, note);
          setMsg(r.ok ? { ok: true, text: `Sent to ${to.trim()}` } : { ok: false, text: r.error ?? "Failed" });
          if (r.ok) setNote("");
        });
      }}
    >
      <p className="text-xs text-slate-500">Emails a PDF with times, hours, approval, all photos and every GPS ping (with map). The recipient doesn&apos;t need an account.</p>
      <input type="email" required list="finance-recent" className="input" placeholder="finance@company.com" value={to} onChange={(e) => setTo(e.target.value)} />
      <datalist id="finance-recent">{recent.map((r) => <option key={r} value={r} />)}</datalist>
      <textarea className="input text-sm" rows={2} placeholder="Optional note (e.g. dispute reference)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={pending || !to.trim()}>{pending ? "Sending…" : "Send to finance"}</button>
        <a href={`/api/shifts/${id}/report`} target="_blank" rel="noreferrer" className="btn-secondary">Preview PDF</a>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </form>
  );
}
