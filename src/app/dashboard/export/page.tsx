import { and, desc, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { isoDaysAgo } from "@/lib/time";

export const metadata = { title: "Export hours" };

export default async function ExportPage({ searchParams }: PageProps<"/dashboard/export">) {
  const ctx = await requireCtx(["owner", "regional", "assistant"]);
  const sp = await searchParams;
  const deals = await db.select({ id: t.deals.id, name: t.deals.name, startDate: t.deals.startDate, endDate: t.deals.endDate }).from(t.deals).where(and(eq(t.deals.orgId, ctx.org.id), inArray(t.deals.status, ["published", "archived"]))).orderBy(desc(t.deals.startDate)).limit(200);
  const selDeal = deals.find((d) => d.id === sp.deal);
  const today = isoDaysAgo(0);
  const weekAgo = isoDaysAgo(6);
  const isOwner = ctx.member.role === "owner";
  const managers = isOwner ? await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "regional"))) : [];
  const companies = await db.select().from(t.liquidatorCompanies).where(eq(t.liquidatorCompanies.orgId, ctx.org.id));
  return (
    <div className="max-w-2xl">
      <PageHeader title="Export billable hours" subtitle="Excel file with one row per store per day, plus summary tabs by manager and by liquidator. Includes only data you can see." />
      <form action="/api/export" method="get" className="card grid gap-4 p-6 md:grid-cols-2">
        <div><label className="label">From</label><input type="date" name="from" required defaultValue={selDeal?.startDate ?? weekAgo} className="input" /></div>
        <div><label className="label">To</label><input type="date" name="to" required defaultValue={selDeal?.endDate ?? today} className="input" /></div>
        <div className="md:col-span-2">
          <label className="label">Deal</label>
          <select name="deal" defaultValue={selDeal?.id ?? ""} className="input">
            <option value="">All deals</option>
            {deals.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.startDate} → {d.endDate})</option>)}
          </select>
        </div>
        {isOwner && (
          <div>
            <label className="label">Manager</label>
            <select name="rep" className="input"><option value="">All managers</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          </div>
        )}
        <div>
          <label className="label">Liquidator company</label>
          <select name="company" className="input"><option value="">All</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</select>
        </div>
        <div className="md:col-span-2"><button className="btn-primary">Download Excel</button></div>
      </form>
    </div>
  );
}
