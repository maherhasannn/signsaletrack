import Link from "next/link";
import { orgOverviews } from "@/lib/admin";
import { Badge, PageHeader, Stat } from "@/components/ui";
import { fmtHours } from "@/lib/time";
import { CreateOrgForm, EnterOrgButton } from "./client";

export const metadata = { title: "Organizations" };
export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const orgs = await orgOverviews();
  const sum = (k: keyof (typeof orgs)[number]) => orgs.reduce((n, o) => n + Number(o[k] ?? 0), 0);
  return (
    <div className="space-y-6">
      <PageHeader title="Organizations" subtitle="Every client company on SignSaleTrack. Each one is fully separate: its own managers, workers, deals and settings." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Organizations" value={orgs.length} />
        <Stat label="Active workers" value={sum("workers")} />
        <Stat label="On post now" value={sum("on_post")} tone="text-emerald-700" />
        <Stat label="Approved hrs (7 days)" value={fmtHours(sum("hours7"))} />
        <Stat label="Live deals" value={sum("live_deals")} tone="text-brand-700" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-x-auto lg:col-span-2">
          <table className="table">
            <thead><tr><th>Organization</th><th>Owner(s)</th><th>Groups</th><th>Workers</th><th>On post</th><th>Hrs 7d</th><th>Deals</th><th></th></tr></thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td>
                    <Link href={`/admin/orgs/${o.id}`} className="font-medium text-brand-700 hover:underline">{o.name}</Link>
                    <div className="text-xs text-slate-500">/{o.slug} {o.status === "suspended" && <Badge color="red">Suspended</Badge>}</div>
                  </td>
                  <td className="text-xs">{o.owners ?? <span className="text-amber-700">No owner</span>}</td>
                  <td>{o.regionals}</td>
                  <td>{o.workers}{o.pending_applicants > 0 && <span className="ml-1 text-xs text-sky-700">+{o.pending_applicants} applied</span>}</td>
                  <td className="text-emerald-700">{o.on_post}</td>
                  <td>{fmtHours(o.hours7)}</td>
                  <td className="text-xs">{o.live_deals} live / {o.deals}</td>
                  <td className="text-right"><EnterOrgButton orgId={o.id} /></td>
                </tr>
              ))}
              {!orgs.length && <tr><td colSpan={8} className="py-8 text-center text-slate-500">No organizations yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card h-fit p-4">
          <h2 className="mb-3 font-semibold">New organization</h2>
          <CreateOrgForm />
        </div>
      </div>
    </div>
  );
}
