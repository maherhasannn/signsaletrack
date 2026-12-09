import Link from "next/link";
import { getMemberships, requireCtx } from "@/lib/session";
import { Logo, ROLE_LABEL } from "@/components/ui";
import { SignOutButton } from "@/components/sign-out";
import { NavLinks } from "./nav";
import { OrgSwitcher } from "./org-switcher";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const memberships = (await getMemberships()).filter((m) => ctx.isSuper || m.org.status === "active");
  const role = ctx.member.role;
  const manager = role !== "liquidator";
  const links = [
    { href: "/dashboard", label: "Live" },
    ...(manager ? [{ href: "/dashboard/approvals", label: "Approvals" }] : []),
    { href: "/dashboard/deals", label: "Deals" },
    ...(manager ? [{ href: "/dashboard/workers", label: "Workers" }] : []),
    ...(manager ? [{ href: "/dashboard/applicants", label: "Applicants" }] : []),
    ...(manager ? [{ href: "/dashboard/export", label: "Export" }] : []),
    ...(role === "owner" || role === "regional" ? [{ href: "/dashboard/team", label: "Team" }] : []),
    ...(role === "owner" ? [{ href: "/dashboard/liquidators", label: "Liquidators" }] : []),
    { href: "/dashboard/settings", label: "Settings" },
  ];
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/dashboard" className="text-lg"><Logo /></Link>
          <NavLinks links={links} />
          <div className="ml-auto flex items-center gap-3">
            {memberships.length > 1 && <OrgSwitcher current={ctx.org.id} orgs={memberships.map((m) => ({ id: m.org.id, name: m.org.name }))} />}
            {ctx.isSuper && <Link href="/admin" className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700">Admin</Link>}
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium leading-tight">{ctx.member.name}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[role]}</div>
            </div>
            <SignOutButton className="btn-ghost" />
          </div>
        </div>
      </header>
      {ctx.member.hidden && (
        <div className="border-b border-violet-200 bg-violet-50 px-4 py-1.5 text-center text-xs text-violet-800">
          Viewing <b>{ctx.org.name}</b> as platform admin{ctx.org.status === "suspended" && " · this organization is SUSPENDED"} · <Link href={`/admin/orgs/${ctx.org.id}`} className="underline">Back to admin</Link>
        </div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
