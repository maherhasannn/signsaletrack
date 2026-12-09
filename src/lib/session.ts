import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "./auth";
import { db, t } from "@/db";
import { ACTIVE_ORG_COOKIE, isSuperAdmin } from "./platform";

export type Role = "owner" | "regional" | "assistant" | "liquidator";
export type Member = typeof t.members.$inferSelect;
export type Org = typeof t.orgs.$inferSelect;
export type Ctx = { userId: string; email: string; member: Member; org: Org; isSuper: boolean };

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** All active memberships of the signed-in user (with org). */
export const getMemberships = cache(async () => {
  const s = await getSession();
  if (!s) return [];
  return db
    .select({ member: t.members, org: t.orgs })
    .from(t.members)
    .innerJoin(t.orgs, eq(t.orgs.id, t.members.orgId))
    .where(and(eq(t.members.userId, s.user.id), eq(t.members.status, "active")))
    .orderBy(t.orgs.name);
});

/**
 * Current member context for the active organization (cookie), or the first membership.
 * Members of a suspended organization get no context (super-admins still do).
 */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const s = await getSession();
  if (!s) return null;
  const isSuper = isSuperAdmin(s.user.email);
  const all = (await getMemberships()).filter((r) => isSuper || r.org.status === "active");
  if (!all.length) return null;
  const wanted = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const row = all.find((r) => r.org.id === wanted) ?? all.find((r) => !r.member.hidden) ?? all[0];
  return { userId: s.user.id, email: s.user.email, ...row, isSuper };
});

export async function requireCtx(roles?: Role[]): Promise<Ctx> {
  const s = await getSession();
  if (!s) redirect("/login");
  const ctx = await getCtx();
  if (!ctx) redirect(isSuperAdmin(s.user.email) ? "/admin" : "/setup");
  if (roles && !roles.includes(ctx.member.role)) redirect("/dashboard");
  return ctx;
}

/** For server actions: throws instead of redirecting. */
export async function actionCtx(roles?: Role[]): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) throw new Error("Not signed in");
  if (roles && !roles.includes(ctx.member.role)) throw new Error("Not allowed");
  return ctx;
}

/** Super-admin gate for /admin pages and actions. */
export async function requireSuperAdmin() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!isSuperAdmin(s.user.email)) redirect("/dashboard");
  return s;
}

export async function superAdminAction() {
  const s = await getSession();
  if (!s || !isSuperAdmin(s.user.email)) throw new Error("Not allowed");
  return s;
}

export const isManager = (r: Role) => r === "owner" || r === "regional" || r === "assistant";

export async function audit(ctx: Ctx | null, orgId: string, action: string, entityType: string, entityId: string, data?: unknown) {
  await db.insert(t.auditLog).values({
    orgId,
    actorMemberId: ctx?.member.id ?? null,
    action,
    entityType,
    entityId,
    data: data as object,
  });
}
