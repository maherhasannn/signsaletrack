"use server";
import { redirect } from "next/navigation";
import { db, t } from "@/db";
import { getSession } from "@/lib/session";
import { DEFAULT_SETTINGS, DEFAULT_OWNER_PREFS } from "@/lib/defaults";
import { normalizePhone } from "@/lib/phone";

export async function createOrg(form: FormData) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.user.email.toLowerCase() !== (process.env.OWNER_EMAIL || "").toLowerCase()) throw new Error("Not allowed");
  const existing = await db.select({ id: t.orgs.id }).from(t.orgs).limit(1);
  if (existing.length) redirect("/dashboard");
  const name = String(form.get("name") || "Sign Sale Track").trim();
  await db.transaction(async (tx) => {
    const [org] = await tx.insert(t.orgs).values({ name, settings: DEFAULT_SETTINGS }).returning();
    await tx.insert(t.members).values({
      orgId: org.id,
      userId: s.user.id,
      email: s.user.email.toLowerCase(),
      name: s.user.name,
      phone: normalizePhone(String(form.get("phone") || "")),
      role: "owner",
      status: "active",
      joinedAt: new Date(),
      notifyPrefs: { ...DEFAULT_OWNER_PREFS },
    });
  });
  redirect("/dashboard");
}
