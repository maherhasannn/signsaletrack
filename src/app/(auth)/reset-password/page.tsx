"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { authClient } from "@/lib/auth-client";

function Form() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [err, setErr] = useState("");
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const newPassword = String(new FormData(e.currentTarget).get("password"));
        const { error } = await authClient.resetPassword({ newPassword, token });
        if (error) return setErr(error.message || "Reset failed");
        router.push("/login");
      }}
    >
      <h1 className="text-lg font-semibold">Choose a new password</h1>
      <input name="password" type="password" minLength={8} required className="input" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn-primary w-full">Save password</button>
    </form>
  );
}

export default function Page() {
  return <Suspense><Form /></Suspense>;
}
