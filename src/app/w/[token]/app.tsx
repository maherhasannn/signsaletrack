"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STRINGS, type Lang, type Strings } from "./i18n";
import { CONTRACTOR_CLAUSE_EN, CONTRACTOR_CLAUSE_ES } from "@/lib/defaults";

export type WorkerData = {
  token: string;
  workerName: string;
  language: Lang;
  dealName: string;
  rulesAccepted: boolean;
  consentAccepted: boolean;
  rulesEn: string;
  rulesEs: string;
  consentEn: string;
  consentEs: string;
  pingIntervalMinutes: number;
  linkCreatedAt: string;
  upcoming: { date: string; label: string; store: string; status: string }[];
  current: null | {
    slotId: string;
    storeLabel: string;
    address: string;
    timeLabel: string;
    discountMessage: string | null;
    canada: boolean;
    attendance: null | {
      id: string;
      status: "pending" | "approved" | "rejected";
      clockInLabel: string;
      clockOutLabel: string | null;
      clockInAt: string;
      clockOutAt: string | null;
      lastPingAt: string | null;
      rejectReason: string | null;
      reviewedAt: string | null;
    };
  };
};

type Fix = { lat: number; lng: number; acc: number; at: number };
type GeoStatus = "idle" | "working" | "ok" | "denied" | "unavailable";
type Shot = { blob: Blob; url: string; meta: { capturedAt: string; lat: number | null; lng: number | null; acc: number | null } };

/* ───────── geolocation ───────── */

function useGeo() {
  const [status, setStatus] = useState<GeoStatus>("idle");
  const fix = useRef<Fix | null>(null);
  const watch = useRef<number | null>(null);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) return setStatus("unavailable");
    if (watch.current != null) return;
    setStatus((s) => (s === "ok" ? s : "working"));
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        fix.current = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
        setStatus("ok");
      },
      (e) => {
        setStatus(e.code === e.PERMISSION_DENIED ? "denied" : fix.current ? "ok" : "unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
    );
  }, []);

  useEffect(() => () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); }, []);

  /** Latest fix (≤ 2 min old) or a fresh one, or null. */
  const get = useCallback(async (): Promise<Fix | null> => {
    if (fix.current && Date.now() - fix.current.at < 120_000) return fix.current;
    if (!("geolocation" in navigator)) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          fix.current = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
          setStatus("ok");
          resolve(fix.current);
        },
        (e) => {
          if (e.code === e.PERMISSION_DENIED) setStatus("denied");
          resolve(fix.current);
        },
        { enableHighAccuracy: true, maximumAge: 60_000, timeout: 12_000 },
      );
    });
  }, []);

  return { status, start, get };
}

/* ───────── image helpers ───────── */

async function toJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const max = 1280;
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.72));
}

async function fileToJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await toJpeg(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ───────── camera ───────── */

function Camera({ s, onShot, onClose }: { s: Strings; onShot: (b: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Lock the page behind the camera so it can't be scrolled/dragged while the camera is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no gum");
        const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
        if (cancelled) return st.getTracks().forEach((tr) => tr.stop());
        stream.current = st;
        if (video.current) {
          video.current.srcObject = st;
          await video.current.play().catch(() => {});
        }
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const capture = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const blob = await toJpeg(v, v.videoWidth, v.videoHeight);
    onShot(blob);
  };

  return (
    // Fills the visible viewport (dvh tracks Android/iOS browser toolbars). The video sits in a
    // min-h-0 box so its intrinsic height can never push the shutter bar off-screen.
    <div className="fixed inset-x-0 top-0 z-50 flex h-[100dvh] flex-col overflow-hidden bg-black" style={{ overscrollBehavior: "none", touchAction: "none" }}>
      {!failed ? (
        <div className="relative min-h-0 flex-1">
          <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-contain" />
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-white">
          <p>{s.cameraBlocked}</p>
          <button className="rounded-lg bg-brand-600 px-6 py-4 text-lg font-semibold" onClick={() => fileInput.current?.click()}>{s.openCamera}</button>
          {/* capture="environment" opens the camera directly on mobile browsers */}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) onShot(await fileToJpeg(f));
            }}
          />
        </div>
      )}
      <div className="flex shrink-0 items-center justify-between gap-4 bg-black px-4 pt-4" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <button className="rounded-lg px-4 py-3 text-white" onClick={onClose}>{s.cancel}</button>
        {!failed && (
          <button onClick={capture} aria-label={s.capture} className="h-20 w-20 shrink-0 rounded-full border-4 border-white bg-white/40 active:bg-white/70" />
        )}
        <span className="w-20" />
      </div>
    </div>
  );
}

