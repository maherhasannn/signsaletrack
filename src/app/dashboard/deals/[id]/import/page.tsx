import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { PageHeader, ROLE_LABEL } from "@/components/ui";
import type { Draft } from "@/lib/import/types";
import { loadLookups } from "@/lib/import/publish";
import { DraftEditor } from "./editor";

export const metadata = { title: "Review import" };

export default async function ImportPage({ params }: PageProps<"/dashboard/deals/[id]/import">) {
  const { id } = await params;
  const ctx = await requireCtx(["owner"]);
  const [deal] = await db.select().from(t.deals).where(and(eq(t.deals.id, id), eq(t.deals.orgId, ctx.org.id)));
  if (!deal) notFound();
  if (deal.status !== "draft" || !deal.draft) redirect(`/dashboard/deals/${id}`);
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

  return (
    <div>
      <PageHeader title="Review import" subtitle={<>From <b>{deal.sourceFileName}</b>. Fix everything highlighted in red, then publish. Each regional manager will see their stores&apos; shifts right away.</>} />
      <DraftEditor
        dealId={deal.id}
        initial={deal.draft as Draft}
        managers={managers.map((m) => ({ id: m.id, name: `${m.name} (${ROLE_LABEL[m.role]})` }))}
        initialAliases={lk.aliases}
        companyCodes={Object.keys(lk.companies)}
        contacts={contacts}
      />
    </div>
  );
}
