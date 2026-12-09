import Link from "next/link";
import { requireSuperAdmin } from "@/lib/session";
import { Logo } from "@/components/ui";
import { SignOutButton } from "@/components/sign-out";

export const metadata = { title: { default: "Platform admin", template: "%s · Admin · SignSaleTrack" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSuperAdmin();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2 text-lg">
            <span className="[&_span]:text-orange-400"><Logo /></span>
            <span className="rounded bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">Admin</span>
          </Link>
          <nav className="flex gap-1 text-sm">
            <Link href="/admin" className="rounded-md px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white">Organizations</Link>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-slate-400 sm:inline">{s.user.email}</span>
            <Link href="/dashboard" className="rounded-md px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white">My dashboard</Link>
            <SignOutButton className="rounded-md px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
