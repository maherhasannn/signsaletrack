"use client";

import { useActionState } from "react";
import { sendContact, type ContactState } from "./actions";

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, {});
  const v = state.values;
  if (state.ok) {
    return <p className="rounded-lg bg-green-50 p-4 text-green-800">Thanks, your message was sent. We&apos;ll reply by email.</p>;
  }
  return (
    <form key={JSON.stringify(v ?? {})} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Name</span>
          <input name="name" required maxLength={120} autoComplete="name" defaultValue={v?.name} className="input" />
        </label>
        <label className="block">
          <span className="label">Email</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" defaultValue={v?.email} className="input" />
        </label>
      </div>
      <label className="block">
        <span className="label">Company (optional)</span>
        <input name="company" maxLength={200} autoComplete="organization" defaultValue={v?.company} className="input" />
      </label>
      <label className="block">
        <span className="label">Message</span>
        <textarea name="message" required maxLength={5000} rows={5} defaultValue={v?.message} className="input" />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary">{pending ? "Sending…" : "Send message"}</button>
    </form>
  );
}