function PhotoStep({ n, total, label, s, shot, onShot, geo }: {
  n: number; total: number; label: string; s: Strings; shot: Shot | null;
  onShot: (x: Shot | null) => void; geo: ReturnType<typeof useGeo>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border-2 p-4 ${shot ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white"}`}>
      <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{s.step} {n} {s.of} {total}</div>
      <div className="mb-3 font-medium">{label}</div>
      {shot ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot.url} alt="" className="h-24 w-24 rounded-lg object-cover" />
          <button className="rounded-lg border border-slate-300 bg-white px-4 py-3" onClick={() => { onShot(null); setOpen(true); }}>{s.retake}</button>
        </div>
      ) : (
        <button className="w-full rounded-lg bg-slate-900 px-4 py-4 text-lg font-semibold text-white" onClick={() => { geo.start(); setOpen(true); }}>
          📷 {s.takePhoto}
        </button>
      )}
      {open && (
        <Camera
          s={s}
          onClose={() => setOpen(false)}
          onShot={async (blob) => {
            setOpen(false);
            const f = await geo.get();
            onShot({ blob, url: URL.createObjectURL(blob), meta: { capturedAt: new Date().toISOString(), lat: f?.lat ?? null, lng: f?.lng ?? null, acc: f?.acc ?? null } });
          }}
        />
      )}
    </div>
  );
}

function LocationStep({ n, total, s, geo }: { n: number; total: number; s: Strings; geo: ReturnType<typeof useGeo> }) {
  const ok = geo.status === "ok";
  return (
    <div className={`rounded-xl border-2 p-4 ${ok ? "border-emerald-400 bg-emerald-50" : geo.status === "denied" || geo.status === "unavailable" ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white"}`}>
      <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{s.step} {n} {s.of} {total}</div>
      <div className="mb-3 font-medium">📍 {s.location}</div>
      {ok ? (
        <p className="text-emerald-800">✓ {s.locOk}</p>
      ) : geo.status === "working" ? (
        <p className="text-slate-600">{s.locWorking}</p>
      ) : geo.status === "denied" || geo.status === "unavailable" ? (
        <>
          <p className="mb-3 text-sm text-amber-900">{s.locDenied}</p>
          <button className="rounded-lg border border-amber-500 bg-white px-4 py-3" onClick={() => geo.get()}>{s.locAsk}</button>
        </>
      ) : (
        <button className="w-full rounded-lg bg-slate-900 px-4 py-4 text-lg font-semibold text-white" onClick={() => geo.start()}>{s.locAsk}</button>
      )}
    </div>
  );
}

/* ───────── main ───────── */

