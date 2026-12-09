import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { adminWorkers } from "@/lib/admin";
import { PageHeader } from "@/components/ui";
import { isoDaysAgo } from "@/lib/time";
import { WorkerTable } from "../../../worker-table";

export const metadata = { title: "Workers" };
export const dynamic = "force-dynamic";

export default async function OrgWorkersPage({ params, searchParams }: PageProps<"/admin/orgs/[id]/workers">) {
  const { id } = await params;
  const sp = await searchParams;
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, id));
  if (!org) notFound();
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const groups = await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(and(eq(t.members.orgId, org.id), eq(t.members.role, "regional"), eq(t.members.hidden, false))).orderBy(t.members.name);
  const { rows, total } = await adminWorkers(org.id, "all", q, page);
  return (
    <div className="space-y-4">
      <div className="text-sm"><Link href={`/admin/orgs/${org.id}`} className="text-slate-500 hover:underline">← {org.name}</Link></div>
      <PageHeader title={`All workers · ${org.name}`} subtitle={`${total} workers across every group (excludes pending applicants).`} />
      <WorkerTable orgId={org.id} rows={rows} total={total} group="all" groups={groups} page={page} perPage={100} q={q} today={isoDaysAgo(0)} monthAgo={isoDaysAgo(29)} />
    </div>
  );
}
