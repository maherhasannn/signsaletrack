"use client";
import { useState, useTransition } from "react";
import { setGroupApprover, setGroupEnabled, updateGroup } from "../../../../actions";

export function GroupSettings({ orgId, groupId, name, phone, status, prefs, events, assistants, approver }: {
  orgId: string; groupId: string; name: string; phone: string; status: string; prefs: Record<string, string>;
  events: { key: string; label: string }[]; assistants: { id: string; name: string }[]; approver: string;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="space-y-5 text-sm">
      <form className="space-y-2" action={(f) => start(async () => { const r = await updateGroup(orgId, groupId, f); setMsg(r.ok ? "Saved" : r.error ?? "Failed"); })}>
        <div><label className="label">Manager name</label><input name="name" defaultValue={name} className="input" /></div>
        <div><label className="label">Phone</label><input name="phone" defaultValue={phone} className="input" /></div>
        <div className="label pt-2">Email alerts to this manager</div>
        {events.map((e) => (
          <label key={e.key} className="flex items-center gap-2 text-xs">
            <input type="checkbox" name={`alert_${e.key}`} defaultChecked={(prefs[e.key] ?? "email") === "email"} /> {e.label}
          </label>
        ))}
        <button className="btn-secondary mt-2 w-full" disabled={pending}>Save</button>
        {msg && <p className="text-xs text-emerald-700">{msg}</p>}
      </form>

      <div className="space-y-1 border-t pt-4">
        <label className="label">Who approves this group&apos;s check-ins</label>
        <select
          className="input"
          defaultValue={approver}
          disabled={pending}
          onChange={(e) => e.target.value !== "__mixed" && start(async () => { const r = await setGroupApprover(orgId, groupId, e.target.value || null); setMsg(r.ok ? "Approver updated for all workers in the group" : r.error ?? ""); })}
        >
          {approver === "__mixed" && <option value="__mixed">Mixed (set per worker)</option>}
          <option value="">The regional manager</option>
          {assistants.map((a) => <option key={a.id} value={a.id}>{a.name} (team manager)</option>)}
        </select>
        <p className="text-[11px] text-slate-500">Store-level delegations set on a deal still take priority.</p>
      </div>

      <div className="border-t pt-4">
        {status === "disabled" ? (
          <button className="btn-success w-full" disabled={pending} onClick={() => start(async () => { await setGroupEnabled(orgId, groupId, true); })}>Enable group</button>
        ) : (
          <button className="btn-ghost w-full text-red-700" disabled={pending} onClick={() => start(async () => { if (window.confirm("Disable this group? The regional manager and team managers lose access. Workers stay in the group.")) await setGroupEnabled(orgId, groupId, false); })}>Disable group…</button>
        )}
      </div>
    </div>
  );
}
