"use server";
import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import { db, t } from "@/db";
import type { NotifyEvent, NotifyPrefs } from "@/db/schema";
import { superAdminAction } from "@/lib/session";
import { uniqueSlug, slugify } from "@/lib/platform";
import { DEFAULT_SETTINGS, DEFAULT_OWNER_PREFS, DEFAULT_RM_PREFS } from "@/lib/defaults";
import { newToken, hashToken } from "@/lib/tokens";
import { appUrl, sendEmail } from "@/lib/notify";
import { normalizePhone } from "@/lib/phone";
import { issueWorkerLink } from "@/lib/workers";
import { isoDaysAgo } from "@/lib/time";
import { ROLE_LABEL } from "@/components/ui";

type R = { ok: boolean; error?: string; link?: string; message?: string; id?: string };
const fail = (e: unknown): R => ({ ok: false, error: (e as Error).message });

async function adminAudit(orgId: string, adminEmail: string, action: string, entityType: string, entityId: string, data?: unknown) {
  await db.insert(t.auditLog).values({ orgId, actorMemberId: null, action: `admin.${action}`, entityType, entityId, data: { by: adminEmail, ...(data as object) } });
}

async function orgOrThrow(orgId: string) {
  const [o] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!o) throw new Error("Organization not found");
  return o;
}

async function workersInOrg(orgId: string, ids: string[]) {
  if (!ids.length) return [];
  return db.select().from(t.workers).where(and(eq(t.workers.orgId, orgId), inArray(t.workers.id, ids)));
}

async function regionalInOrg(orgId: string, memberId: string) {
  const [m] = await db.select().from(t.members).where(and(eq(t.members.id, memberId), eq(t.members.orgId, orgId), eq(t.members.role, "regional")));
  if (!m) throw new Error("Group not found");
  return m;
}

/* ───────── Organizations ───────── */

/** Create a member invite (or link an existing account) and optionally email it. */
async function invite(org: { id: string; name: string }, inviterName: string, v: { name: string; email: string; phone?: string; role: "owner" | "regional" | "assistant" | "liquidator"; parentMemberId?: string | null }, send: boolean) {
  const email = v.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Valid email required");
  if (!v.name.trim()) throw new Error("Name required");
  const [ex] = await db.select().from(t.members).where(and(eq(t.members.orgId, org.id), eq(t.members.email, email)));
  if (ex && !ex.hidden) throw new Error("That email is already in this organization");
  if (ex?.hidden) await db.delete(t.members).where(eq(t.members.id, ex.id));
  const token = newToken();
  const [m] = await db
    .insert(t.members)
    .values({
      orgId: org.id,
      email,
      name: v.name.trim(),
      phone: normalizePhone(v.phone ?? ""),
      role: v.role,
      status: "invited",
      parentMemberId: v.role === "assistant" ? v.parentMemberId ?? null : null,
      inviteTokenHash: hashToken(token),
      notifyPrefs: v.role === "owner" ? { ...DEFAULT_OWNER_PREFS } : v.role === "liquidator" ? { checkin_approved: "email", clock_out: "email" } : { ...DEFAULT_RM_PREFS },
    })
    .returning();
  const [u] = await db.select().from(t.user).where(eq(t.user.email, email));
  if (u) await db.update(t.members).set({ userId: u.id, status: "active", joinedAt: new Date() }).where(eq(t.members.id, m.id));
  const link = appUrl(`/invite/${token}`);
  if (send) {
    await sendEmail(
      org.id,
      email,
      `You're invited to ${org.name} on SignSaleTrack`,
      `Hi ${m.name},\n\n${inviterName} invited you to join ${org.name} on SignSaleTrack as ${ROLE_LABEL[v.role]}.\n\n${u ? "Sign in with your existing account" : "Create your account (use this email address)"}: ${link}\n\n— SignSaleTrack`,
      "invite",
    );
  }
  return { member: m, link };
}

export async function createOrg(_: R | null, f: FormData): Promise<R> {
  try {
    const s = await superAdminAction();
    const name = String(f.get("name") || "").trim();
    const ownerName = String(f.get("ownerName") || "").trim();
    const ownerEmail = String(f.get("ownerEmail") || "").trim();
    if (!name) return { ok: false, error: "Organization name required" };
    const slug = await uniqueSlug(String(f.get("slug") || "") || name);
    const [org] = await db.insert(t.orgs).values({ name, slug, settings: DEFAULT_SETTINGS }).returning();
    let link: string | undefined;
    if (ownerEmail) {
      const r = await invite(org, s.user.name || "SignSaleTrack", { name: ownerName || ownerEmail, email: ownerEmail, role: "owner" }, f.get("send") === "on");
      link = r.link;
    }
    await adminAudit(org.id, s.user.email, "org.created", "org", org.id, { name, slug, ownerEmail });
    revalidatePath("/admin");
    return { ok: true, id: org.id, link };
  } catch (e) {
    return fail(e);
  }
}

