import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { adminWorkers, groupStats } from "@/lib/admin";
import { Badge, PageHeader, Stat } from "@/components/ui";
import { fmtHours, isoDaysAgo } from "@/lib/time";
import { EVENT_LABELS } from "@/lib/notify";
import { WorkerTable } from "../../../../worker-table";
import { GroupSettings } from "./client";

export const metadata = { title: "Group" };
export const dynamic = "force-dynamic";

export default async function GroupPage({ params, searchParams }: PageProps<"/admin/orgs/[id]/groups/[groupId]">) {
  const { id, groupId } = await params;
  const sp = await searchParams;
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, id));
  if (!org) notFound();
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const groups = await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(and(eq(t.members.orgId, org.id), eq(t.members.role, "regional"), eq(t.members.hidden, false))).orderBy(t.members.name);
  const unassigned = groupId === "unassigned";
  const stats = unassigned ? null : (await groupStats(org.id, org.settings.noShowMinutes)).find((g) => g.id === groupId);
  if (!unassigned && !stats) notFound();
  const { rows, total } = await adminWorkers(org.id, groupId, q, page);
  const rate = stats?.assigned30 ? Math.round((100 * stats.noshow30) / stats.assigned30) : null;
  const delegates = stats?.delegate_counts ?? [];
  const mostCommon = delegates.slice().sort((a, b) => b.n - a.n)[0];
  const mixed = delegates.length > 1;

  return (
    <div className="space-y-6">
      <div className="text-sm"><Link href={`/admin/orgs/${org.id}`} className="text-slate-500 hover:underline">← {org.name}</Link></div>
      <PageHeader
        title={unassigned ? "Unassigned workers" : stats!.name}
        subtitle={unassigned ? "Workers not in any regional manager's group. Select them to assign." : <>{stats!.email} · group in {org.name} {stats!.status === "disabled" && <Badge>Disabled</Badge>}</>}
      />
      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Workers" value={stats.workers} />
          <Stat label="On post now" value={stats.on_post} tone="text-emerald-700" />
          <Stat label="Approved hrs (7d)" value={fmtHours(stats.hours7)} />
          <Stat label="Shifts (30d)" value={stats.assigned30} />
          <Stat label="No-show rate (30d)" value={rate == null ? "—" : `${rate}%`} tone={rate != null && rate >= 15 ? "text-red-600" : undefined} />
        </div>
      )}
      <div className={stats ? "grid gap-6 lg:grid-cols-4" : ""}>
        <div className={stats ? "lg:col-span-3" : ""}>
          <WorkerTable orgId={org.id} rows={rows} total={total} group={groupId} groups={groups} page={page} perPage={100} q={q} today={isoDaysAgo(0)} monthAgo={isoDaysAgo(29)} />
        </div>
        {stats && (
          <div className="card h-fit p-4">
            <h2 className="mb-3 font-semibold">Group settings</h2>
            <GroupSettings
              orgId={org.id}
              groupId={stats.id}
              name={stats.name}
              phone={stats.phone ?? ""}
              status={stats.status}
              prefs={stats.notify_prefs ?? {}}
              events={Object.entries(EVENT_LABELS).map(([key, label]) => ({ key, label }))}
              assistants={(stats.assistants ?? []).filter((a) => a.status !== "disabled").map((a) => ({ id: a.id, name: a.name }))}
              approver={mixed ? "__mixed" : mostCommon?.delegate ?? ""}
            />
          </div>
        )}
      </div>
    </div>
  );
}
