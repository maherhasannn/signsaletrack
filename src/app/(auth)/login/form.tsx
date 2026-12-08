"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const f = new FormData(e.currentTarget);
        const { error } = await authClient.signIn.email({
          email: String(f.get("email")).trim().toLowerCase(),
          password: String(f.get("password")),
        });
        setBusy(false);
        if (error) return setErr(error.message || "Sign-in failed");
        router.push("/dashboard");
        router.refresh();
      }}
    >
      <h1 className="text-lg font-semibold">Sign in</h1>
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" required className="input" autoComplete="email" />
      </div>
      <div>
        <label className="label">Password</label>
        <input name="password" type="password" required className="input" autoComplete="current-password" />
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-slate-500 hover:underline">Forgot password?</Link>
        <Link href="/signup" className="text-brand-700 hover:underline">Create account</Link>
      </div>
    </form>
  );
}
