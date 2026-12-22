"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { assignWorker, createAndAssign, unassign, sendLinks, copyLink, searchWorkers, setStoreApprover, setStoreRep } from "./actions";
import { startLiveEdit, dealDeletionImpact, deleteDeal } from "../actions";

type W = { id: string; name: string; phone: string | null; email: string | null; city: string | null; state: string | null };

export function SlotCell({
  slotId, status, label, cls, worker, attendanceId, hours, flags,
}: {
  slotId: string; status: string; label: string; cls: string;
  worker: { id: string; name: string } | null; attendanceId: string | null; hours: string | null; flags: string[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  if (attendanceId) {
    return (
      <Link href={`/dashboard/shifts/${attendanceId}`} className={`block rounded border px-2 py-1 text-xs hover:shadow ${cls}`}>
        <div className="font-medium">{worker?.name}</div>
        <div className="flex items-center gap-1">{label}{hours && ` · ${hours}h`}{flags.length > 0 && <span title={flags.join(", ")} className="text-red-600">⚑</span>}</div>
      </Link>
    );
  }
  return (
    <>
      <div className={`group flex items-center justify-between gap-1 rounded border px-2 py-1 text-xs ${cls}`}>
        <button className="flex-1 text-left" onClick={() => setOpen(true)}>
          {worker ? <><div className="font-medium">{worker.name}</div><div>{label}</div></> : <span>+ Assign</span>}
        </button>
        {worker && status !== "no_show" && (
          <button className="hidden text-slate-400 hover:text-red-600 group-hover:block" disabled={pending} title="Unassign" onClick={() => start(async () => { const r = await unassign(slotId); if (!r.ok) alertMsg(r.error); })}>×</button>
        )}
        {worker && status === "no_show" && (
          <button className="text-[10px] underline" onClick={() => setOpen(true)}>Replace</button>
        )}
      </div>
      {open && <AssignDialog slotId={slotId} onClose={() => setOpen(false)} />}
    </>
  );
}

function alertMsg(m?: string) {
  if (m) window.alert(m);
}

function AssignDialog({ slotId, onClose }: { slotId: string; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<W[]>([]);
  const [allDays, setAllDays] = useState(true);
  const [mode, setMode] = useState<"search" | "new">("search");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (mode !== "search") return;
    const h = setTimeout(async () => setResults(await searchWorkers(q)), 200);
    return () => clearTimeout(h);
  }, [q, mode]);

  const done = (r: { ok: boolean; error?: string }) => (r.ok ? onClose() : setErr(r.error ?? "Failed"));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20" onClick={onClose}>
      <div className="card w-full max-w-md p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Assign worker</h3>
          <button onClick={onClose} className="text-slate-400">✕</button>
        </div>
        <div className="mb-3 flex gap-1 rounded-md bg-slate-100 p-1 text-sm">
          <button className={`flex-1 rounded px-2 py-1 ${mode === "search" ? "bg-white shadow" : ""}`} onClick={() => setMode("search")}>From my workers</button>
          <button className={`flex-1 rounded px-2 py-1 ${mode === "new" ? "bg-white shadow" : ""}`} onClick={() => setMode("new")}>New worker</button>
        </div>
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allDays} onChange={(e) => setAllDays(e.target.checked)} />
          Same worker for this position on every day of the deal
        </label>
        {mode === "search" ? (
          <>
            <input autoFocus className="input mb-2" placeholder="Search name, phone, email, city…" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="max-h-72 divide-y overflow-y-auto rounded border">
              {results.map((w) => (
                <li key={w.id}>
                  <button className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50" disabled={pending} onClick={() => start(async () => done(await assignWorker(slotId, w.id, allDays)))}>
                    <div className="font-medium">{w.name}</div>
                    <div className="text-xs text-slate-500">{[w.phone, w.email, [w.city, w.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</div>
                  </button>
                </li>
              ))}
              {!results.length && <li className="px-3 py-4 text-center text-sm text-slate-400">No matches. Add a new worker instead.</li>}
            </ul>
          </>
        ) : (
          <form
            className="space-y-2"
            action={(f) =>
              start(async () =>
                done(
                  await createAndAssign(
                    slotId,
                    {
                      name: String(f.get("name")),
                      phone: String(f.get("phone") || ""),
                      email: String(f.get("email") || ""),
                      city: String(f.get("city") || ""),
                      state: String(f.get("state") || ""),
                      language: String(f.get("language") || "en"),
                    },
                    allDays,
                  ),
                ),
              )
            }
          >
            <input name="name" required placeholder="Full name" className="input" />
            <input name="phone" placeholder="Mobile number" className="input" />
            <input name="email" type="email" placeholder="Email (optional if mobile given)" className="input" />
            <div className="flex gap-2">
              <input name="city" placeholder="City" className="input" />
              <input name="state" placeholder="ST" className="input w-20 uppercase" />
              <select name="language" className="input w-28"><option value="en">English</option><option value="es">Español</option></select>
            </div>
            <button className="btn-primary w-full" disabled={pending}>Add &amp; assign</button>
          </form>
        )}
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      </div>
    </div>
  );
}

/** Summarize a send result, e.g. "Texted 3 · Emailed 2". */
function sentMsg(r: { ok: boolean; error?: string; count?: number; texted?: number; emailed?: number; smsError?: string }, sms: boolean) {
  if (!r.ok) return r.error ?? "Failed";
  const parts = [r.texted ? `Texted ${r.texted}` : "", r.emailed ? `Emailed ${r.emailed}` : ""].filter(Boolean);
  if (r.smsError) parts.push(`Text not sent: ${r.smsError}`);
  if (parts.length) return parts.join(" · ");
  return sms ? "Link saved, but nothing could be sent" : "Link saved, but email isn't configured yet";
}

export function SendLinksButton({ dealId, unsent, sms }: { dealId: string; unsent: number; sms: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const verb = sms ? "Send" : "Email";
  return (
    <div className="flex items-center gap-2">
      {msg && <span className={`text-xs ${/not sent|nothing|isn't|Failed/i.test(msg) ? "text-amber-700" : "text-emerald-700"}`}>{msg}</span>}
      <button
        className="btn-primary"
        disabled={pending || unsent === 0}
        title={sms ? "Texts workers who have a mobile number and emails those who have an email" : undefined}
        onClick={() => start(async () => setMsg(sentMsg(await sendLinks(dealId, "unsent"), sms)))}
      >
        {pending ? "Sending…" : unsent ? `${verb} links (${unsent} new)` : `No new links to ${verb.toLowerCase()}`}
      </button>
    </div>
  );
}

export function WorkerLinkRow({ dealId, sms, worker, link }: { dealId: string; sms: boolean; worker: { id: string; name: string; contact: string; phone: string | null; email: string | null; firstName: string; es: boolean }; link: { lastSentAt: string | null; sendCount: number } | null }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [url, setUrl] = useState("");
  return (
    <tr>
      <td className="font-medium">{worker.name}</td>
      <td className="text-xs text-slate-600">{worker.contact}</td>
      <td className="text-xs">
        {link ? (link.lastSentAt ? <>Sent {new Date(link.lastSentAt).toLocaleString()} ({link.sendCount}×)</> : "Link created (copied, not sent)") : <span className="text-amber-700">Not sent</span>}
        {msg && <div className={/not sent|nothing|isn't|Failed/i.test(msg) ? "text-amber-700" : "text-emerald-700"}>{msg}</div>}
        {url && <input readOnly value={url} className="input mt-1 py-1 text-xs" onFocus={(e) => e.currentTarget.select()} />}
      </td>
      <td className="whitespace-nowrap text-right">
        {sms && worker.phone && (
          <button className="btn-secondary px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => setMsg(sentMsg(await sendLinks(dealId, [worker.id], ["sms"]), sms)))}>
            {link ? "Resend by text" : "Text link"}
          </button>
        )}{" "}
        {worker.email && (
          <button className="btn-secondary px-2 py-1 text-xs" disabled={pending} onClick={() => start(async () => setMsg(sentMsg(await sendLinks(dealId, [worker.id], ["email"]), sms)))}>
            {link ? "Resend by email" : "Email link"}
          </button>
        )}{" "}
        {!sms && worker.phone && (
          <button
            className="btn-secondary px-2 py-1 text-xs"
            disabled={pending}
            title="Opens your phone's Messages app with the link filled in (creates a new link)"
            onClick={() => start(async () => {
              const r = await copyLink(dealId, worker.id);
              if (!r.url) return setMsg(r.error ?? "Failed");
              const body = worker.es
                ? `Hola ${worker.firstName}, este es su enlace de SignSaleTrack para registrarse y salir: ${r.url}`
                : `Hi ${worker.firstName}, here's your SignSaleTrack check-in link: ${r.url}`;
              setUrl(r.url);
              window.location.href = `sms:${worker.phone}?&body=${encodeURIComponent(body)}`;
              setMsg("Opened Messages");
            })}
          >
            Text from my phone
          </button>
        )}{" "}
        <button className="btn-ghost px-2 py-1 text-xs" disabled={pending} title="Creates a new link; the previous one stops working" onClick={() => start(async () => { const r = await copyLink(dealId, worker.id); if (r.url) { setUrl(r.url); navigator.clipboard.writeText(r.url).catch(() => {}); setMsg("New link copied"); } })}>
          Copy new link
        </button>
      </td>
    </tr>
  );
}

export function StoreControls({ dealStoreId, isOwner, repId, approverId, assistants, regionals }: {
  dealStoreId: string; isOwner: boolean; repId: string | null; approverId: string | null;
  assistants: { id: string; name: string }[]; regionals: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-1">
      {isOwner && (
        <select className="input py-0.5 text-xs" value={repId ?? ""} disabled={pending} onChange={(e) => e.target.value && start(async () => { await setStoreRep(dealStoreId, e.target.value); })}>
          {!repId && <option value="">Unassigned manager</option>}
          {regionals.map((r) => <option key={r.id} value={r.id}>Manager: {r.name}</option>)}
        </select>
      )}
      {assistants.length > 0 && (
        <select className="input py-0.5 text-xs" value={approverId ?? ""} disabled={pending} onChange={(e) => start(async () => { await setStoreApprover(dealStoreId, e.target.value || null); })}>
          <option value="">Approvals: regional manager</option>
          {assistants.map((a) => <option key={a.id} value={a.id}>Approvals: {a.name}</option>)}
        </select>
      )}
    </div>
  );
}

/** Owner: open the live deal in the editable grid. */
export function EditDealButton({ dealId, inProgress }: { dealId: string; inProgress: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn-secondary" disabled={pending} onClick={() => start(async () => { await startLiveEdit(dealId); })}>
      {pending ? "Opening…" : inProgress ? "Continue editing" : "Edit deal"}
    </button>
  );
}

/** Owner: permanently delete the deal. Requires typing the deal name; shows what will be lost. */
export function DeleteDealButton({ dealId }: { dealId: string }) {
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState<{ name: string; stores: number; shifts: number; worked: number; photos: number } | null>(null);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button
        className="btn-ghost text-red-700"
        onClick={() => { setOpen(true); setTyped(""); setErr(""); start(async () => setImpact(await dealDeletionImpact(dealId))); }}
      >
        Delete deal…
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-20" onClick={() => setOpen(false)}>
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-red-700">Delete this deal permanently?</h3>
            {!impact ? (
              <p className="mt-3 text-sm text-slate-500">Checking what will be deleted…</p>
            ) : (
              <>
                <ul className="mt-3 space-y-1 text-sm">
                  <li>{impact.stores} store{impact.stores === 1 ? "" : "s"} and {impact.shifts} scheduled shift{impact.shifts === 1 ? "" : "s"}</li>
                  <li className={impact.worked ? "font-semibold text-red-700" : ""}>{impact.worked} worked shift{impact.worked === 1 ? "" : "s"} (check-ins, hours, GPS history)</li>
                  <li className={impact.photos ? "font-semibold text-red-700" : ""}>{impact.photos} photo{impact.photos === 1 ? "" : "s"}</li>
                </ul>
                {impact.worked > 0 && (
                  <p className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
                    Worked shifts will disappear from hour exports and can&apos;t be sent to finance afterwards. Consider <b>exporting hours</b> first.
                  </p>
                )}
                <p className="mt-3 text-sm text-slate-600">Worker contacts are kept. This can&apos;t be undone.</p>
                <label className="label mt-4">Type the deal name to confirm: <b className="normal-case text-slate-900">{impact.name}</b></label>
                <input autoFocus className="input" value={typed} onChange={(e) => setTyped(e.target.value)} />
                {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
                <div className="mt-4 flex justify-end gap-2">
                  <button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
                  <button
                    className="btn-danger"
                    disabled={pending || typed.trim() !== impact.name.trim()}
                    onClick={() => start(async () => { const r = await deleteDeal(dealId, typed); if (r && !r.ok) setErr(r.error ?? "Delete failed"); })}
                  >
                    {pending ? "Deleting…" : "Delete deal"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
