"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";
import { newToken, hashToken } from "@/lib/tokens";
import { normalizePhone } from "@/lib/phone";
import { sendEmail, appUrl } from "@/lib/notify";
import { DEFAULT_RM_PREFS, DEFAULT_OWNER_PREFS } from "@/lib/defaults";
import { ROLE_LABEL } from "@/components/ui";

type Result = { ok: boolean; error?: string; link?: string };

async function issueInvite(memberId: string) {
  const token = newToken();
  await db.update(t.members).set({ inviteTokenHash: hashToken(token) }).where(eq(t.members.id, memberId));
  return appUrl(`/invite/${token}`);
}

async function loadEditable(memberId: string) {
  const ctx = await actionCtx(["owner", "regional"]);
  const [m] = await db.select().from(t.members).where(and(eq(t.members.id, memberId), eq(t.members.orgId, ctx.org.id)));
  if (!m) throw new Error("Member not found");
  if (ctx.member.role === "regional" && !(m.role === "assistant" && m.parentMemberId === ctx.member.id)) throw new Error("Not allowed");
  return { ctx, m };
}

export async function inviteMember(_: Result | null, form: FormData): Promise<Result> {
  try {
    const ctx = await actionCtx(["owner", "regional"]);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const name = String(form.get("name") || "").trim();
    let role = String(form.get("role") || "") as "owner" | "regional" | "assistant" | "liquidator";
    let parentMemberId = (form.get("parentMemberId") as string) || null;
    const liquidatorCompanyId = (form.get("liquidatorCompanyId") as string) || null;
    const phone = normalizePhone(String(form.get("phone") || ""));
    const sendNow = form.get("send") === "on";
    if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Valid email required" };
    if (!name) return { ok: false, error: "Name required" };
    if (ctx.member.role === "regional") {
      role = "assistant";
      parentMemberId = ctx.member.id;
    }
    if (!["owner", "regional", "assistant", "liquidator"].includes(role)) return { ok: false, error: "Pick a role" };
    if (role === "assistant" && !parentMemberId) return { ok: false, error: "Pick the regional manager this assistant reports to" };

    const existing = await db.select().from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.email, email)));
    if (existing.length) return { ok: false, error: "That email is already in the organization" };

    const [m] = await db
      .insert(t.members)
      .values({
        orgId: ctx.org.id,
        email,
        name,
        phone,
        role,
        status: "invited",
        parentMemberId: role === "assistant" ? parentMemberId : null,
        liquidatorCompanyId: role === "liquidator" ? liquidatorCompanyId : null,
        invitedByMemberId: ctx.member.id,
        notifyPrefs: role === "liquidator" ? { checkin_approved: "email", clock_out: "email" } : role === "owner" ? { ...DEFAULT_OWNER_PREFS } : { ...DEFAULT_RM_PREFS },
      })
      .returning();
    // If this person already has an account (e.g. re-invited), link immediately.
    const [u] = await db.select().from(t.user).where(eq(t.user.email, email));
    if (u) await db.update(t.members).set({ userId: u.id, status: "active", joinedAt: new Date() }).where(eq(t.members.id, m.id));
    const link = await issueInvite(m.id);
    if (sendNow) await sendInviteEmail(ctx.org.id, ctx.org.name, ctx.member.name, m.email, m.name, m.role, link);
    await audit(ctx, ctx.org.id, "member.invited", "member", m.id, { email, role });
    revalidatePath("/dashboard/team");
    revalidatePath("/dashboard/liquidators");
    return { ok: true, link };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function sendInviteEmail(orgId: string, orgName: string, inviter: string, email: string, name: string, role: string, link: string) {
  await sendEmail(
    orgId,
    email,
    `You're invited to ${orgName} on SignSaleTrack`,
    `Hi ${name},\n\n${inviter} invited you to join ${orgName} on SignSaleTrack as ${ROLE_LABEL[role] ?? role}.\n\nCreate your account (use this email address): ${link}\n\n— SignSaleTrack`,
    "invite",
  );
}

export async function resendInvite(memberId: string): Promise<Result> {
  try {
    const { ctx, m } = await loadEditable(memberId);
    const link = await issueInvite(m.id);
    await sendInviteEmail(ctx.org.id, ctx.org.name, ctx.member.name, m.email, m.name, m.role, link);
    return { ok: true, link };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function copyInviteLink(memberId: string): Promise<Result> {
  try {
    const { m } = await loadEditable(memberId);
    return { ok: true, link: await issueInvite(m.id) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setMemberStatus(memberId: string, status: "active" | "disabled"): Promise<Result> {
  try {
    const { ctx, m } = await loadEditable(memberId);
    if (m.id === ctx.member.id) return { ok: false, error: "You can't disable yourself" };
    const next = status === "active" && !m.userId ? "invited" : status;
    await db.update(t.members).set({ status: next }).where(eq(t.members.id, m.id));
    await audit(ctx, ctx.org.id, `member.${status}`, "member", m.id);
    revalidatePath("/dashboard/team");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateMember(memberId: string, form: FormData): Promise<Result> {
  try {
    const { ctx, m } = await loadEditable(memberId);
    const patch: Partial<typeof t.members.$inferInsert> = {
      name: String(form.get("name") || m.name).trim(),
      phone: normalizePhone(String(form.get("phone") || "")),
    };
    if (ctx.member.role === "owner") {
      const role = form.get("role") as typeof m.role | null;
      if (role && m.id !== ctx.member.id) patch.role = role;
      const parent = form.get("parentMemberId") as string | null;
      if (parent !== null) patch.parentMemberId = parent || null;
      const comp = form.get("liquidatorCompanyId") as string | null;
      if (comp !== null) patch.liquidatorCompanyId = comp || null;
    }
    await db.update(t.members).set(patch).where(eq(t.members.id, m.id));
    revalidatePath("/dashboard/team");
    revalidatePath("/dashboard/liquidators");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───── REP aliases (owner) ───── */

export async function addAlias(form: FormData): Promise<Result> {
  try {
    const ctx = await actionCtx(["owner"]);
    const alias = String(form.get("alias") || "").trim().toUpperCase();
    const memberId = String(form.get("memberId") || "");
    if (!alias || !memberId) return { ok: false, error: "Alias and manager required" };
    await db
      .insert(t.repAliases)
      .values({ orgId: ctx.org.id, alias, memberId })
      .onConflictDoUpdate({ target: [t.repAliases.orgId, t.repAliases.alias], set: { memberId } });
    await audit(ctx, ctx.org.id, "alias.set", "rep_alias", alias, { memberId });
    revalidatePath("/dashboard/team");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function removeAlias(id: string): Promise<Result> {
  const ctx = await actionCtx(["owner"]);
  await db.delete(t.repAliases).where(and(eq(t.repAliases.id, id), eq(t.repAliases.orgId, ctx.org.id)));
  revalidatePath("/dashboard/team");
  return { ok: true };
}
