"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMemberships, getSession } from "@/lib/session";
import { ACTIVE_ORG_COOKIE, ensureAdminMembership, isSuperAdmin } from "@/lib/platform";
import { db, t } from "@/db";
import { eq } from "drizzle-orm";

async function setActive(orgId: string) {
  (await cookies()).set(ACTIVE_ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 180 });
}

/** Switch to another organization the user belongs to. */
export async function switchOrg(orgId: string) {
  const ms = await getMemberships();
  if (!ms.some((m) => m.org.id === orgId)) throw new Error("Not a member of that organization");
  await setActive(orgId);
  redirect("/dashboard");
}

/** Super-admin: open any organization's dashboard as owner (hidden membership). */
export async function enterOrgAsAdmin(orgId: string) {
  const s = await getSession();
  if (!s || !isSuperAdmin(s.user.email)) throw new Error("Not allowed");
  const [org] = await db.select({ id: t.orgs.id }).from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!org) throw new Error("Organization not found");
  await ensureAdminMembership(orgId, { id: s.user.id, email: s.user.email, name: s.user.name });
  await setActive(orgId);
  redirect("/dashboard");
}
