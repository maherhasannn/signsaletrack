"use client";
import { useActionState } from "react";
import { uploadDeal } from "../actions";

export function UploadForm() {
  const [state, action, pending] = useActionState(uploadDeal, null);
  return (
    <form action={action} className="space-y-4">
      <input type="file" name="file" accept=".xlsx" required className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand-700" />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Reading…" : "Upload & preview"}</button>
    </form>
  );
}
