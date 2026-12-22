import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Surge (surge.app) SMS API: https://docs.surge.app */
const API = "https://api.surge.app";

export function surgeConfigured() {
  return !!(process.env.SURGE_API_KEY && process.env.SURGE_ACCOUNT_ID && process.env.SURGE_FROM);
}

export class SurgeError extends Error {
  constructor(public type: string, message: string, public status: number) {
    super(`${type}: ${message}`);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.SURGE_API_KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  let json: { error?: { type?: string; message?: string } } & Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new SurgeError(json.error?.type ?? `http_${res.status}`, json.error?.message ?? text.slice(0, 300), res.status);
  return json as T;
}

/** Send one SMS. Resolves with Surge's message id; throws SurgeError (type e.g. opted_out, unregistered_number). */
export async function surgeSend(to: string, body: string) {
  const r = await call<{ id: string; status: string }>("POST", `/accounts/${process.env.SURGE_ACCOUNT_ID}/messages`, {
    to,
    from: process.env.SURGE_FROM,
    body,
    settings: { link_shortening: "disabled" },
  });
  return { id: r.id, status: r.status };
}

export async function surgeContactPhone(contactId: string): Promise<string | null> {
  const r = await call<{ phone_number?: string }>("GET", `/contacts/${encodeURIComponent(contactId)}`);
  return r.phone_number ?? null;
}

/**
 * Standard Webhooks signature check: HMAC-SHA256 over `${id}.${timestamp}.${rawBody}` with the
 * base64 secret after "whsec_"; header holds space-separated "v1,<base64>" signatures.
 */
export function verifySurgeWebhook(raw: string, headers: Headers, secret: string, now = Date.now()): boolean {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigs = headers.get("webhook-signature");
  if (!id || !ts || !sigs) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(now / 1000 - tsNum) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest();
  return sigs.split(" ").some((part) => {
    const [v, sig] = part.split(",");
    if (v !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
