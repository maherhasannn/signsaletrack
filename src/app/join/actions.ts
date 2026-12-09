"use server";
import { and, eq, or, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { normalizePhone } from "@/lib/phone";

export type JoinState = { ok?: boolean; error?: string } | null;

export async function applyToWork(_: JoinState, f: FormData): Promise<JoinState> {
  if (f.get("website")) return { ok: true }; // honeypot
  const [org] = await db.select().from(t.orgs).where(and(eq(t.orgs.slug, String(f.get("org") || "")), eq(t.orgs.status, "active")));
  if (!org) return { error: "Applications aren't open yet." };
  const name = String(f.get("name") || "").trim();
  const country = String(f.get("country") || "US");
  const phone = normalizePhone(String(f.get("phone") || ""), country);
  const email = String(f.get("email") || "").trim().toLowerCase() || null;
  const city = String(f.get("city") || "").trim();
  const state = String(f.get("state") || "").trim().toUpperCase();
  const language = f.get("language") === "es" ? "es" : "en";
  const consent = f.get("smsConsent") === "on";
  const mgr = String(f.get("managerId") || "") || null;
  if (name.length < 2) return { error: language === "es" ? "Ingrese su nombre" : "Enter your name" };
  if (!phone) return { error: language === "es" ? "Ingrese un número de celular válido" : "Enter a valid mobile number" };
  if (!city || !state) return { error: language === "es" ? "Ingrese ciudad y estado" : "Enter your city and state" };
  let managerId: string | null = null;
  if (mgr) {
    const [m] = await db.select({ id: t.members.id }).from(t.members).where(and(eq(t.members.id, mgr), eq(t.members.orgId, org.id), eq(t.members.role, "regional")));
    managerId = m?.id ?? null;
  }
  const [existing] = await db.select().from(t.workers).where(and(eq(t.workers.orgId, org.id), or(eq(t.workers.phone, phone), email ? eq(t.workers.email, email) : undefined)));
  if (existing) return { ok: true }; // don't reveal whether someone is already registered
  await db.insert(t.workers).values({
    orgId: org.id,
    name,
    phone,
    email,
    city,
    state,
    country,
    language,
    status: "pending",
    source: "self",
    requestedManagerMemberId: managerId,
    smsConsentAt: consent ? new Date() : null,
  });
  return { ok: true };
}

export async function publicOrg(slug: string) {
  const [org] = await db.select().from(t.orgs).where(and(eq(t.orgs.slug, slug), eq(t.orgs.status, "active")));
  return org ?? null;
}

export async function publicManagers(orgId: string) {
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!org) return [];
  return db
    .select({ id: t.members.id, name: t.members.name })
    .from(t.members)
    .where(and(eq(t.members.orgId, org.id), eq(t.members.role, "regional"), inArray(t.members.status, ["active", "invited"])))
    .orderBy(t.members.name);
}
