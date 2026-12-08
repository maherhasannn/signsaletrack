"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { DayCell, Draft, DraftRow } from "@/lib/import/types";
import { draftIssues } from "@/lib/import/validate";
import { parseDayCell, formatDayCell } from "@/lib/import/timeparse";
import { dateRange, weekdayShort } from "@/lib/time";
import { saveDraft, publishDeal, deleteDraft, mapAlias } from "../../actions";

type Opt = { id: string; name: string };
type Contact = { id: string; name: string; email: string; companyCode: string | null };

const isEmpty = (c?: DayCell) => !c || c.kind === "missing" || c.kind === "marked";

export function DraftEditor({
  dealId,
  initial,
  managers,
  initialAliases,
  companyCodes,
  contacts,
}: {
  dealId: string;
  initial: Draft;
  managers: Opt[];
  initialAliases: Record<string, string>;
  companyCodes: string[];
  contacts: Contact[];
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [aliases, setAliases] = useState(initialAliases);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
  const [err, setErr] = useState("");
  const [publishing, startPublish] = useTransition();
  const first = useRef(true);

  const companies = useMemo(() => {
    const m: Record<string, string> = {};
    companyCodes.forEach((c) => (m[c] = c));
    // codes typed in the draft will be created on publish — treat as valid
    draft.rows.forEach((r) => r.liquidatorCode && (m[r.liquidatorCode.toUpperCase()] = r.liquidatorCode));
    return m;
  }, [companyCodes, draft.rows]);
  const issues = useMemo(() => draftIssues(draft, { aliases, companies }), [draft, aliases, companies]);

  // Autosave
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaveState("dirty");
    const h = setTimeout(async () => {
      setSaveState("saving");
      try { await saveDraft(dealId, draft); setSaveState("saved"); } catch (e) { setErr((e as Error).message); }
    }, 1200);
    return () => clearTimeout(h);
  }, [draft, dealId]);

  const update = (fn: (d: Draft) => Draft) => setDraft((d) => fn(structuredClone(d)));
  const updateRow = (key: string, patch: Partial<DraftRow>) =>
    update((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const setDay = (key: string, date: string, cell: DayCell) =>
    update((d) => ({ ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, days: { ...r.days, [date]: cell } } : r)) }));

  const setDates = (startDate: string | null, endDate: string | null) =>
    update((d) => {
      const dates = startDate && endDate && startDate <= endDate ? dateRange(startDate, endDate) : [];
      if (dates.length > 31) return { ...d, startDate, endDate };
      return {
        ...d,
        startDate,
        endDate,
        dates,
        rows: d.rows.map((r) => ({ ...r, days: Object.fromEntries(dates.map((dt) => [dt, r.days[dt] ?? { kind: "missing" }])) })),
      };
    });

  const unmappedReps = [...new Set(draft.rows.filter((r) => r.include && r.rep && !aliases[r.rep.toUpperCase()]).map((r) => r.rep.toUpperCase()))];
  const included = draft.rows.filter((r) => r.include);
  const slotCount = included.reduce((n, r) => n + draft.dates.filter((d) => r.days[d]?.kind === "shift").length * (r.walkers ?? 0), 0);

  return (
    <div className="space-y-5">
      {/* Deal header */}
      <div className="card grid gap-4 p-4 md:grid-cols-5">
        <div className="md:col-span-2">
          <label className="label">Deal name</label>
          <input className="input" value={draft.name} onChange={(e) => update((d) => ({ ...d, name: e.target.value }))} />
        </div>
        <div>
          <label className="label">Brand</label>
          <input className="input" value={draft.brand} onChange={(e) => update((d) => ({ ...d, brand: e.target.value }))} />
        </div>
        <div>
          <label className="label">Start date</label>
          <input type="date" className={`input ${!draft.startDate ? "ring-2 ring-red-300" : ""}`} value={draft.startDate ?? ""} onChange={(e) => setDates(e.target.value || null, draft.endDate)} />
        </div>
        <div>
          <label className="label">End date</label>
          <input type="date" className={`input ${!draft.endDate ? "ring-2 ring-red-300" : ""}`} value={draft.endDate ?? ""} onChange={(e) => setDates(draft.startDate, e.target.value || null)} />
        </div>
        <div className="text-xs text-slate-500 md:col-span-5">
          {draft.notes.map((n, i) => <div key={i}>• {n}</div>)}
        </div>
      </div>

      {/* REP mapping */}
      {unmappedReps.length > 0 && (
        <div className="card border-amber-300 bg-amber-50 p-4">
          <h3 className="mb-2 text-sm font-semibold text-amber-900">Map REP values to managers</h3>
          <div className="flex flex-wrap gap-3">
            {unmappedReps.map((rep) => (
              <RepMapper key={rep} rep={rep} managers={managers} onMapped={(id) => setAliases((a) => ({ ...a, [rep]: id }))} />
            ))}
          </div>
          <p className="mt-2 text-xs text-amber-800">Saved as REP aliases — future imports map automatically. Edit them anytime under Team.</p>
        </div>
      )}

      {/* Bulk tools */}
      <BulkTools draft={draft} update={update} />

      {/* Grid */}
      <div className="card overflow-x-auto">
        <table className="table min-w-max">
          <thead>
            <tr>
              <th></th>
              <th>Store #</th>
              <th>Brand</th>
              <th>Address</th>
              <th>City</th>
              <th>ST</th>
              <th>Co</th>
              <th>Liquidator contact</th>
              <th>REP</th>
              <th>Walkers</th>
              {draft.dates.map((d) => (
                <th key={d} className="text-center">{weekdayShort(d)}<br /><span className="font-normal normal-case">{d.slice(5)}</span></th>
              ))}
              <th>Discount msg</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((r) => {
              const iss = issues.byRow[r.key] ?? [];
              const bad = (f: string) => (iss.some((i) => i.field === f) ? "ring-2 ring-red-300" : "");
              return (
                <tr key={r.key} className={r.include ? "" : "opacity-40"}>
                  <td><input type="checkbox" checked={r.include} onChange={(e) => updateRow(r.key, { include: e.target.checked })} title="Include this store" /></td>
                  <td><input className={`input w-20 py-1 ${bad("storeNumber")}`} value={r.storeNumber} onChange={(e) => updateRow(r.key, { storeNumber: e.target.value })} /></td>
                  <td><input className={`input w-36 py-1 ${bad("brand")}`} value={r.brand} onChange={(e) => updateRow(r.key, { brand: e.target.value })} /></td>
                  <td><input className={`input w-56 py-1 ${bad("address")}`} value={r.address} onChange={(e) => updateRow(r.key, { address: e.target.value })} /></td>
                  <td><input className={`input w-32 py-1 ${bad("city")}`} value={r.city} onChange={(e) => updateRow(r.key, { city: e.target.value })} /></td>
                  <td><input className={`input w-14 py-1 uppercase ${bad("state")}`} value={r.state} onChange={(e) => updateRow(r.key, { state: e.target.value.toUpperCase() })} /></td>
                  <td>
                    <input list="company-codes" className={`input w-20 py-1 uppercase ${bad("liquidatorCode")}`} value={r.liquidatorCode} onChange={(e) => updateRow(r.key, { liquidatorCode: e.target.value.toUpperCase() })} />
                  </td>
                  <td>
                    <div className="w-52 space-y-1">
                      <select className="input py-1 text-xs" value={r.liquidatorMemberId ?? ""} onChange={(e) => updateRow(r.key, { liquidatorMemberId: e.target.value || null, createContact: false })}>
                        <option value="">— none —</option>
                        {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.companyCode ? ` (${c.companyCode})` : ""}</option>)}
                      </select>
                      {!r.liquidatorMemberId && r.consultantEmail && (
                        <label className="flex items-center gap-1 text-[11px] text-slate-500" title={r.consultantEmail}>
                          <input type="checkbox" checked={r.createContact} onChange={(e) => updateRow(r.key, { createContact: e.target.checked })} />
                          Create contact: {r.consultantName || r.consultantEmail}
                        </label>
                      )}
                    </div>
                  </td>
                  <td><input className={`input w-20 py-1 uppercase ${bad("rep")}`} value={r.rep} onChange={(e) => updateRow(r.key, { rep: e.target.value.toUpperCase() })} /></td>
                  <td><input type="number" min={1} max={20} className={`input w-16 py-1 ${bad("walkers")}`} value={r.walkers ?? ""} onChange={(e) => updateRow(r.key, { walkers: e.target.value ? Number(e.target.value) : null })} /></td>
                  {draft.dates.map((d) => (
                    <td key={d}>
                      <DayInput key={formatDayCell(r.days[d]) + r.days[d]?.kind} cell={r.days[d]} invalid={!!bad(`day:${d}`)} onChange={(c) => setDay(r.key, d, c)} />
                    </td>
                  ))}
                  <td><input className="input w-28 py-1" value={r.discountMessage} onChange={(e) => updateRow(r.key, { discountMessage: e.target.value })} /></td>
                  <td className="text-xs text-red-600">{iss.length > 0 && <span title={iss.map((i) => i.message).join("\n")}>{iss.length} issue{iss.length > 1 ? "s" : ""}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <datalist id="company-codes">{companyCodes.map((c) => <option key={c} value={c} />)}</datalist>
      </div>

      {/* Footer */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <span className="text-sm text-slate-600">{included.length} stores · {slotCount} shifts</span>
        <span className="text-xs text-slate-400">{saveState === "saved" ? "Draft saved" : saveState === "saving" ? "Saving…" : "Unsaved changes"}</span>
        {issues.count > 0 ? (
          <span className="text-sm font-medium text-red-600" title={[...issues.top, ...Object.values(issues.byRow).flat().map((i) => i.message)].slice(0, 30).join("\n")}>
            {issues.count} issue{issues.count > 1 ? "s" : ""} to fix{issues.top.length ? `: ${issues.top[0]}` : ""}
          </span>
        ) : (
          <span className="text-sm font-medium text-emerald-700">Ready to publish</span>
        )}
        {err && <span className="text-sm text-red-600">{err}</span>}
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost text-red-600" onClick={() => { if (confirm("Delete this draft?")) deleteDraft(dealId); }}>Delete draft</button>
          <button
            className="btn-primary"
            disabled={issues.count > 0 || publishing}
            onClick={() => startPublish(async () => { setErr(""); const r = await publishDeal(dealId, draft); if (r && !r.ok) setErr(r.error ?? "Publish failed"); })}
          >
            {publishing ? "Publishing…" : "Publish deal"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DayInput({ cell, invalid, onChange }: { cell?: DayCell; invalid: boolean; onChange: (c: DayCell) => void }) {
  const [text, setText] = useState(formatDayCell(cell));
  const [bad, setBad] = useState(false);
  const color = cell?.kind === "closed" ? "bg-slate-100 text-slate-500" : cell?.kind === "shift" ? "bg-emerald-50" : "";
  return (
    <input
      className={`input w-28 py-1 text-xs ${color} ${invalid || bad ? "ring-2 ring-red-300" : ""}`}
      value={text}
      placeholder="11am-4pm / Closed"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const v = text.trim();
        if (/^c(losed)?$/i.test(v)) return onChange({ kind: "closed" });
        const c = parseDayCell(v);
        if (v && c.kind === "missing") return setBad(true);
        onChange(c);
      }}
    />
  );
}

function RepMapper({ rep, managers, onMapped }: { rep: string; managers: Opt[]; onMapped: (id: string) => void }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm">
      <b className="rounded bg-white px-2 py-1">{rep}</b> →
      <select
        className="input w-56 py-1"
        disabled={pending}
        defaultValue=""
        onChange={(e) => {
          const id = e.target.value;
          if (id) start(async () => { await mapAlias(rep, id); onMapped(id); });
        }}
      >
        <option value="">Choose manager…</option>
        {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </label>
  );
}

function BulkTools({ draft, update }: { draft: Draft; update: (fn: (d: Draft) => Draft) => void }) {
  const [time, setTime] = useState("");
  const [day, setDay] = useState("all");
  const [walkers, setWalkers] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const targetDates = day === "all" ? draft.dates : [day];

  const fillDays = (cell: DayCell) =>
    update((d) => {
      let n = 0;
      d.rows.forEach((r) => targetDates.forEach((dt) => { if (r.include && isEmpty(r.days[dt])) { r.days[dt] = cell; n++; } }));
      setMsg(`Filled ${n} empty day cell${n === 1 ? "" : "s"}.`);
      return d;
    });

  return (
    <div className="card p-4">
      <h3 className="mb-3 text-sm font-semibold">Fill empty cells in bulk <span className="font-normal text-slate-500">(only blank cells change, filled values are never overwritten)</span></h3>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex items-end gap-2">
          <div>
            <label className="label">Day</label>
            <select className="input py-1" value={day} onChange={(e) => setDay(e.target.value)}>
              <option value="all">All days</option>
              {draft.dates.map((d) => <option key={d} value={d}>{weekdayShort(d)} {d.slice(5)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Shift time</label>
            <input className="input w-32 py-1" placeholder="11am-4pm" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <button
            className="btn-secondary py-1"
            onClick={() => {
              const c = parseDayCell(time);
              if (c.kind !== "shift") return setMsg("Enter a time range like 11am-4pm");
              fillDays(c);
            }}
          >Fill time</button>
          <button className="btn-secondary py-1" onClick={() => fillDays({ kind: "closed" })}>Mark Closed</button>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label className="label">Walkers</label>
            <input type="number" min={1} className="input w-20 py-1" value={walkers} onChange={(e) => setWalkers(e.target.value)} />
          </div>
          <button
            className="btn-secondary py-1"
            onClick={() => {
              const n = Number(walkers);
              if (!n) return;
              update((d) => { let c = 0; d.rows.forEach((r) => { if (r.include && !r.walkers) { r.walkers = n; c++; } }); setMsg(`Set walkers on ${c} stores.`); return d; });
            }}
          >Fill walkers</button>
        </div>
        <div className="flex items-end gap-2">
          <div>
            <label className="label">Liquidator co.</label>
            <input className="input w-24 py-1 uppercase" placeholder="GB" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </div>
          <button
            className="btn-secondary py-1"
            onClick={() => {
              if (!code) return;
              update((d) => { let c = 0; d.rows.forEach((r) => { if (r.include && !r.liquidatorCode) { r.liquidatorCode = code; c++; } }); setMsg(`Set company on ${c} stores.`); return d; });
            }}
          >Fill company</button>
        </div>
        <button
          className="btn-ghost py-1 text-xs"
          onClick={() => update((d) => { let c = 0; d.rows.forEach((r) => { if (r.include && !r.liquidatorMemberId && r.consultantEmail && !r.createContact) { r.createContact = true; c++; } }); setMsg(`Will create ${c} liquidator contacts from the sheet.`); return d; })}
        >Create contacts from sheet consultants</button>
      </div>
      {msg && <p className="mt-2 text-xs text-emerald-700">{msg}</p>}
    </div>
  );
}
