import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/ui";
import { EVENT_LABELS } from "@/lib/notify";
import { surgeConfigured } from "@/lib/surge";
import type { NotifyEvent } from "@/db/schema";
import { AlertsForm, OrgForm, PasswordForm } from "./client";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireCtx();
  const isLiq = ctx.member.role === "liquidator";
  const events = (isLiq ? ["checkin_approved", "clock_out"] : Object.keys(EVENT_LABELS)) as NotifyEvent[];
  const smsReady = surgeConfigured();
  const smsOn = smsReady && !!ctx.org.settings.smsEnabled;
  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader title="Settings" />
      <section className="card p-6">
        <h2 className="mb-1 font-semibold">My alerts</h2>
        <p className="mb-4 text-sm text-slate-500">
          {isLiq ? "Get notified when a walker at your stores is approved on-site and when they clock out." : "Choose how you're notified about the stores and workers you manage."}
        </p>
        <AlertsForm events={events.map((e) => ({ key: e, label: EVENT_LABELS[e] }))} prefs={ctx.member.notifyPrefs} phone={ctx.member.phone ?? ""} sms={smsOn} />
      </section>
      <section className="card p-6">
        <h2 className="mb-4 font-semibold">Change password</h2>
        <PasswordForm />
      </section>
      {ctx.member.role === "owner" && (
        <section className="card p-6">
          <h2 className="mb-4 font-semibold">Organization</h2>
          <OrgForm name={ctx.org.name} s={ctx.org.settings} smsReady={smsReady} />
        </section>
      )}
    </div>
  );
}
