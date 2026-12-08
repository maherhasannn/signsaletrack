"use client";
import Link from "next/link";
import { useState } from "react";
import { ReviewButtons } from "../shifts/[id]/client";

export type Item = {
  id: string; worker: string; nameEntered: string; store: string; deal: string; shift: string; checkedIn: string;
  distance: number | null; flags: string[]; photos: string[]; delegated: string | null; attempt: number;
};

const FLAG: Record<string, string> = { no_gps: "No GPS", far: "Outside geofence", late: "Late" };

export function ApprovalList({ items, geofence }: { items: Item[]; geofence: number }) {
  const [sel, setSel] = useState<string[]>([]);
  const clean = items.filter((i) => i.flags.length === 0).map((i) => i.id);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sel.length === items.length} onChange={(e) => setSel(e.target.checked ? items.map((i) => i.id) : [])} /> Select all
        </label>
        <button className="btn-ghost text-xs" onClick={() => setSel(clean)}>Select all without flags ({clean.length})</button>
        {sel.length > 0 && <ReviewButtons ids={sel} approveOnly onDone={() => setSel([])} />}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((i) => (
          <div key={i.id} className={`card flex gap-3 p-3 ${i.flags.length ? "border-red-200" : ""}`}>
            <input type="checkbox" className="mt-1" checked={sel.includes(i.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, i.id] : s.filter((x) => x !== i.id)))} />
            <div className="flex gap-1">
              {i.photos.map((p) => (
                <a key={p} href={`/api/photos/${p}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/photos/${p}`} alt="" className="h-24 w-18 rounded object-cover" loading="lazy" />
                </a>
              ))}
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <Link href={`/dashboard/shifts/${i.id}`} className="font-semibold text-brand-700 hover:underline">{i.worker}</Link>
              {i.nameEntered.trim().toLowerCase() !== i.worker.trim().toLowerCase() && <span className="ml-1 text-xs text-amber-700">(typed: {i.nameEntered})</span>}
              {i.attempt > 1 && <span className="ml-1 text-xs text-slate-500">retry #{i.attempt}</span>}
              <div className="text-xs text-slate-600">{i.store}</div>
              <div className="text-xs text-slate-500">{i.deal} · {i.shift}</div>
              <div className="text-xs">Checked in {i.checkedIn} · {i.distance == null ? <span className="text-red-600">no GPS</span> : <span className={i.distance > geofence ? "text-red-600" : ""}>{i.distance} m from store</span>}</div>
              {i.flags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{i.flags.map((f) => <span key={f} className="rounded bg-red-100 px-1.5 text-[11px] text-red-800">⚑ {FLAG[f] ?? f}</span>)}</div>}
              {i.delegated && <div className="text-[11px] text-slate-400">Delegated to {i.delegated}</div>}
              <div className="mt-2"><ReviewButtons ids={[i.id]} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
