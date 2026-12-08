import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "./auth";
import { db, t } from "@/db";

export type Role = "owner" | "regional" | "assistant" | "liquidator";
export type Member = typeof t.members.$inferSelect;
export type Org = typeof t.orgs.$inferSelect;
export type Ctx = { userId: string; email: string; member: Member; org: Org };

export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Current member context, or null if signed out / no active membership. */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const s = await getSession();
  if (!s) return null;
  const rows = await db
    .select({ member: t.members, org: t.orgs })
    .from(t.members)
    .innerJoin(t.orgs, eq(t.orgs.id, t.members.orgId))
    .where(and(eq(t.members.userId, s.user.id), eq(t.members.status, "active")))
    .limit(1);
  if (!rows[0]) return null;
  return { userId: s.user.id, email: s.user.email, ...rows[0] };
});

export async function requireCtx(roles?: Role[]): Promise<Ctx> {
  const s = await getSession();
  if (!s) redirect("/login");
  const ctx = await getCtx();
  if (!ctx) redirect("/setup");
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
