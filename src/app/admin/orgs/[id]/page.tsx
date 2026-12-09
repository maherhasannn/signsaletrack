import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { groupStats, unassignedCount } from "@/lib/admin";
import { Badge, PageHeader, ROLE_LABEL } from "@/components/ui";
import { fmtHours } from "@/lib/time";
import { appUrl } from "@/lib/notify";
import { EnterOrgButton, OrgControls, OrgInviteForm } from "../../client";
import { CopyBox } from "../../../dashboard/team/client";

export const metadata = { title: "Organization" };
export const dynamic = "force-dynamic";

export default async function OrgPage({ params }: PageProps<"/admin/orgs/[id]">) {
  const { id } = await params;
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, id));
  if (!org) notFound();
  const [groups, unassigned, people] = await Promise.all([
    groupStats(org.id, org.settings.noShowMinutes),
    unassignedCount(org.id),
    db.select().from(t.members).where(and(eq(t.members.orgId, org.id), eq(t.members.hidden, false), inArray(t.members.role, ["owner", "liquidator"]))).orderBy(t.members.role, t.members.name),
  ]);
  const totalWorkers = groups.reduce((n, g) => n + g.workers, 0);

  return (
    <div className="space-y-6">
      <div className="text-sm"><Link href="/admin" className="text-slate-500 hover:underline">← Organizations</Link></div>
      <PageHeader
        title={org.name}
        subtitle={<>/{org.slug} · created {org.createdAt.toLocaleDateString()} {org.status === "suspended" && <Badge color="red">Suspended</Badge>}</>}
        actions={
          <>
            <Link href={`/admin/orgs/${org.id}/workers`} className="btn-secondary">All workers</Link>
            <EnterOrgButton orgId={org.id} label="Open dashboard as owner" />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Groups <span className="text-sm font-normal text-slate-500">· regional manager teams</span></h2>
            <span className="text-xs text-slate-500">{totalWorkers} worker memberships · {unassigned} unassigned</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {groups.map((g) => {
              const rate = g.assigned30 ? Math.round((100 * g.noshow30) / g.assigned30) : null;
              return (
                <Link key={g.id} href={`/admin/orgs/${org.id}/groups/${g.id}`} className={`card block p-4 transition hover:shadow-md ${g.status === "disabled" ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{g.name}</div>
                      <div className="text-xs text-slate-500">{g.email}</div>
                    </div>
                    {g.status === "disabled" ? <Badge>Disabled</Badge> : g.status === "invited" ? <Badge color="yellow">Invited</Badge> : <Badge color="green">Active</Badge>}
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                    <div><div className="text-lg font-semibold">{g.workers}</div><div className="text-[11px] text-slate-500">workers</div></div>
                    <div><div className="text-lg font-semibold text-emerald-700">{g.on_post}</div><div className="text-[11px] text-slate-500">on post</div></div>
                    <div><div className="text-lg font-semibold">{fmtHours(g.hours7)}</div><div className="text-[11px] text-slate-500">hrs 7d</div></div>
                    <div><div className={`text-lg font-semibold ${rate != null && rate >= 15 ? "text-red-600" : ""}`}>{rate == null ? "—" : `${rate}%`}</div><div className="text-[11px] text-slate-500">no-show 30d</div></div>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">{g.assistants?.length ? `Assistants: ${g.assistants.map((a) => a.name).join(", ")}` : "No assistants"}</div>
                </Link>
              );
            })}
            <Link href={`/admin/orgs/${org.id}/groups/unassigned`} className="card block border-dashed p-4 transition hover:shadow-md">
              <div className="font-semibold">Unassigned workers</div>
              <div className="text-xs text-slate-500">Not in any regional manager&apos;s group</div>
              <div className="mt-3 text-lg font-semibold">{unassigned}</div>
            </Link>
          </div>
          {!groups.length && <p className="text-sm text-slate-500">No groups yet. Invite a regional manager to create the first group.</p>}

          <h2 className="pt-4 font-semibold">Owners &amp; liquidator contacts</h2>
          <div className="card overflow-hidden">
            <table className="table">
              <tbody>
                {people.map((m) => (
                  <tr key={m.id}>
                    <td><div className="font-medium">{m.name}</div><div className="text-xs text-slate-500">{m.email}</div></td>
                    <td className="text-sm">{ROLE_LABEL[m.role]}</td>
                    <td>{m.status === "active" ? <Badge color="green">Active</Badge> : m.status === "invited" ? <Badge color="yellow">Invited</Badge> : <Badge>Disabled</Badge>}</td>
                  </tr>
                ))}
                {!people.length && <tr><td className="text-sm text-slate-500">None</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-4"><h2 className="mb-3 font-semibold">Settings</h2><OrgControls orgId={org.id} name={org.name} slug={org.slug} status={org.status} /></div>
          <div className="card p-4"><h2 className="mb-3 font-semibold">Invite to {org.name}</h2><OrgInviteForm orgId={org.id} groups={groups.map((g) => ({ id: g.id, name: g.name }))} /></div>
          <div className="card p-4"><CopyBox text={appUrl(`/join/${org.slug}`)} label="Public application link:" /></div>
        </div>
      </div>
    </div>
  );
}
