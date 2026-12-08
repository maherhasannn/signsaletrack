import { redirect } from "next/navigation";
import { db, t } from "@/db";
import { getCtx, getSession } from "@/lib/session";
import { Logo } from "@/components/ui";
import { createOrg } from "./actions";
import { SignOutButton } from "@/components/sign-out";

export const metadata = { title: "Set up" };

export default async function SetupPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (await getCtx()) redirect("/dashboard");
  const isOwner = s.user.email.toLowerCase() === (process.env.OWNER_EMAIL || "").toLowerCase();
  const anyOrg = (await db.select({ id: t.orgs.id }).from(t.orgs).limit(1)).length > 0;

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md p-6">
        <div className="mb-4 text-2xl"><Logo /></div>
        {isOwner && !anyOrg ? (
          <form action={createOrg} className="space-y-4">
            <h1 className="text-lg font-semibold">Create your organization</h1>
            <p className="text-sm text-slate-500">You&apos;ll be the owner. Then you can invite regional managers, assistants and liquidator contacts by email.</p>
            <div>
              <label className="label">Organization name</label>
              <input name="name" required defaultValue="Sign Sale Track" className="input" />
            </div>
            <div>
              <label className="label">Your mobile (for text alerts, optional)</label>
              <input name="phone" className="input" placeholder="+1 555 123 4567" />
            </div>
            <button className="btn-primary w-full">Create organization</button>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            <h1 className="text-lg font-semibold">No organization access</h1>
            <p>Your account ({s.user.email}) isn&apos;t an active member of an organization. Ask the owner to invite this exact email address.</p>
            <SignOutButton />
          </div>
        )}
      </div>
    </main>
  );
}
