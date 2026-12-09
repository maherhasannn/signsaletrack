import { redirect } from "next/navigation";
import { getCtx, getSession } from "@/lib/session";
import { isSuperAdmin } from "@/lib/platform";
import { Logo } from "@/components/ui";
import { SignOutButton } from "@/components/sign-out";

export const metadata = { title: "No access" };

export default async function SetupPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (await getCtx()) redirect("/dashboard");
  if (isSuperAdmin(s.user.email)) redirect("/admin");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md space-y-3 p-6 text-sm">
        <div className="text-2xl"><Logo /></div>
        <h1 className="text-lg font-semibold">No organization access</h1>
        <p>Your account ({s.user.email}) isn&apos;t an active member of an organization, or your organization is suspended. Ask your administrator to invite this exact email address.</p>
        <SignOutButton />
      </div>
    </main>
  );
}
