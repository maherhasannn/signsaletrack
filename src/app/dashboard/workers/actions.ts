"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { actionCtx, audit, type Ctx } from "@/lib/session";
import { workerScope } from "@/lib/scope";
import { managerOf, upsertWorker } from "@/lib/workers";
import { normalizePhone } from "@/lib/phone";

type R = { ok: boolean; error?: string; id?: string };

async function scopedWorker(ctx: Ctx, id: string) {
  const scope = workerScope(ctx);
  if (!scope) throw new Error("Not allowed");
  const [w] = await db.select().from(t.workers).where(and(eq(t.workers.id, id), scope));
  if (!w) throw new Error("Worker not found");
  return w;
}

export async function addWorker(_: R | null, f: FormData): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    let mgr = managerOf(ctx);
    if (ctx.member.role === "owner") mgr = (f.get("managerId") as string) || null;
    const id = await upsertWorker(
      ctx,
      {
        name: String(f.get("name") || ""),
        phone: String(f.get("phone") || ""),
        email: String(f.get("email") || ""),
        city: String(f.get("city") || ""),
        state: String(f.get("state") || ""),
        language: String(f.get("language") || "en"),
        country: String(f.get("country") || "US"),
      },
      mgr,
    );
    await audit(ctx, ctx.org.id, "worker.added", "worker", id);
    revalidatePath("/dashboard/workers");
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateWorker(id: string, f: FormData): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional", "assistant"]);
    const w = await scopedWorker(ctx, id);
    const country = String(f.get("country") || w.country || "US");
    const phone = normalizePhone(String(f.get("phone") || ""), country);
    const email = String(f.get("email") || "").trim().toLowerCase() || null;
    if (!phone && !email) return { ok: false, error: "Mobile or email required" };
    await db
      .update(t.workers)
      .set({
        name: String(f.get("name") || w.name).trim(),
        phone,
        email,
        city: String(f.get("city") || "").trim() || null,
        state: String(f.get("state") || "").trim().toUpperCase() || null,
        country,
        language: f.get("language") === "es" ? "es" : "en",
        status: (f.get("status") as "active" | "blocked") || w.status,
        notes: String(f.get("notes") || "").trim() || null,
      })
      .where(eq(t.workers.id, id));
    await audit(ctx, ctx.org.id, "worker.updated", "worker", id);
    revalidatePath(`/dashboard/workers/${id}`);
    revalidatePath("/dashboard/workers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** RM (or owner): route this worker's approvals to one of the RM's assistants. */
export async function setWorkerDelegate(workerId: string, managerId: string, delegateId: string | null): Promise<R> {
  try {
    const ctx = await actionCtx(["owner", "regional"]);
    if (ctx.member.role === "regional" && managerId !== ctx.member.id) throw new Error("Not allowed");
    await scopedWorker(ctx, workerId);
    if (delegateId) {
      const [a] = await db.select().from(t.members).where(and(eq(t.members.id, delegateId), eq(t.members.role, "assistant"), eq(t.members.parentMemberId, managerId)));
      if (!a) throw new Error("Pick one of this manager's team managers");
    }
    await db
      .update(t.workerManagers)
      .set({ delegateMemberId: delegateId })
      .where(and(eq(t.workerManagers.workerId, workerId), eq(t.workerManagers.memberId, managerId)));
    await audit(ctx, ctx.org.id, "worker.delegate", "worker", workerId, { managerId, delegateId });
    revalidatePath(`/dashboard/workers/${workerId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
