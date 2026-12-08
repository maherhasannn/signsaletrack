import Link from "next/link";
import { requireCtx } from "@/lib/session";
import { Logo, ROLE_LABEL } from "@/components/ui";
import { SignOutButton } from "@/components/sign-out";
import { NavLinks } from "./nav";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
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
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium leading-tight">{ctx.member.name}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[role]}</div>
            </div>
            <SignOutButton className="btn-ghost" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
