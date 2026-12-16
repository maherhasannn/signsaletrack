import { getCtx } from "@/lib/session";
import { buildShiftReport, isCompleted, loadShiftForReport } from "@/lib/shift-report";

/** Download the shift record PDF (same file that "Send to finance" emails). Managers only. */
export async function GET(_req: Request, { params }: RouteContext<"/api/shifts/[id]/report">) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!ctx) return new Response("Unauthorized", { status: 401 });
  if (ctx.member.role === "liquidator") return new Response("Not found", { status: 404 });
  const row = await loadShiftForReport(ctx, id);
  if (!row || !isCompleted(row.att)) return new Response("Not found", { status: 404 });
  const r = await buildShiftReport(ctx, id);
  if (!r) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(r.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${r.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
