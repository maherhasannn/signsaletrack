import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Logo } from "@/components/ui";

export default async function Home() {
  if (await getSession()) redirect("/dashboard");
  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <Logo className="text-xl" />
        <div className="flex gap-2">
          <Link href="/join" className="btn-ghost">Apply to work</Link>
          <Link href="/login" className="btn-primary">Sign in</Link>
        </div>
      </header>
      <section className="mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Every walker. Every shift. <span className="text-brand-600">Verified.</span></h1>
        <p className="mt-4 text-lg text-slate-600">Photo + GPS check-ins from any phone, no app required. Live dashboards for managers and liquidators, and billable hours exported to Excel in one click.</p>
        <div className="mt-8 flex gap-3">
          <Link href="/login" className="btn-primary px-5 py-3 text-base">Sign in</Link>
          <Link href="/join" className="btn-secondary px-5 py-3 text-base">Apply to work</Link>
        </div>
      </section>
      <footer className="px-6 py-4 text-center text-xs text-slate-400">© {new Date().getFullYear()} Sign Sale Track</footer>
    </main>
  );
}
