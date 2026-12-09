import "server-only";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";

/** Platform super-admins (comma-separated SUPERADMIN_EMAILS; falls back to OWNER_EMAIL). */
export function superAdminEmails(): string[] {
  return (process.env.SUPERADMIN_EMAILS || process.env.OWNER_EMAIL || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isSuperAdmin(email: string | null | undefined) {
  return !!email && superAdminEmails().includes(email.toLowerCase());
}

export function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "org";
}

export async function uniqueSlug(base: string) {
  const root = slugify(base);
  let slug = root;
  for (let i = 2; ; i++) {
    const [ex] = await db.select({ id: t.orgs.id }).from(t.orgs).where(eq(t.orgs.slug, slug));
    if (!ex) return slug;
    slug = `${root}-${i}`;
  }
}

/** Give a super-admin a hidden owner membership in an org (created on first entry). */
export async function ensureAdminMembership(orgId: string, user: { id: string; email: string; name: string }) {
  const email = user.email.toLowerCase();
  const [m] = await db.select().from(t.members).where(and(eq(t.members.orgId, orgId), eq(t.members.email, email)));
  if (m) {
    if (m.status !== "active" || m.userId !== user.id) {
      await db.update(t.members).set({ status: "active", userId: user.id, joinedAt: m.joinedAt ?? new Date() }).where(eq(t.members.id, m.id));
    }
    return m.id;
  }
  const [row] = await db
    .insert(t.members)
    .values({ orgId, userId: user.id, email, name: user.name || "Platform admin", role: "owner", status: "active", hidden: true, joinedAt: new Date(), notifyPrefs: {} })
    .returning({ id: t.members.id });
  return row.id;
}

export const ACTIVE_ORG_COOKIE = "sst_org";
