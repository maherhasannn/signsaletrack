import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { PageHeader, ROLE_LABEL } from "@/components/ui";
import type { Draft } from "@/lib/import/types";
import { loadLookups } from "@/lib/import/publish";
import { liveLocks, newRowFirstDate } from "@/lib/import/live-edit";
import { DraftEditor } from "./editor";

export const metadata = { title: "Review import" };

export default async function ImportPage({ params }: PageProps<"/dashboard/deals/[id]/import">) {
  const { id } = await params;
  const ctx = await requireCtx(["owner"]);
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, id), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) notFound();
  if (!deal.draft) redirect(`/dashboard/deals/${id}`);
  const live = deal.status !== "draft";
  const draft = deal.draft as Draft;
  const lk = await loadLookups(ctx.org.id);
  const managers = await db
    .select({ id: t.members.id, name: t.members.name, role: t.members.role })
    .from(t.members)
    .where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.hidden, false), inArray(t.members.role, ["owner", "regional", "assistant"]), inArray(t.members.status, ["active", "invited"])))
    .orderBy(t.members.name);
  const contacts = await db
    .select({ id: t.members.id, name: t.members.name, email: t.members.email, companyCode: t.liquidatorCompanies.code })
    .from(t.members)
    .leftJoin(t.liquidatorCompanies, eq(t.liquidatorCompanies.id, t.members.liquidatorCompanyId))
    .where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "liquidator")))
    .orderBy(t.members.name);
  const companyList = await db
    .select({ code: t.liquidatorCompanies.code, name: t.liquidatorCompanies.name })
    .from(t.liquidatorCompanies)
    .where(eq(t.liquidatorCompanies.orgId, ctx.org.id))
    .orderBy(t.liquidatorCompanies.code);

  const lockInfo = live ? await liveLocks(deal.id, draft.dates) : { locks: {}, todays: {}, workedDates: [] };

  return (
    <div>
      <Link href="/dashboard/deals" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-brand-700">← All deals</Link>
      {live ? (
        <PageHeader
          title={`Edit live deal: ${deal.name}`}
          subtitle={<>Changes are saved as you go but only go live when you click <b>Apply changes</b>. Days that have started or have check-ins are locked 🔒. If a change removes or moves a shift with a walker assigned, you&apos;ll be asked before they&apos;re unassigned.</>}
        />
      ) : (
        <PageHeader title="Review import" subtitle={<>From <b>{deal.sourceFileName}</b>. Fix everything highlighted in red, then publish. Each regional manager will see their stores&apos; shifts right away.</>} />
      )}
      <DraftEditor
        dealId={deal.id}
        initial={draft}
        managers={managers.map((m) => ({ id: m.id, name: `${m.name} (${ROLE_LABEL[m.role]})` }))}
        initialAliases={lk.aliases}
        companyList={companyList}
        contacts={contacts}
        mode={live ? "live" : "draft"}
        locks={lockInfo.locks}
        todays={lockInfo.todays}
        workedDates={lockInfo.workedDates}
        newRowFirstDate={live ? newRowFirstDate() : ""}
      />
    </div>
  );
}
