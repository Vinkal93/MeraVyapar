import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  type DateRangePreset,
  getBusinessCalendarEvents,
  getDashboardSummary,
  getRecentActivities,
  getSalesOverview,
  getTopSellingProducts,
} from "@/lib/dashboard-service";

const VALID_PRESETS = new Set<DateRangePreset>([
  "today",
  "yesterday",
  "last7days",
  "last30days",
  "thisWeek",
  "thisMonth",
  "lastMonth",
  "thisYear",
  "custom",
]);

function parsePreset(val: string | null, fallback: DateRangePreset): DateRangePreset {
  if (val && VALID_PRESETS.has(val as DateRangePreset)) {
    return val as DateRangePreset;
  }
  return fallback;
}

export async function GET(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!assertPermission(ctx, "dashboard:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const chartRange = parsePreset(searchParams.get("chartRange"), "last7days");
  const summaryRange = parsePreset(searchParams.get("summaryRange"), "thisMonth");
  const customStart = searchParams.get("startDate") ?? undefined;
  const customEnd = searchParams.get("endDate") ?? undefined;

  const now = new Date();
  const calYear = Number(searchParams.get("calYear") ?? now.getFullYear());
  const calMonth = Number(searchParams.get("calMonth") ?? now.getMonth());

  const bizId = ctx.activeBusiness.id;

  const topMetrics = getDashboardSummary(bizId, chartRange, customStart, customEnd);
  const salesOverview = getSalesOverview(bizId, chartRange, customStart, customEnd);
  const topProducts = getTopSellingProducts(bizId, chartRange, customStart, customEnd, 5);
  const businessSummary = getDashboardSummary(bizId, summaryRange);
  const recentActivity = getRecentActivities(bizId, 8);
  const calendarEvents = getBusinessCalendarEvents(bizId, calYear, calMonth);

  return NextResponse.json({
    topMetrics,
    salesOverview,
    topProducts,
    businessSummary,
    recentActivity,
    calendarEvents,
  });
}
