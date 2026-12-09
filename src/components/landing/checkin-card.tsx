"use client";
import { useEffect, useState } from "react";
import { loopTime } from "./clock";

/** Manager-side verification card, synced with the phone screen loop. */
const ROWS = [
  { label: "Sign-in sheet photo", at: 2.2 },
  { label: "Signs photo", at: 4.2 },
  { label: "GPS · 38 m from store", at: 5.4 },
];

function Tick({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden>
      <circle cx="12" cy="12" r="10" className={`transition-all duration-500 ${done ? "fill-emerald-500" : "fill-slate-100"}`} />
      {done ? (
        <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="sst-draw" />
      ) : (
        <circle cx="12" cy="12" r="6" fill="none" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="10 28" className="sst-spin origin-center" />
      )}
    </svg>
  );
}

export function CheckinCard() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => setT(reduced ? 8 : loopTime());
    const first = setTimeout(tick, 0);
    const h = reduced ? undefined : setInterval(tick, 200);
    return () => { clearTimeout(first); if (h) clearInterval(h); };
  }, []);
  const approved = t >= 6.6;

  return (
    <div className="w-64 rounded-2xl border border-white/70 bg-white/95 p-4 shadow-xl shadow-orange-900/10 backdrop-blur-md">
      <div className="mb-3 flex items-center gap-3">
        <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden>
          <defs>
            <linearGradient id="av" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fb923c" />
              <stop offset="1" stopColor="#ea580c" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="20" fill="url(#av)" />
          <text x="20" y="25" textAnchor="middle" fontSize="13" fontWeight="700" fill="white">WW</text>
        </svg>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">Walker Wally</div>
          <div className="truncate text-xs text-slate-500">Pool City #1290 · 11:02 AM</div>
        </div>
      </div>
      <ul className="space-y-2">
        {ROWS.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-sm">
            <Tick done={t >= r.at} />
            <span className={t >= r.at ? "text-slate-800" : "text-slate-400"}>{r.label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs font-medium text-slate-500">Manager review</span>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-500 ${approved ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
        >
          {approved ? "✓ Approved" : "Pending…"}
        </span>
      </div>
    </div>
  );
}
