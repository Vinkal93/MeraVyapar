import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { DashboardClient } from "@/components/app/dashboard-client";
import { requireSession } from "@/lib/auth";
import {
  getBusinessCalendarEvents,
  getDashboardSummary,
  getRecentActivities,
  getSalesOverview,
  getTopSellingProducts,
} from "@/lib/dashboard-service";
import { getPaymentFollowUpsDashboard } from "@/lib/follow-ups-service";

async function DashboardContent() {
  await connection();
  const session = await requireSession();
  const bizId = session.activeBusiness.id;
  const now = new Date();

  const initialData = {
    topMetrics: getDashboardSummary(bizId, "last7days"),
    salesOverview: getSalesOverview(bizId, "last7days"),
    topProducts: getTopSellingProducts(bizId, "last7days", undefined, undefined, 5),
    businessSummary: getDashboardSummary(bizId, "thisMonth"),
    recentActivity: getRecentActivities(bizId, 8),
    calendarEvents: getBusinessCalendarEvents(bizId, now.getFullYear(), now.getMonth()),
    duesSnapshot: getPaymentFollowUpsDashboard(bizId).cards,
  };

  return <DashboardClient session={session} initialData={initialData} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <DashboardContent />
    </Suspense>
  );
}
