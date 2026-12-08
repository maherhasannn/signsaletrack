import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { hashToken } from "@/lib/tokens";

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const [m] = await db.select().from(t.members).where(eq(t.members.inviteTokenHash, hashToken(token)));
  if (!m) {
    return <main className="p-8 text-center text-sm">This invite link is no longer valid. Ask your administrator for a new one.</main>;
  }
  const [u] = await db.select({ id: t.user.id }).from(t.user).where(eq(t.user.email, m.email));
  redirect(u ? "/login" : `/signup?email=${encodeURIComponent(m.email)}`);
}
