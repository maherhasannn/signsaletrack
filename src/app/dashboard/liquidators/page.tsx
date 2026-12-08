import Link from "next/link";
import { and, eq, sql, desc } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { Badge, PageHeader } from "@/components/ui";
import { InviteForm, MemberActions } from "../team/client";
import { addCompany } from "./actions";

export const metadata = { title: "Liquidators" };

export default async function LiquidatorsPage() {
  const ctx = await requireCtx(["owner"]);
  const companies = await db.select().from(t.liquidatorCompanies).where(eq(t.liquidatorCompanies.orgId, ctx.org.id)).orderBy(t.liquidatorCompanies.code);
  const contacts = await db
    .select({
      m: t.members,
      stores: sql<number>`(select count(*)::int from deal_stores ds join deals d on d.id = ds.deal_id where ds.liquidator_member_id = "members"."id" and d.status = 'published')`,
    })
    .from(t.members)
    .where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "liquidator")))
    .orderBy(t.members.name);
  const assignments = await db
    .select({
      memberId: t.dealStores.liquidatorMemberId,
      dealId: t.deals.id,
      dealName: t.deals.name,
      storeNumber: t.stores.storeNumber,
      city: t.stores.city,
      state: t.stores.state,
    })
    .from(t.dealStores)
    .innerJoin(t.deals, eq(t.deals.id, t.dealStores.dealId))
    .innerJoin(t.stores, eq(t.stores.id, t.dealStores.storeId))
    .where(and(eq(t.deals.orgId, ctx.org.id), eq(t.deals.status, "published"), sql`${t.dealStores.liquidatorMemberId} is not null`))
    .orderBy(desc(t.deals.startDate));
  const compName = Object.fromEntries(companies.map((c) => [c.id, c.code]));

  return (
    <div className="space-y-8">
      <PageHeader title="Liquidators" subtitle="View-only contacts. Each contact sees only the stores assigned to them (assign per store on each deal's page), for the last 14 days." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {contacts.length === 0 && <div className="card p-6 text-sm text-slate-500">No liquidator contacts yet. Invite one, or create them from the consultant columns when you import a deal.</div>}
          {contacts.map(({ m, stores }) => (
            <div key={m.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{m.name} {m.liquidatorCompanyId && <Badge color="purple">{compName[m.liquidatorCompanyId]}</Badge>}</div>
                  <div className="text-xs text-slate-500">{m.email}</div>
                  <div className="mt-1 text-xs">{m.status === "active" ? <Badge color="green">Active</Badge> : m.status === "invited" ? <Badge color="yellow">Not signed up yet</Badge> : <Badge>Disabled</Badge>} <span className="ml-2 text-slate-500">{stores} assigned stores</span></div>
                </div>
                <MemberActions id={m.id} status={m.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {assignments.filter((a) => a.memberId === m.id).slice(0, 40).map((a, i) => (
                  <Link key={i} href={`/dashboard/deals/${a.dealId}`} className="rounded bg-slate-100 px-2 py-0.5 text-xs hover:bg-slate-200">
                    {a.dealName}: #{a.storeNumber} {a.city}, {a.state}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-6">
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Companies</h2>
            <ul className="mb-3 space-y-1 text-sm">
              {companies.map((c) => <li key={c.id}><b>{c.code}</b> — {c.name}</li>)}
              {!companies.length && <li className="text-slate-400">None yet</li>}
            </ul>
            <form action={async (f) => { "use server"; await addCompany(f); }} className="flex gap-2">
              <input name="code" placeholder="GA" required className="input w-20 uppercase" />
              <input name="name" placeholder="Great American" className="input" />
              <button className="btn-secondary">Save</button>
            </form>
          </div>
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Invite liquidator contact</h2>
            <LiquidatorInvite companies={companies.map((c) => ({ id: c.id, name: `${c.code} — ${c.name}` }))} />
          </div>
        </div>
      </div>
    </div>
  );
}

function LiquidatorInvite({ companies }: { companies: { id: string; name: string }[] }) {
  return <InviteForm isOwner regionals={[]} companies={companies} defaultRole="liquidator" />;
}
