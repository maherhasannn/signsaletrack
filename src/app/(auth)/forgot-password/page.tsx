"use client";
import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function Page() {
  const [sent, setSent] = useState(false);
  if (sent) return <p className="text-sm">If that email has an account, a reset link is on its way. <Link href="/login" className="text-brand-700 hover:underline">Back to sign in</Link></p>;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email")).trim().toLowerCase();
        await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
        setSent(true);
      }}
    >
      <h1 className="text-lg font-semibold">Reset password</h1>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" required className="input" />
      </div>
      <button className="btn-primary w-full">Send reset link</button>
    </form>
  );
}