export function WorkerApp({ data }: { data: WorkerData }) {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>(data.language);
  const s = STRINGS[lang];
  const geo = useGeo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ack, setAck] = useState(false);
  const api = (path: string) => `/api/w/${data.token}/${path}`;

  const toggleLang = () => {
    const next: Lang = lang === "en" ? "es" : "en";
    setLang(next);
    fetch(api("accept"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language: next }) }).catch(() => {});
  };

  const accept = async (body: { rules?: boolean; contractorAck?: boolean; consent?: boolean }) => {
    setBusy(true);
    await fetch(api("accept"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
    setBusy(false);
    router.refresh();
  };

  const cur = data.current;
  const att = cur?.attendance ?? null;
  // A rejected check-in can be redone only with a NEW link (issued after the rejection).
  const canRedo = att?.status === "rejected" && att.reviewedAt && new Date(data.linkCreatedAt) > new Date(att.reviewedAt);

  let body: React.ReactNode;
  if (!data.rulesAccepted) {
    body = (
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{s.rulesTitle}</h2>
        <div className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed">{lang === "es" ? data.rulesEs : data.rulesEn}</div>
        <label className="flex items-start gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-4 text-sm font-medium leading-relaxed text-amber-950">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0" />
          <span>{lang === "es" ? CONTRACTOR_CLAUSE_ES : CONTRACTOR_CLAUSE_EN}</span>
        </label>
        <button disabled={busy || !ack} className="w-full rounded-xl bg-brand-600 py-4 text-lg font-semibold text-white disabled:opacity-40" onClick={() => accept({ rules: true, contractorAck: true })}>{s.agree}</button>
      </section>
    );
  } else if (cur?.canada && !data.consentAccepted) {
    body = (
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{s.consentTitle}</h2>
        <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed">{lang === "es" ? data.consentEs : data.consentEn}</div>
        <button disabled={busy} className="w-full rounded-xl bg-brand-600 py-4 text-lg font-semibold text-white" onClick={() => accept({ consent: true })}>{s.agree}</button>
      </section>
    );
  } else if (!cur) {
    body = <Upcoming s={s} data={data} empty />;
  } else if (!att || canRedo) {
    body = <CheckinForm s={s} data={data} geo={geo} busy={busy} setBusy={setBusy} setError={setError} api={api} onDone={() => router.refresh()} />;
  } else if (att.status === "rejected") {
    body = (
      <section className="rounded-xl border-2 border-red-300 bg-red-50 p-5">
        <h2 className="text-lg font-semibold text-red-900">{s.rejected}</h2>
        {att.rejectReason && <p className="mt-2 text-red-900">{s.reason}: {att.rejectReason}</p>}
        <p className="mt-2 text-sm text-red-800">{s.rejectedHelp}</p>
      </section>
    );
  } else if (att.clockOutAt) {
    const hrs = ((new Date(att.clockOutAt).getTime() - new Date(att.clockInAt).getTime()) / 3_600_000).toFixed(2);
    body = (
      <section className="space-y-4">
        <div className="rounded-xl border-2 border-violet-300 bg-violet-50 p-5 text-center">
          <div className="text-4xl">✅</div>
          <h2 className="mt-2 text-lg font-semibold">{s.done}</h2>
          <p className="mt-1 text-slate-700">{s.checkedInAt} {att.clockInLabel} · {s.clockedOutAt} {att.clockOutLabel}</p>
          <p className="text-slate-700">{hrs} {s.hours}</p>
        </div>
        <Upcoming s={s} data={data} />
      </section>
    );
  } else {
    body = <OnShift s={s} data={data} att={att} geo={geo} busy={busy} setBusy={setBusy} setError={setError} api={api} onDone={() => router.refresh()} />;
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-slate-50 px-4 pb-10 pt-4">
      <header className="mb-4 flex items-center justify-between">
        <span className="text-lg font-bold">Sign<span className="text-brand-600">Sale</span>Track</span>
        <button className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm" onClick={toggleLang}>{s.language}</button>
      </header>
      <p className="mb-1 text-slate-600">{s.hi}, <b>{data.workerName.split(" ")[0]}</b></p>
      <p className="mb-4 text-xs text-slate-500">{data.dealName}</p>
      {cur && (
        <div className="mb-4 rounded-xl bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase text-slate-500">{s.todayShift}</div>
          <div className="mt-1 text-lg font-semibold">{cur.storeLabel}</div>
          <div className="text-sm text-slate-600">{cur.address}</div>
          <div className="mt-1 text-sm">{s.storeHours}: <b>{cur.timeLabel}</b></div>
          {cur.discountMessage && <div className="mt-2 inline-block rounded bg-brand-100 px-2 py-1 text-sm font-semibold text-brand-700">{s.signText}: {cur.discountMessage}</div>}
        </div>
      )}
      {error && <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-800">{error}</div>}
      {body}
    </main>
  );
}

type FlowProps = {
  s: Strings; data: WorkerData; geo: ReturnType<typeof useGeo>; busy: boolean;
  setBusy: (b: boolean) => void; setError: (e: string) => void; api: (p: string) => string; onDone: () => void;
};

function CheckinForm({ s, data, geo, busy, setBusy, setError, api, onDone }: FlowProps) {
  const { start: geoStart } = geo;
  const [name, setName] = useState(data.workerName);
  const [sheet, setSheet] = useState<Shot | null>(null);
  const [signs, setSigns] = useState<Shot | null>(null);
  useEffect(() => { geoStart(); }, [geoStart]);
  const locDone = geo.status === "ok" || geo.status === "denied" || geo.status === "unavailable";
  const ready = name.trim() && sheet && signs && locDone;

  const submit = async () => {
    if (!ready) return setError(s.needAll);
    setBusy(true);
    setError("");
    try {
      const f = await geo.get();
      const fd = new FormData();
      fd.set("slotId", data.current!.slotId);
      fd.set("name", name.trim());
      if (f) { fd.set("lat", String(f.lat)); fd.set("lng", String(f.lng)); fd.set("acc", String(f.acc)); }
      fd.set("photo_signin_sheet", sheet!.blob, "sheet.jpg");
      fd.set("meta_signin_sheet", JSON.stringify(sheet!.meta));
      fd.set("photo_signs", signs!.blob, "signs.jpg");
      fd.set("meta_signs", JSON.stringify(signs!.meta));
      const r = await fetch(api("checkin"), { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || s.errorGeneric);
      onDone();
    } catch (e) {
      setError((e as Error).message || s.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3">
      <div className={`rounded-xl border-2 p-4 ${name.trim() ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white"}`}>
        <div className="mb-2 text-xs font-semibold uppercase text-slate-500">{s.step} 1 {s.of} 4</div>
        <label className="mb-2 block font-medium">{s.yourName}</label>
        <input className="w-full rounded-lg border border-slate-300 px-3 py-3 text-lg" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </div>
      <PhotoStep n={2} total={4} label={s.photoSheet} s={s} shot={sheet} onShot={setSheet} geo={geo} />
      <PhotoStep n={3} total={4} label={s.photoSigns} s={s} shot={signs} onShot={setSigns} geo={geo} />
      <LocationStep n={4} total={4} s={s} geo={geo} />
      <button disabled={!ready || busy} onClick={submit} className="w-full rounded-xl bg-brand-600 py-5 text-xl font-bold text-white disabled:opacity-40">
        {busy ? s.submitting : s.submitCheckin}
      </button>
      {!ready && <p className="text-center text-sm text-slate-500">{s.needAll}</p>}
    </section>
  );
}

function OnShift({ s, data, att, geo, busy, setBusy, setError, api, onDone }: FlowProps & { att: NonNullable<NonNullable<WorkerData["current"]>["attendance"]> }) {
  const initialPing = att.lastPingAt ? new Date(att.lastPingAt).getTime() : new Date(att.clockInAt).getTime();
  const [lastPing, setLastPing] = useState<number>(initialPing);
  const [now, setNow] = useState<number>(initialPing);
  const [signout, setSignout] = useState<Shot | null>(null);
  const interval = data.pingIntervalMinutes * 60_000;
  const due = now - lastPing >= interval;
  const lastPingRef = useRef(initialPing);
  const vibrated = useRef(false);
  const { start: geoStart, get: geoGet } = geo;

  const ping = useCallback(async (silent = false) => {
    const f = await geoGet();
    const fd = new FormData();
    fd.set("attendanceId", att.id);
    if (f) { fd.set("lat", String(f.lat)); fd.set("lng", String(f.lng)); fd.set("acc", String(f.acc)); }
    const r = await fetch(api("ping"), { method: "POST", body: fd }).catch(() => null);
    if (r?.ok) { const t = Date.now(); lastPingRef.current = t; setLastPing(t); setNow(t); vibrated.current = false; }
    else if (!silent) setError(s.errorGeneric);
  }, [att.id, api, geoGet, s.errorGeneric, setError]);

  useEffect(() => { geoStart(); }, [geoStart]);

  // Tick every 30s. While the page is open and visible, record a location automatically when the interval is up.
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t - lastPingRef.current >= interval) {
        if (document.visibilityState === "visible") ping(true);
        if (!vibrated.current && "vibrate" in navigator) { navigator.vibrate?.([300, 150, 300]); vibrated.current = true; }
      }
    };
    const first = setTimeout(tick, 0);
    const h = setInterval(tick, 30_000);
    return () => { clearTimeout(first); clearInterval(h); };
  }, [interval, ping]);

  const clockOut = async () => {
    if (!signout) return setError(s.confirmClockOut);
    setBusy(true);
    setError("");
    try {
      const f = await geoGet();
      const fd = new FormData();
      fd.set("attendanceId", att.id);
      if (f) { fd.set("lat", String(f.lat)); fd.set("lng", String(f.lng)); fd.set("acc", String(f.acc)); }
      fd.set("photo_signout_sheet", signout.blob, "signout.jpg");
      fd.set("meta_signout_sheet", JSON.stringify(signout.meta));
      const r = await fetch(api("clockout"), { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || s.errorGeneric);
      onDone();
    } catch (e) {
      setError((e as Error).message || s.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const mins = Math.floor((now - lastPing) / 60_000);
  return (
    <section className="space-y-4">
      <div className={`rounded-xl border-2 p-4 ${att.status === "approved" ? "border-emerald-400 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
        <div className="font-semibold">{att.status === "approved" ? `✓ ${s.approved}` : `⏳ ${s.pending}`}</div>
        <div className="text-sm text-slate-700">{s.checkedInAt} {att.clockInLabel}</div>
      </div>

      {due && <div className="rounded-xl bg-brand-600 p-3 text-center font-semibold text-white">{s.pingDue}</div>}
      <div className="rounded-xl bg-white p-4 text-center shadow-sm">
        <button onClick={() => ping(false)} className="w-full rounded-xl bg-emerald-600 py-6 text-2xl font-bold text-white active:bg-emerald-700">🙋 {s.onPost}</button>
        <p className="mt-2 text-sm text-slate-500">{s.onPostHelp} {s.lastPing}: {mins} min</p>
        <p className="text-xs text-slate-400">{s.keepOpen}</p>
      </div>

      <div className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <h3 className="font-semibold">{s.clockOut}</h3>
        <PhotoStep n={1} total={1} label={s.photoSignout} s={s} shot={signout} onShot={setSignout} geo={geo} />
        <button disabled={!signout || busy} onClick={clockOut} className="w-full rounded-xl bg-slate-900 py-4 text-lg font-bold text-white disabled:opacity-40">
          {busy ? s.clockingOut : s.clockOut}
        </button>
      </div>
    </section>
  );
}

function Upcoming({ s, data, empty }: { s: Strings; data: WorkerData; empty?: boolean }) {
  return (
    <section className="space-y-3">
      {empty && <p className="rounded-xl bg-white p-4 text-center text-slate-600 shadow-sm">{s.noShiftToday}</p>}
      {data.upcoming.length > 0 && (
        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="mb-2 font-semibold">{s.upcoming}</h3>
          <ul className="space-y-2 text-sm">
            {data.upcoming.map((u, i) => (
              <li key={i} className="border-b border-slate-100 pb-2 last:border-0">
                <div className="font-medium">{u.label} {u.status === "done" && "✓"}</div>
                <div className="text-slate-500">{u.store}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
