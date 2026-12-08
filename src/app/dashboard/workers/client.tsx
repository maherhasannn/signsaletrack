"use client";
import { useActionState, useState, useTransition } from "react";
import { addWorker, updateWorker, setWorkerDelegate } from "./actions";

export function AddWorkerForm({ regionals }: { regionals: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addWorker, null);
  return (
    <form action={action} className="space-y-2" key={state?.id ?? "new"}>
      <input name="name" required placeholder="Full name" className="input" />
      <input name="phone" placeholder="Mobile" className="input" />
      <input name="email" type="email" placeholder="Email" className="input" />
      <div className="flex gap-2">
        <input name="city" placeholder="City" className="input" />
        <input name="state" placeholder="ST" className="input w-20 uppercase" />
      </div>
      <div className="flex gap-2">
        <select name="country" className="input"><option value="US">US</option><option value="CA">Canada</option><option value="MX">Mexico</option></select>
        <select name="language" className="input"><option value="en">English</option><option value="es">Español</option></select>
      </div>
      {regionals.length > 0 && (
        <select name="managerId" className="input">
          <option value="">Add to manager&apos;s database…</option>
          {regionals.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">Added.</p>}
      <button className="btn-primary w-full" disabled={pending}>Add worker</button>
    </form>
  );
}

type Worker = { id: string; name: string; phone: string | null; email: string | null; city: string | null; state: string | null; country: string | null; language: string; status: string; notes: string | null };

export function EditWorkerForm({ w }: { w: Worker }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <form className="grid gap-3 md:grid-cols-2" action={(f) => start(async () => { const r = await updateWorker(w.id, f); setMsg(r.ok ? "Saved" : r.error ?? "Failed"); })}>
      <div><label className="label">Name</label><input name="name" defaultValue={w.name} className="input" /></div>
      <div><label className="label">Mobile</label><input name="phone" defaultValue={w.phone ?? ""} className="input" /></div>
      <div><label className="label">Email</label><input name="email" defaultValue={w.email ?? ""} className="input" /></div>
      <div className="flex gap-2">
        <div className="flex-1"><label className="label">City</label><input name="city" defaultValue={w.city ?? ""} className="input" /></div>
        <div className="w-20"><label className="label">ST</label><input name="state" defaultValue={w.state ?? ""} className="input uppercase" /></div>
      </div>
      <div><label className="label">Country</label><select name="country" defaultValue={w.country ?? "US"} className="input"><option value="US">US</option><option value="CA">Canada</option><option value="MX">Mexico</option></select></div>
      <div><label className="label">Language</label><select name="language" defaultValue={w.language} className="input"><option value="en">English</option><option value="es">Español</option></select></div>
      <div><label className="label">Status</label><select name="status" defaultValue={w.status} className="input"><option value="active">Active</option><option value="blocked">Blocked (links stop working)</option></select></div>
      <div className="md:col-span-2"><label className="label">Notes</label><textarea name="notes" defaultValue={w.notes ?? ""} className="input" rows={2} /></div>
      <div className="flex items-center gap-3 md:col-span-2">
        <button className="btn-primary" disabled={pending}>Save</button>
        {msg && <span className={`text-sm ${msg === "Saved" ? "text-emerald-700" : "text-red-600"}`}>{msg}</span>}
      </div>
    </form>
  );
}

export function DelegateSelect({ workerId, managerId, value, assistants }: { workerId: string; managerId: string; value: string | null; assistants: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <select className="input py-1 text-sm" value={value ?? ""} disabled={pending} onChange={(e) => start(async () => { await setWorkerDelegate(workerId, managerId, e.target.value || null); })}>
      <option value="">Approved by regional manager</option>
      {assistants.map((a) => <option key={a.id} value={a.id}>Approved by {a.name}</option>)}
    </select>
  );
}
