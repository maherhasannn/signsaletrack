import type { Metadata } from "next";
import { resolveLink, workerShifts, currentShift } from "@/lib/worker-link";
import { fmtLocal, fmtTime12, weekdayShort, todayIn } from "@/lib/time";
import { WorkerApp, type WorkerData } from "./app";
import { STRINGS } from "./i18n";

export const metadata: Metadata = { title: "Check in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WorkerPage({ params }: PageProps<"/w/[token]">) {
  const { token } = await params;
  const lc = await resolveLink(token);
  if (!lc) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        <div>
          <p className="text-lg font-medium">{STRINGS.en.closedLink}</p>
          <p className="mt-2 text-slate-500">{STRINGS.es.closedLink}</p>
        </div>
      </main>
    );
  }
  const shifts = await workerShifts(lc);
  const cur = currentShift(shifts);
  const s = lc.org.settings;

  const data: WorkerData = {
    token,
    workerName: lc.worker.name,
    language: lc.worker.language === "es" ? "es" : "en",
    dealName: lc.deal.name,
    rulesAccepted: !!lc.link.rulesAcceptedAt && !!lc.link.contractorAckAt,
    consentAccepted: !!lc.link.consentAt,
    rulesEn: s.shiftRulesEn,
    rulesEs: s.shiftRulesEs,
    consentEn: s.canadaConsentEn,
    consentEs: s.canadaConsentEs,
    pingIntervalMinutes: s.pingIntervalMinutes ?? 60,
    linkCreatedAt: lc.link.createdAt.toISOString(),
    upcoming: shifts.map((x) => ({
      date: x.slot.date,
      label: `${weekdayShort(x.slot.date)} ${x.slot.date.slice(5)} · ${fmtTime12(x.slot.startTime)}–${fmtTime12(x.slot.endTime)}`,
      store: `#${x.store.storeNumber} ${x.store.address}, ${x.store.city}, ${x.store.state}`,
      status: x.att ? (x.att.clockOutAt ? "done" : x.att.status) : "scheduled",
    })),
    current: cur
      ? {
          slotId: cur.slot.id,
          storeLabel: `${cur.store.brand} #${cur.store.storeNumber}`,
          address: `${cur.store.address}, ${cur.store.city}, ${cur.store.state} ${cur.store.zip ?? ""}`.trim(),
          timeLabel: `${fmtTime12(cur.slot.startTime)}–${fmtTime12(cur.slot.endTime)}`,
          discountMessage: cur.ds.discountMessage,
          canada: cur.store.country === "CA",
          attendance: cur.att
            ? {
                id: cur.att.id,
                status: cur.att.status,
                clockInLabel: fmtLocal(cur.att.clockInAt, cur.store.timezone),
                clockOutLabel: cur.att.clockOutAt ? fmtLocal(cur.att.clockOutAt, cur.store.timezone) : null,
                clockInAt: cur.att.clockInAt.toISOString(),
                clockOutAt: cur.att.clockOutAt?.toISOString() ?? null,
                lastPingAt: cur.att.lastPingAt?.toISOString() ?? null,
                rejectReason: cur.att.rejectReason,
                reviewedAt: cur.att.reviewedAt?.toISOString() ?? null,
              }
            : null,
        }
      : null,
  };
  // Shifts already finished today should show their summary rather than "no shift".
  if (!data.current) {
    const doneToday = shifts.filter((x) => x.att?.clockOutAt && x.slot.date === todayIn(x.store.timezone));
    const last = doneToday[doneToday.length - 1];
    if (last?.att) {
      data.current = {
        slotId: last.slot.id,
        storeLabel: `${last.store.brand} #${last.store.storeNumber}`,
        address: `${last.store.address}, ${last.store.city}, ${last.store.state}`,
        timeLabel: `${fmtTime12(last.slot.startTime)}–${fmtTime12(last.slot.endTime)}`,
        discountMessage: last.ds.discountMessage,
        canada: last.store.country === "CA",
        attendance: {
          id: last.att.id,
          status: last.att.status,
          clockInLabel: fmtLocal(last.att.clockInAt, last.store.timezone),
          clockOutLabel: fmtLocal(last.att.clockOutAt, last.store.timezone),
          clockInAt: last.att.clockInAt.toISOString(),
          clockOutAt: last.att.clockOutAt!.toISOString(),
          lastPingAt: null,
          rejectReason: null,
          reviewedAt: null,
        },
      };
    }
  }
  return <WorkerApp data={data} />;
}