export async function updateOrg(orgId: string, f: FormData): Promise<R> {
  try {
    const s = await superAdminAction();
    await orgOrThrow(orgId);
    const name = String(f.get("name") || "").trim();
    const slugIn = slugify(String(f.get("slug") || ""));
    if (!name) return { ok: false, error: "Name required" };
    const [taken] = await db.select({ id: t.orgs.id }).from(t.orgs).where(eq(t.orgs.slug, slugIn));
    if (taken && taken.id !== orgId) return { ok: false, error: "That link name is taken" };
    await db.update(t.orgs).set({ name, slug: slugIn }).where(eq(t.orgs.id, orgId));
    await adminAudit(orgId, s.user.email, "org.updated", "org", orgId, { name, slug: slugIn });
    revalidatePath(`/admin/orgs/${orgId}`);
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setOrgStatus(orgId: string, status: "active" | "suspended"): Promise<R> {
  try {
    const s = await superAdminAction();
    await orgOrThrow(orgId);
    await db.update(t.orgs).set({ status }).where(eq(t.orgs.id, orgId));
    await adminAudit(orgId, s.user.email, `org.${status}`, "org", orgId);
    revalidatePath(`/admin/orgs/${orgId}`);
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function inviteToOrg(orgId: string, _: R | null, f: FormData): Promise<R> {
  try {
    const s = await superAdminAction();
    const org = await orgOrThrow(orgId);
    const role = String(f.get("role")) as "owner" | "regional" | "assistant" | "liquidator";
    if (!["owner", "regional", "assistant", "liquidator"].includes(role)) return { ok: false, error: "Pick a role" };
    const parent = (f.get("parentMemberId") as string) || null;
    if (role === "assistant") {
      if (!parent) return { ok: false, error: "Pick the regional manager (group) for this team manager" };
      await regionalInOrg(orgId, parent);
    }
    const r = await invite(org, s.user.name || "SignSaleTrack", { name: String(f.get("name") || ""), email: String(f.get("email") || ""), phone: String(f.get("phone") || ""), role, parentMemberId: parent }, f.get("send") === "on");
    await adminAudit(orgId, s.user.email, "member.invited", "member", r.member.id, { email: r.member.email, role });
    revalidatePath(`/admin/orgs/${orgId}`);
    return { ok: true, link: r.link };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Groups (regional manager teams) ───────── */

export async function updateGroup(orgId: string, groupId: string, f: FormData): Promise<R> {
  try {
    const s = await superAdminAction();
    const m = await regionalInOrg(orgId, groupId);
    const prefs: NotifyPrefs = {};
    for (const e of ["checkin_submitted", "checkin_approved", "checkin_rejected", "clock_out", "no_show", "long_shift", "flagged"] as NotifyEvent[]) {
      prefs[e] = f.get(`alert_${e}`) === "on" ? "email" : "none";
    }
    await db
      .update(t.members)
      .set({ name: String(f.get("name") || m.name).trim(), phone: normalizePhone(String(f.get("phone") || "")), notifyPrefs: prefs })
      .where(eq(t.members.id, groupId));
    await adminAudit(orgId, s.user.email, "group.updated", "member", groupId);
    revalidatePath(`/admin/orgs/${orgId}/groups/${groupId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Enable/disable a group: disables the regional manager's (and assistants') access. Workers stay in the group. */
export async function setGroupEnabled(orgId: string, groupId: string, enabled: boolean): Promise<R> {
  try {
    const s = await superAdminAction();
    const m = await regionalInOrg(orgId, groupId);
    const assistants = await db.select().from(t.members).where(and(eq(t.members.parentMemberId, m.id), eq(t.members.role, "assistant")));
    for (const x of [m, ...assistants]) {
      await db.update(t.members).set({ status: enabled ? (x.userId ? "active" : "invited") : "disabled" }).where(eq(t.members.id, x.id));
    }
    await adminAudit(orgId, s.user.email, enabled ? "group.enabled" : "group.disabled", "member", groupId);
    revalidatePath(`/admin/orgs/${orgId}`);
    revalidatePath(`/admin/orgs/${orgId}/groups/${groupId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Route approvals for every worker in the group to one assistant (or back to the regional manager). */
export async function setGroupApprover(orgId: string, groupId: string, assistantId: string | null): Promise<R> {
  try {
    const s = await superAdminAction();
    await regionalInOrg(orgId, groupId);
    if (assistantId) {
      const [a] = await db.select().from(t.members).where(and(eq(t.members.id, assistantId), eq(t.members.parentMemberId, groupId), eq(t.members.role, "assistant")));
      if (!a) return { ok: false, error: "Pick one of this group's team managers" };
    }
    await db.update(t.workerManagers).set({ delegateMemberId: assistantId }).where(eq(t.workerManagers.memberId, groupId));
    await adminAudit(orgId, s.user.email, "group.approver", "member", groupId, { assistantId });
    revalidatePath(`/admin/orgs/${orgId}/groups/${groupId}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ───────── Bulk worker actions ───────── */

/**
 * Move or add workers to a group. mode "move" removes them from `fromGroup` (or from every group when
 * fromGroup is "all"/"unassigned") before adding to the target. Target "unassigned" just removes.
 */
export async function moveWorkers(orgId: string, workerIds: string[], target: string, mode: "move" | "add", fromGroup: string): Promise<R> {
  try {
    const s = await superAdminAction();
    const ws = await workersInOrg(orgId, workerIds);
    if (!ws.length) return { ok: false, error: "No workers selected" };
    const ids = ws.map((w) => w.id);
    if (target !== "unassigned") await regionalInOrg(orgId, target);
    if (mode === "move" || target === "unassigned") {
      const fromSpecific = fromGroup !== "all" && fromGroup !== "unassigned" && target !== "unassigned";
      await db
        .delete(t.workerManagers)
        .where(and(inArray(t.workerManagers.workerId, ids), fromSpecific ? eq(t.workerManagers.memberId, fromGroup) : undefined));
    }
    if (target !== "unassigned") {
      await db.insert(t.workerManagers).values(ids.map((workerId) => ({ workerId, memberId: target }))).onConflictDoNothing();
    }
    await adminAudit(orgId, s.user.email, "workers.moved", "worker", ids.length === 1 ? ids[0] : `${ids.length} workers`, { ids, target, mode, fromGroup });
    revalidatePath(`/admin/orgs/${orgId}`, "layout");
    return { ok: true, message: `${mode === "move" ? "Moved" : "Added"} ${ids.length} worker${ids.length === 1 ? "" : "s"}` };
  } catch (e) {
    return fail(e);
  }
}

export async function setWorkersStatus(orgId: string, workerIds: string[], status: "active" | "blocked"): Promise<R> {
  try {
    const s = await superAdminAction();
    const ws = await workersInOrg(orgId, workerIds);
    if (!ws.length) return { ok: false, error: "No workers selected" };
    await db.update(t.workers).set({ status }).where(inArray(t.workers.id, ws.map((w) => w.id)));
    await adminAudit(orgId, s.user.email, `workers.${status}`, "worker", `${ws.length} workers`, { ids: ws.map((w) => w.id) });
    revalidatePath(`/admin/orgs/${orgId}`, "layout");
    return { ok: true, message: `${status === "blocked" ? "Blocked" : "Unblocked"} ${ws.length} worker${ws.length === 1 ? "" : "s"}` };
  } catch (e) {
    return fail(e);
  }
}

/** Email fresh check-in links for every current/upcoming deal each selected worker is scheduled in. */
export async function emailWorkerLinks(orgId: string, workerIds: string[]): Promise<R> {
  try {
    const s = await superAdminAction();
    const ws = await workersInOrg(orgId, workerIds);
    if (!ws.length) return { ok: false, error: "No workers selected" };
    let emailed = 0, noEmail = 0, noShifts = 0, failed = 0;
    const since = isoDaysAgo(0);
    for (const w of ws) {
      if (!w.email) { noEmail++; continue; }
      if (w.status !== "active") continue;
      const deals = await db
        .selectDistinct({ dealId: t.deals.id })
        .from(t.slots)
        .innerJoin(t.dealStores, eq(t.dealStores.id, t.slots.dealStoreId))
        .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
        .where(and(eq(t.slots.workerId, w.id), eq(t.deals.orgId, orgId), eq(t.deals.status, "published"), gte(t.slots.date, since)));
      if (!deals.length) { noShifts++; continue; }
      for (const d of deals) {
        const r = await issueWorkerLink(orgId, w.id, d.dealId, { send: true });
        if (r.sent) emailed++;
        else failed++;
      }
    }
    await adminAudit(orgId, s.user.email, "workers.links_emailed", "worker", `${ws.length} workers`, { emailed, noEmail, noShifts, failed });
    const parts = [`${emailed} link${emailed === 1 ? "" : "s"} emailed`];
    if (noShifts) parts.push(`${noShifts} with no upcoming shifts`);
    if (noEmail) parts.push(`${noEmail} without an email`);
    if (failed) parts.push(`${failed} failed`);
    return { ok: true, message: parts.join(" · ") };
  } catch (e) {
    return fail(e);
  }
}

/** Revoke all active links (e.g. after blocking). */
export async function revokeWorkerLinks(orgId: string, workerIds: string[]): Promise<R> {
  try {
    const s = await superAdminAction();
    const ws = await workersInOrg(orgId, workerIds);
    await db.update(t.workerLinks).set({ revokedAt: new Date() }).where(and(inArray(t.workerLinks.workerId, ws.map((w) => w.id)), isNull(t.workerLinks.revokedAt)));
    await adminAudit(orgId, s.user.email, "workers.links_revoked", "worker", `${ws.length} workers`);
    return { ok: true, message: `Revoked links for ${ws.length} worker${ws.length === 1 ? "" : "s"}` };
  } catch (e) {
    return fail(e);
  }
}
