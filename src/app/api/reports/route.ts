import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import type { DateRangePreset } from "@/lib/dashboard-service";
import {
  getReportData,
  getReportsOverview,
  type ReportKey,
} from "@/lib/reports-service";

const VALID_REPORT_KEYS = new Set<ReportKey>([
  "sales_summary",
  "purchase_summary",
  "profit_loss",
  "inventory_valuation",
  "customer_summary",
  "supplier_summary",
  "payment_summary",
  "expense_summary",
  "gst_summary",
]);

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!assertPermission(ctx, "reports:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const keyParam = (sp.get("type") ?? "sales_summary") as ReportKey;
  const reportKey: ReportKey = VALID_REPORT_KEYS.has(keyParam)
    ? keyParam
    : "sales_summary";

  if (reportKey === "profit_loss" && !assertPermission(ctx, "reports:financial")) {
    return NextResponse.json(
      { error: "Financial report permission required" },
      { status: 403 }
    );
  }

  const preset = (sp.get("preset") ?? "thisMonth") as DateRangePreset;
  const customStart = sp.get("start") ?? undefined;
  const customEnd = sp.get("end") ?? undefined;
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") ?? 15) || 15));

  const overview = getReportsOverview(
    ctx.activeBusiness.id,
    preset,
    customStart,
    customEnd
  );
  const report = getReportData(
    ctx.activeBusiness.id,
    reportKey,
    preset,
    customStart,
    customEnd,
    page,
    pageSize
  );

  // Strip sensitive profit figures if user lacks reports:financial
  const canViewFinancial = assertPermission(ctx, "reports:financial");
  const safeOverview = canViewFinancial
    ? overview
    : {
        ...overview,
        grossProfit: 0,
        netProfit: 0,
        profitChangePct: null,
        profitProvisional: false,
      };

  return NextResponse.json({
    overview: safeOverview,
    report,
    canViewFinancial,
  });
}
