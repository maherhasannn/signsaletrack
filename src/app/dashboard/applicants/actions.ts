"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit } from "@/lib/session";
import { attachWorkerToManager, managerOf } from "@/lib/workers";

export async function decideApplicant(workerId: string, approve: boolean, managerId?: string) {
  const ctx = await actionCtx(["owner", "regional", "assistant"]);
  const [w] = await db.select().from(t.workers).where(and(eq(t.workers.id, workerId), eq(t.workers.orgId, ctx.org.id), eq(t.workers.status, "pending")));
  if (!w) return { ok: false, error: "Applicant not found" };
  if (approve) {
    const mgr = ctx.member.role === "owner" ? managerId || w.requestedManagerMemberId : managerOf(ctx);
    await db.update(t.workers).set({ status: "active", createdByMemberId: ctx.member.id }).where(eq(t.workers.id, workerId));
    await attachWorkerToManager(workerId, mgr ?? null);
  } else {
    await db.delete(t.workers).where(eq(t.workers.id, workerId));
  }
  await audit(ctx, ctx.org.id, approve ? "applicant.approved" : "applicant.declined", "worker", workerId);
  revalidatePath("/dashboard/applicants");
  return { ok: true };
}
