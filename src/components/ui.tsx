import type { ReactNode } from "react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-bold tracking-tight ${className}`}>
      Sign<span className="text-brand-600">Sale</span>Track
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const BADGE: Record<string, string> = {
  gray: "bg-slate-100 text-slate-700",
  green: "bg-emerald-100 text-emerald-800",
  yellow: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  blue: "bg-sky-100 text-sky-800",
  orange: "bg-brand-100 text-brand-700",
  purple: "bg-violet-100 text-violet-800",
};

export function Badge({ color = "gray", children }: { color?: keyof typeof BADGE | string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[color] ?? BADGE.gray}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</div>;
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${tone ?? "text-slate-900"}`}>{value}</div>
    </div>
  );
}

export const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  regional: "Regional manager",
  assistant: "Team manager",
  liquidator: "Consultant",
};

/** "Label: Name · (555) 123-4567" with a tap-to-call link. */
export function ContactLine({ label, c }: { label: string; c: { name: string; phone: string | null } | null }) {
  if (!c) return <div className="text-xs text-slate-400">{label}: —</div>;
  return (
    <div className="text-xs text-slate-600">
      {label}: <b className="font-medium text-slate-800">{c.name}</b>
      {" · "}
      {c.phone ? <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="text-brand-700 hover:underline">{c.phone}</a> : "no phone on file"}
    </div>
  );
}
