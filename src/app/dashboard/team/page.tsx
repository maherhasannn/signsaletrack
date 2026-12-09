import { and, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { Badge, PageHeader, ROLE_LABEL } from "@/components/ui";
import { formatPhone } from "@/lib/phone";
import { InviteForm, MemberActions, AliasForm, RemoveAlias } from "./client";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const ctx = await requireCtx(["owner", "regional"]);
  const isOwner = ctx.member.role === "owner";
  const all = await db.select().from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.hidden, false))).orderBy(t.members.name);
  const members = isOwner ? all.filter((m) => m.role !== "liquidator") : all.filter((m) => m.id === ctx.member.id || m.parentMemberId === ctx.member.id);
  const regionals = all.filter((m) => m.role === "regional");
  const companies = isOwner ? await db.select().from(t.liquidatorCompanies).where(eq(t.liquidatorCompanies.orgId, ctx.org.id)) : [];
  const aliases = isOwner
    ? await db.select({ id: t.repAliases.id, alias: t.repAliases.alias, memberId: t.repAliases.memberId }).from(t.repAliases).where(eq(t.repAliases.orgId, ctx.org.id)).orderBy(t.repAliases.alias)
    : [];
  const workerCounts = Object.fromEntries(
    (
      await db
        .select({ memberId: t.workerManagers.memberId, n: sql<number>`count(*)::int` })
        .from(t.workerManagers)
        .innerJoin(t.members, eq(t.members.id, t.workerManagers.memberId))
        .where(and(eq(t.members.orgId, ctx.org.id)))
        .groupBy(t.workerManagers.memberId)
    ).map((r) => [r.memberId, r.n]),
  );
  const byId = Object.fromEntries(all.map((m) => [m.id, m]));
  const owners = members.filter((m) => m.role === "owner");
  const rms = members.filter((m) => m.role === "regional");
  const orphanAssistants = members.filter((m) => m.role === "assistant" && !rms.some((r) => r.id === m.parentMemberId));

  const row = (m: (typeof all)[number], indent = false) => (
    <tr key={m.id} className={m.status === "disabled" ? "opacity-50" : ""}>
      <td className={indent ? "pl-10" : ""}>
        <div className="font-medium">{indent && <span className="mr-1 text-slate-300">└</span>}{m.name}</div>
        <div className="text-xs text-slate-500">{m.email}{m.phone ? ` · ${formatPhone(m.phone)}` : ""}</div>
      </td>
      <td>{ROLE_LABEL[m.role]}</td>
      <td>
        {m.status === "active" ? <Badge color="green">Active</Badge> : m.status === "invited" ? <Badge color="yellow">Invited</Badge> : <Badge>Disabled</Badge>}
      </td>
      <td className="text-xs text-slate-600">
        {m.role === "regional" && <>{workerCounts[m.id] ?? 0} workers · aliases: {aliases.filter((a) => a.memberId === m.id).map((a) => a.alias).join(", ") || "—"}</>}
        {m.role === "assistant" && m.parentMemberId && <>Reports to {byId[m.parentMemberId]?.name}</>}
      </td>
      <td className="text-right">
        {m.id !== ctx.member.id && (m.role !== "owner" || isOwner) && (
          <MemberActions id={m.id} status={m.status} />
        )}
      </td>
    </tr>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Team" subtitle={isOwner ? "Org chart, invites and REP aliases." : "Your assistant managers. The owner can see everyone you add."} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <table className="table">
            <thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Details</th><th></th></tr></thead>
            <tbody>
              {owners.map((m) => row(m))}
              {rms.map((rm) => [row(rm), ...members.filter((a) => a.role === "assistant" && a.parentMemberId === rm.id).map((a) => row(a, true))])}
              {orphanAssistants.map((a) => row(a, true))}
              {!isOwner && members.filter((m) => m.role === "assistant").map((a) => row(a, true))}
            </tbody>
          </table>
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">{isOwner ? "Invite someone" : "Add an assistant manager"}</h2>
          <InviteForm
            isOwner={isOwner}
            regionals={regionals.map((r) => ({ id: r.id, name: r.name }))}
            companies={companies.map((c) => ({ id: c.id, name: `${c.code} — ${c.name}` }))}
          />
        </div>
      </div>

      {isOwner && (
        <section className="card p-4">
          <h2 className="font-semibold">REP aliases</h2>
          <p className="mb-3 text-sm text-slate-500">Map the values in the spreadsheet&apos;s REP column (e.g. <code>DP</code>, <code>LUKE</code>, <code>P DUNK</code>) to a manager. Several aliases can point to the same person.</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {aliases.map((a) => (
              <span key={a.id} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 text-sm">
                <b>{a.alias}</b> → {byId[a.memberId]?.name}
                <RemoveAlias id={a.id} />
              </span>
            ))}
            {!aliases.length && <span className="text-sm text-slate-400">No aliases yet.</span>}
          </div>
          <AliasForm managers={all.filter((m) => m.role === "regional" || m.role === "assistant" || m.role === "owner").map((m) => ({ id: m.id, name: `${m.name} (${ROLE_LABEL[m.role]})` }))} />
        </section>
      )}
    </div>
  );
}
