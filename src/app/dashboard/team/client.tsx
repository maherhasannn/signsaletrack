"use client";
import { useActionState, useState, useTransition } from "react";
import { inviteMember, resendInvite, copyInviteLink, setMemberStatus, addAlias, removeAlias } from "./actions";

export function InviteForm({ isOwner, regionals, companies, defaultRole }: { isOwner: boolean; regionals: { id: string; name: string }[]; companies: { id: string; name: string }[]; defaultRole?: string }) {
  const [state, action, pending] = useActionState(inviteMember, null);
  const [role, setRole] = useState(defaultRole ?? (isOwner ? "regional" : "assistant"));
  return (
    <form action={action} className="space-y-3">
      <div><label className="label">Name</label><input name="name" required className="input" /></div>
      <div><label className="label">Email (they must sign up with this)</label><input name="email" type="email" required className="input" /></div>
      <div><label className="label">Mobile (optional)</label><input name="phone" className="input" /></div>
      {isOwner && (
        <div>
          <label className="label">Role</label>
          <select name="role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="regional">Regional manager</option>
            <option value="assistant">Assistant manager</option>
            <option value="liquidator">Liquidator contact (view-only)</option>
            <option value="owner">Owner (full access)</option>
          </select>
        </div>
      )}
      {isOwner && role === "assistant" && (
        <div>
          <label className="label">Reports to</label>
          <select name="parentMemberId" className="input" required>
            <option value="">Choose regional manager…</option>
            {regionals.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      )}
      {isOwner && role === "liquidator" && (
        <div>
          <label className="label">Company</label>
          <select name="liquidatorCompanyId" className="input">
            <option value="">—</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="send" defaultChecked /> Email the invite now</label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && state.link && <CopyBox text={state.link} label="Invite created. Share this link:" />}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Inviting…" : "Invite"}</button>
    </form>
  );
}

export function CopyBox({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-md bg-emerald-50 p-2 text-xs text-emerald-900">
      {label && <div className="mb-1">{label}</div>}
      <div className="flex gap-2">
        <input readOnly value={text} className="input py-1 text-xs" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn-secondary py-1 text-xs" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}

export function MemberActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        {status === "invited" && (
          <>
            <button className="btn-ghost px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { const r = await copyInviteLink(id); if (r.link) { await navigator.clipboard.writeText(r.link).catch(() => {}); setLink(r.link); setMsg("Link copied"); } })}>Copy invite link</button>
            <button className="btn-ghost px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { const r = await resendInvite(id); setMsg(r.ok ? "Invite emailed" : r.error ?? "Failed"); })}>Resend email</button>
          </>
        )}
        {status !== "disabled" ? (
          <button className="btn-ghost px-2 py-1 text-xs text-red-600" disabled={pending} onClick={() => start(async () => { const r = await setMemberStatus(id, "disabled"); if (!r.ok) setMsg(r.error!); })}>Disable</button>
        ) : (
          <button className="btn-ghost px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { await setMemberStatus(id, "active"); })}>Re-enable</button>
        )}
      </div>
      {msg && <span className="text-xs text-emerald-700">{msg}</span>}
      {link && <input readOnly value={link} className="input w-64 py-1 text-xs" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  );
}

export function AliasForm({ managers }: { managers: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      action={(f) => start(async () => { const r = await addAlias(f); setErr(r.ok ? "" : r.error ?? ""); })}
    >
      <div><label className="label">REP value</label><input name="alias" required className="input w-32 uppercase" placeholder="DP" /></div>
      <div className="min-w-56">
        <label className="label">Manager</label>
        <select name="memberId" required className="input">
          <option value="">Choose…</option>
          {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      <button className="btn-secondary" disabled={pending}>Add alias</button>
      {err && <span className="text-sm text-red-600">{err}</span>}
    </form>
  );
}

export function RemoveAlias({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="rounded-full px-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700" disabled={pending} onClick={() => start(async () => { await removeAlias(id); })} aria-label="Remove">×</button>;
}
