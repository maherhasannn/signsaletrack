import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { and, eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { sendEmail } from "./notify";

const ownerEmail = () => (process.env.OWNER_EMAIL || "").toLowerCase().trim();

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: t.user, session: t.session, account: t.account, verification: t.verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      const [m] = await db.select({ orgId: t.members.orgId }).from(t.members).where(eq(t.members.userId, user.id));
      await sendEmail(m?.orgId ?? "00000000-0000-0000-0000-000000000000", user.email, "Reset your SignSaleTrack password", `Reset your password:\n${url}\n\nIf you didn't request this, ignore this email.`, "password_reset");
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  user: {
    // Only approved emails (invited members) or the configured owner may create an account.
    validateUserInfo: async ({ user, source }) => {
      if (source.action !== "create-user") return;
      const email = String(user.email || "").toLowerCase().trim();
      if (email && email === ownerEmail()) return;
      const rows = await db
        .select({ id: t.members.id })
        .from(t.members)
        .where(and(eq(t.members.email, email), inArray(t.members.status, ["invited", "active"])));
      if (rows.length === 0) {
        return { error: "not_invited", errorDescription: "This email hasn't been approved. Ask your administrator for an invite." };
      }
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Attach the new account to every membership invited under this email.
          await db
            .update(t.members)
            .set({ userId: user.id, status: "active", joinedAt: new Date(), inviteTokenHash: null })
            .where(and(eq(t.members.email, user.email.toLowerCase()), eq(t.members.status, "invited")));
        },
      },
    },
  },
  plugins: [nextCookies()],
});
