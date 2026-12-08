"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const h = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(h);
  }, [router, seconds]);
  return null;
}

export function DayPicker({ value }: { value: string }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2">
      <input type="date" className="input w-auto" value={value} onChange={(e) => { const p = new URLSearchParams(window.location.search); if (e.target.value) p.set("date", e.target.value); else p.delete("date"); router.push(`?${p}`); }} />
      {value && <button className="btn-ghost" onClick={() => { const p = new URLSearchParams(window.location.search); p.delete("date"); router.push(`?${p}`); }}>Today</button>}
    </div>
  );
}

export function RepSelect({ reps, value }: { reps: { id: string; name: string }[]; value: string }) {
  const router = useRouter();
  return (
    <select
      className="input w-auto py-1"
      value={value}
      onChange={(e) => { const p = new URLSearchParams(window.location.search); if (e.target.value) p.set("rep", e.target.value); else p.delete("rep"); router.push(`?${p}`); }}
    >
      <option value="">All managers</option>
      {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
}
