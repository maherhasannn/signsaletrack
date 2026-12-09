"use client";
import { useTransition } from "react";
import { switchOrg } from "./org-actions";

export function OrgSwitcher({ current, orgs }: { current: string; orgs: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <select
      className="input w-auto max-w-48 py-1 text-xs"
      value={current}
      disabled={pending}
      onChange={(e) => start(async () => { await switchOrg(e.target.value); })}
      aria-label="Organization"
    >
      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
}
