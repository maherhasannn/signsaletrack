import { getCtx } from "@/lib/session";
import { buildWorkbook } from "@/lib/export";

export async function GET(req: Request) {
  const ctx = await getCtx();
  if (!ctx || ctx.member.role === "liquidator") return new Response("Forbidden", { status: 403 });
  const u = new URL(req.url);
  const from = u.searchParams.get("from") ?? "";
  const to = u.searchParams.get("to") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return new Response("Invalid date range", { status: 400 });
  const buf = await buildWorkbook(ctx, {
    from,
    to,
    dealId: u.searchParams.get("deal") || undefined,
    repId: u.searchParams.get("rep") || undefined,
    companyId: u.searchParams.get("company") || undefined,
  });
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="signsaletrack-hours-${from}-to-${to}.xlsx"`,
    },
  });
}
