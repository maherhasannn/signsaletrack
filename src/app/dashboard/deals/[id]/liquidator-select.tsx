"use client";
import { useTransition } from "react";
import { assignLiquidator } from "../../liquidators/actions";

export function LiquidatorSelect({ dealStoreId, value, contacts }: { dealStoreId: string; value: string | null; contacts: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <select
      className="input py-0.5 text-xs"
      value={value ?? ""}
      disabled={pending}
      onChange={(e) => start(async () => { await assignLiquidator([dealStoreId], e.target.value || null); })}
    >
      <option value="">Liquidator view: nobody</option>
      {contacts.map((c) => <option key={c.id} value={c.id}>Liquidator view: {c.name}</option>)}
    </select>
  );
}
