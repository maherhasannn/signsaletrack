"use client";
import { useState, useTransition } from "react";
import { decideApplicant } from "./actions";

export function Decide({ id, regionals, defaultManager }: { id: string; regionals: { id: string; name: string }[]; defaultManager: string | null }) {
  const [pending, start] = useTransition();
  const [mgr, setMgr] = useState(defaultManager ?? "");
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {regionals.length > 0 && (
        <select className="input w-40 py-1 text-xs" value={mgr} onChange={(e) => setMgr(e.target.value)}>
          <option value="">No manager yet</option>
          {regionals.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      )}
      <button className="btn-primary px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => { await decideApplicant(id, true, mgr || undefined); })}>Approve</button>
      <button className="btn-ghost px-2 py-1 text-xs text-red-600" disabled={pending} onClick={() => start(async () => { if (confirm("Decline and delete this application?")) await decideApplicant(id, false); })}>Decline</button>
    </div>
  );
}
