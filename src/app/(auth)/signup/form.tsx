"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignupForm({ email }: { email: string }) {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr("");
        const f = new FormData(e.currentTarget);
        if (f.get("password") !== f.get("confirm")) return setErr("Passwords don't match");
        setBusy(true);
        const { error } = await authClient.signUp.email({
          name: String(f.get("name")).trim(),
          email: String(f.get("email")).trim().toLowerCase(),
          password: String(f.get("password")),
        });
        setBusy(false);
        if (error) {
          const msg = error.code === "NOT_INVITED" || /not_invited|approved/i.test(error.message ?? "")
            ? "This email hasn't been approved yet. Ask your administrator to invite you, then use the same email."
            : error.message || "Sign-up failed";
          return setErr(msg);
        }
        router.push("/dashboard");
        router.refresh();
      }}
    >
      <h1 className="text-lg font-semibold">Create your account</h1>
      <p className="text-sm text-slate-500">Use the email address you were invited with.</p>
      <div>
        <label className="label">Full name</label>
        <input name="name" required className="input" autoComplete="name" />
      </div>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" required className="input" defaultValue={email} autoComplete="email" />
      </div>
      <div>
        <label className="label">Password (8+ characters)</label>
        <input name="password" type="password" minLength={8} required className="input" autoComplete="new-password" />
      </div>
      <div>
        <label className="label">Confirm password</label>
        <input name="confirm" type="password" minLength={8} required className="input" autoComplete="new-password" />
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
      <p className="text-center text-sm text-slate-500">
        Already have an account? <Link href="/login" className="text-brand-700 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
