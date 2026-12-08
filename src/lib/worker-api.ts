import "server-only";
import { NextResponse } from "next/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export function num(v: FormDataEntryValue | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export type PhotoMeta = { capturedAt: string; lat: number | null; lng: number | null; acc: number | null };

export function parseMeta(v: FormDataEntryValue | null): PhotoMeta | null {
  if (typeof v !== "string") return null;
  try {
    const m = JSON.parse(v);
    return {
      capturedAt: typeof m.capturedAt === "string" ? m.capturedAt : new Date().toISOString(),
      lat: typeof m.lat === "number" ? m.lat : null,
      lng: typeof m.lng === "number" ? m.lng : null,
      acc: typeof m.acc === "number" ? m.acc : null,
    };
  } catch {
    return null;
  }
}

export async function photoFile(v: FormDataEntryValue | null): Promise<ArrayBuffer | null> {
  if (!v || typeof v === "string") return null;
  if (v.size < 2_000 || v.size > 6_000_000) return null;
  if (!/^image\//.test(v.type)) return null;
  return v.arrayBuffer();
}

/** Clamp a client-reported capture time to [now - 30 min, now]. */
export function sanitizeCapturedAt(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return now;
  const min = now.getTime() - 30 * 60_000;
  return new Date(Math.min(now.getTime(), Math.max(min, d.getTime())));
}
