import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { workerScope } from "@/lib/scope";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { formatPhone } from "@/lib/phone";
import { AddWorkerForm } from "./client";

export const metadata = { title: "Workers" };

export default async function WorkersPage({ searchParams }: PageProps<"/dashboard/workers">) {
  const ctx = await requireCtx(["owner", "regional", "assistant"]);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const scope = workerScope(ctx)!;
  const term = `%${q}%`;
  const where = and(scope, eq(t.workers.status, sp.status === "blocked" ? "blocked" : "active"), q ? or(ilike(t.workers.name, term), ilike(t.workers.phone, term), ilike(t.workers.email, term), ilike(t.workers.city, term), ilike(t.workers.state, term)) : undefined);
  const PER = 50;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.workers).where(where);
  const workers = await db
    .select({
      w: t.workers,
      firstStore: sql<string | null>`(select s.brand || ' #' || s.store_number || ' ' || s.city || ', ' || s.state from stores s where s.id = "workers"."first_shift_store_id")`,
      shifts: sql<number>`(select count(*)::int from attendance a where a.worker_id = "workers"."id")`,
      managers: sql<string | null>`(select string_agg(m.name, ', ') from worker_managers wm join members m on m.id = wm.member_id where wm.worker_id = "workers"."id")`,
    })
    .from(t.workers)
    .where(where)
    .orderBy(desc(t.workers.createdAt))
    .limit(PER)
    .offset((page - 1) * PER);
  const regionals = ctx.member.role === "owner" ? await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "regional"))) : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Workers" subtitle={ctx.member.role === "owner" ? `All ${n} workers in the organization.` : `${n} workers in your database.`} />
      <div className="grid gap-6 lg:grid-cols-4">
        <div className="space-y-3 lg:col-span-3">
          <form className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="Search name, phone, email, city, state…" className="input" />
            <select name="status" defaultValue={typeof sp.status === "string" ? sp.status : "active"} className="input w-36"><option value="active">Active</option><option value="blocked">Blocked</option></select>
            <button className="btn-secondary">Search</button>
          </form>
          {workers.length === 0 ? (
            <Empty>No workers found.</Empty>
          ) : (
            <div className="card overflow-x-auto">
              <table className="table">
                <thead><tr><th>Name</th><th>Contact</th><th>City / State</th><th>First shift</th><th>Shifts</th>{ctx.member.role === "owner" && <th>Managers</th>}</tr></thead>
                <tbody>
                  {workers.map(({ w, firstStore, shifts, managers }) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td><Link href={`/dashboard/workers/${w.id}`} className="font-medium text-brand-700 hover:underline">{w.name}</Link> {w.source === "self" && <Badge color="blue">applied</Badge>} {w.language === "es" && <Badge>ES</Badge>}</td>
                      <td className="text-xs">{formatPhone(w.phone)}<div className="text-slate-500">{w.email}</div></td>
                      <td className="text-sm">{[w.city, w.state].filter(Boolean).join(", ") || "—"}</td>
                      <td className="text-xs">{firstStore ?? "—"}</td>
                      <td>{shifts}</td>
                      {ctx.member.role === "owner" && <td className="text-xs">{managers ?? "—"}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {n > PER && (
            <div className="flex justify-between text-sm">
              {page > 1 ? <Link href={`?q=${encodeURIComponent(q)}&page=${page - 1}`} className="btn-secondary">← Prev</Link> : <span />}
              <span className="text-slate-500">Page {page} of {Math.ceil(n / PER)}</span>
              {page * PER < n ? <Link href={`?q=${encodeURIComponent(q)}&page=${page + 1}`} className="btn-secondary">Next →</Link> : <span />}
            </div>
          )}
        </div>
        <div className="card h-fit p-4">
          <h2 className="mb-3 font-semibold">Add worker</h2>
          <AddWorkerForm regionals={regionals} />
        </div>
      </div>
    </div>
  );
}
