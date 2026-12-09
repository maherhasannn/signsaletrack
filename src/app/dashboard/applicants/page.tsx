import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db, t } from "@/db";
import { requireCtx } from "@/lib/session";
import { Empty, PageHeader } from "@/components/ui";
import { formatPhone } from "@/lib/phone";
import { appUrl } from "@/lib/notify";
import { Decide } from "./client";
import { CopyBox } from "../team/client";

export const metadata = { title: "Applicants" };

export default async function ApplicantsPage() {
  const ctx = await requireCtx(["owner", "regional", "assistant"]);
  const mgr = ctx.member.role === "regional" ? ctx.member.id : ctx.member.role === "assistant" ? ctx.member.parentMemberId : null;
  const where = and(
    eq(t.workers.orgId, ctx.org.id),
    eq(t.workers.status, "pending"),
    ctx.member.role === "owner" ? undefined : or(isNull(t.workers.requestedManagerMemberId), eq(t.workers.requestedManagerMemberId, mgr!)),
  );
  const apps = await db.select().from(t.workers).where(where).orderBy(desc(t.workers.createdAt)).limit(500);
  const regionals = ctx.member.role === "owner" ? await db.select({ id: t.members.id, name: t.members.name }).from(t.members).where(and(eq(t.members.orgId, ctx.org.id), eq(t.members.role, "regional"))) : [];
  const rName = Object.fromEntries(regionals.map((r) => [r.id, r.name]));
  return (
    <div className="space-y-6">
      <PageHeader title="Applicants" subtitle="People who applied through the public form. Approve to add them to your worker database." />
      <div className="max-w-xl"><CopyBox text={appUrl(`/join/${ctx.org.slug}`)} label="Share this application link:" /></div>
      {apps.length === 0 ? (
        <Empty>No pending applicants.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>Name</th><th>Contact</th><th>Location</th><th>Applied</th><th>Referred by</th><th></th></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td className="font-medium">{a.name} {a.language === "es" && <span className="text-xs text-slate-500">(ES)</span>}</td>
                  <td className="text-xs">{formatPhone(a.phone)}<div className="text-slate-500">{a.email}</div><div className="text-slate-400">{a.smsConsentAt ? "SMS consent ✓" : "No SMS consent"}</div></td>
                  <td className="text-sm">{a.city}, {a.state} {a.country !== "US" && a.country}</td>
                  <td className="text-xs">{a.createdAt.toLocaleDateString()}</td>
                  <td className="text-xs">{a.requestedManagerMemberId ? rName[a.requestedManagerMemberId] ?? "Manager" : "—"}</td>
                  <td className="text-right"><Decide id={a.id} regionals={regionals} defaultManager={a.requestedManagerMemberId} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
