import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";

export const metadata = { title: "Apply to work" };
export const dynamic = "force-dynamic";

/** Without a company link: go straight to the only active org, otherwise ask for the company's link. */
export default async function JoinIndex() {
  const orgs = await db.select({ slug: t.orgs.slug }).from(t.orgs).where(eq(t.orgs.status, "active")).limit(2);
  if (orgs.length === 1) redirect(`/join/${orgs[0].slug}`);
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 text-center">
      <div className="card w-full p-6">
        <div className="mb-3 text-2xl font-bold">Sign<span className="text-brand-600">Sale</span>Track</div>
        <p className="text-slate-600">Ask your manager for your company&apos;s application link.</p>
        <p className="mt-2 text-sm text-slate-500">Pida a su gerente el enlace de solicitud de su empresa.</p>
      </div>
    </main>
  );
}
