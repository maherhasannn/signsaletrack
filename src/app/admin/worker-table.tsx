"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AdminWorkerRow } from "@/lib/admin";
import { emailWorkerLinks, moveWorkers, revokeWorkerLinks, setWorkersStatus } from "./actions";

type Group = { id: string; name: string };

export function WorkerTable({ orgId, rows, total, group, groups, page, perPage, q, today, monthAgo }: {
  orgId: string; rows: AdminWorkerRow[]; total: number; group: string; groups: Group[]; page: number; perPage: number; q: string; today: string; monthAgo: string;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [target, setTarget] = useState("");
  const [mode, setMode] = useState<"move" | "add">("move");

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: r.ok ? r.message ?? "Done" : r.error ?? "Failed" });
      if (r.ok) { setSel([]); router.refresh(); }
    });

  const all = rows.length > 0 && rows.every((r) => sel.includes(r.id));
  const qs = (p: number) => `?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <div className="space-y-3">
      <form className="flex gap-2" action={(f) => router.push(`?${new URLSearchParams({ q: String(f.get("q") || "") })}`)}>
        <input name="q" defaultValue={q} placeholder="Search name, phone, email, city, state…" className="input" />
        <button className="btn-secondary">Search</button>
      </form>

      <div className={`sticky top-[57px] z-10 rounded-lg border p-3 ${sel.length ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-white"}`}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{sel.length ? `${sel.length} selected` : "Select workers to act on them"}</span>
          {sel.length > 0 && (
            <>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <select className="input w-auto py-1" value={mode} onChange={(e) => setMode(e.target.value as "move" | "add")}>
                <option value="move">Move to</option>
                <option value="add">Also add to</option>
              </select>
              <select className="input w-auto py-1" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">group…</option>
                {groups.filter((g) => g.id !== group).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                {mode === "move" && group !== "unassigned" && <option value="unassigned">Unassigned (remove from group)</option>}
              </select>
              <button className="btn-primary py-1" disabled={pending || !target} onClick={() => run(() => moveWorkers(orgId, sel, target, mode, group))}>Apply</button>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <button className="btn-secondary py-1" disabled={pending} onClick={() => run(() => emailWorkerLinks(orgId, sel))} title="Emails a fresh link for each current/upcoming deal they're scheduled in">Email links</button>
              <button className="btn-secondary py-1" disabled={pending} onClick={() => run(() => setWorkersStatus(orgId, sel, "blocked"))}>Block</button>
              <button className="btn-secondary py-1" disabled={pending} onClick={() => run(() => setWorkersStatus(orgId, sel, "active"))}>Unblock</button>
              <button className="btn-ghost py-1 text-xs" disabled={pending} onClick={() => run(() => revokeWorkerLinks(orgId, sel))}>Revoke links</button>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <form action="/api/admin/export" method="post" className="flex items-center gap-1">
                <input type="hidden" name="orgId" value={orgId} />
                <input type="hidden" name="workerIds" value={sel.join(",")} />
                <input type="date" name="from" defaultValue={monthAgo} className="input w-auto py-1 text-xs" />
                <span className="text-xs">→</span>
                <input type="date" name="to" defaultValue={today} className="input w-auto py-1 text-xs" />
                <button className="btn-secondary py-1">Export hours</button>
              </form>
            </>
          )}
        </div>
        {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
      </div>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th className="w-8"><input type="checkbox" checked={all} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} aria-label="Select all on page" /></th>
              <th>Worker</th><th>Contact</th><th>Location</th><th>Groups</th><th>Shifts</th><th>Hrs 30d</th><th>Last shift</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.id} className={`${sel.includes(w.id) ? "bg-brand-50/60" : "hover:bg-slate-50"} ${w.status === "blocked" ? "opacity-60" : ""}`}>
                <td><input type="checkbox" checked={sel.includes(w.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, w.id] : s.filter((x) => x !== w.id)))} aria-label={`Select ${w.name}`} /></td>
                <td>
                  <div className="font-medium">{w.name}</div>
                  <div className="text-[11px] text-slate-500">{w.status === "blocked" ? <span className="font-semibold text-red-600">BLOCKED</span> : "active"}{w.language === "es" ? " · ES" : ""}</div>
                </td>
                <td className="text-xs">{w.phone}<div className="text-slate-500">{w.email}</div></td>
                <td className="text-sm">{[w.city, w.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="text-xs">{w.groups ?? <span className="text-amber-700">Unassigned</span>}</td>
                <td>{w.shifts}</td>
                <td>{w.hours30.toFixed(2)}</td>
                <td className="text-xs">{w.last_shift ?? "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="py-8 text-center text-slate-500">No workers.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > perPage && (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link className="btn-secondary" href={qs(page - 1)}>← Prev</Link> : <span />}
          <span className="text-slate-500">Page {page} of {Math.ceil(total / perPage)} · {total} workers</span>
          {page * perPage < total ? <Link className="btn-secondary" href={qs(page + 1)}>Next →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
