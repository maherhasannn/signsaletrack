"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { createOrg, setOrgStatus, updateOrg, inviteToOrg } from "./actions";
import { enterOrgAsAdmin } from "../dashboard/org-actions";
import { CopyBox } from "../dashboard/team/client";

export function CreateOrgForm() {
  const [state, action, pending] = useActionState(createOrg, null);
  return (
    <form action={action} className="space-y-3" key={state?.id ?? "new"}>
      <div><label className="label">Company name</label><input name="name" required className="input" placeholder="Acme Staffing" /></div>
      <div><label className="label">Link name (optional)</label><input name="slug" className="input" placeholder="acme-staffing" /></div>
      <div className="border-t pt-3 text-xs font-medium uppercase text-slate-500">Owner</div>
      <div><label className="label">Owner name</label><input name="ownerName" className="input" /></div>
      <div><label className="label">Owner email</label><input name="ownerEmail" type="email" className="input" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="send" defaultChecked /> Email the invite now</label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && (
        <div className="space-y-2">
          <p className="text-sm text-emerald-700">Organization created. <Link href={`/admin/orgs/${state.id}`} className="underline">Open it →</Link></p>
          {state.link && <CopyBox text={state.link} label="Owner invite link:" />}
        </div>
      )}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Creating…" : "Create organization"}</button>
    </form>
  );
}

export function EnterOrgButton({ orgId, label = "Open as owner" }: { orgId: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn-secondary whitespace-nowrap px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { await enterOrgAsAdmin(orgId); })}>
      {pending ? "Opening…" : label}
    </button>
  );
}

export function OrgControls({ orgId, name, slug, status }: { orgId: string; name: string; slug: string; status: "active" | "suspended" }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="space-y-3">
      <form className="space-y-2" action={(f) => start(async () => { const r = await updateOrg(orgId, f); setMsg(r.ok ? "Saved" : r.error ?? "Failed"); })}>
        <div><label className="label">Name</label><input name="name" defaultValue={name} className="input" /></div>
        <div><label className="label">Link name (signsaletrack.com/join/…)</label><input name="slug" defaultValue={slug} className="input" /></div>
        <button className="btn-secondary w-full" disabled={pending}>Save</button>
      </form>
      {msg && <p className="text-xs text-emerald-700">{msg}</p>}
      <div className="border-t pt-3">
        {status === "active" ? (
          confirming ? (
            <div className="space-y-2 rounded-md bg-red-50 p-3 text-xs text-red-900">
              <p>Suspending blocks every manager and liquidator login, stops worker links and alerts for this company. Data is kept and you can reactivate anytime.</p>
              <div className="flex gap-2">
                <button className="btn-danger px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { await setOrgStatus(orgId, "suspended"); setConfirming(false); })}>Suspend organization</button>
                <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setConfirming(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button className="btn-ghost w-full text-red-700" onClick={() => setConfirming(true)}>Suspend organization…</button>
          )
        ) : (
          <button className="btn-success w-full" disabled={pending} onClick={() => start(async () => { await setOrgStatus(orgId, "active"); })}>Reactivate organization</button>
        )}
      </div>
    </div>
  );
}

export function OrgInviteForm({ orgId, groups }: { orgId: string; groups: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(inviteToOrg.bind(null, orgId), null);
  const [role, setRole] = useState("regional");
  return (
    <form action={action} className="space-y-2">
      <input name="name" required placeholder="Name" className="input" />
      <input name="email" type="email" required placeholder="Email" className="input" />
      <select name="role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="regional">Regional manager (new group)</option>
        <option value="assistant">Assistant manager</option>
        <option value="liquidator">Liquidator contact</option>
        <option value="owner">Owner</option>
      </select>
      {role === "assistant" && (
        <select name="parentMemberId" required className="input">
          <option value="">Group…</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="send" defaultChecked /> Email the invite now</label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && state.link && <CopyBox text={state.link} label="Invite created:" />}
      <button className="btn-primary w-full" disabled={pending}>Invite</button>
    </form>
  );
}
