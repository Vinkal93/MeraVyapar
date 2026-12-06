import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import {
  getAuditLogs,
  getAuditSummary,
  getStaffActivitySummary,
} from "@/lib/audit-service";
import { getReportData, getReportsOverview } from "@/lib/reports-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { ReportsClient } from "@/components/reports/reports-client";
import type {
  AuditLogItem,
  StaffActivityItem,
} from "@/components/reports/activity-log-client";

async function ReportsContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "reports:view")) {
    return (
      <PageContainer>
        <ErrorState
          message="Your role does not have permission to view business reports."
        />
      </PageContainer>
    );
  }

  const canViewFinancial = assertPermission(ctx, "reports:financial");
  const canExport = assertPermission(ctx, "reports:export");
  const canViewAudit = assertPermission(ctx, "audit:view");
  const canViewStaff = assertPermission(ctx, "audit:view_staff");

  const rawOverview = getReportsOverview(ctx.activeBusiness.id, "thisMonth");
  const overview = canViewFinancial
    ? rawOverview
    : {
        ...rawOverview,
        grossProfit: 0,
        netProfit: 0,
        profitChangePct: null,
        profitProvisional: false,
      };

  const initialReport = getReportData(
    ctx.activeBusiness.id,
    "sales_summary",
    "thisMonth",
    undefined,
    undefined,
    1,
    15
  );

  const initialAuditSummary = canViewAudit
    ? getAuditSummary(ctx.activeBusiness.id)
    : {
        totalActivities: 0,
        todayActivities: 0,
        activeUsers: 0,
        securityEvents: 0,
      };

  const rawLogs = canViewAudit
    ? getAuditLogs(ctx.activeBusiness.id, { page: 1, pageSize: 15 })
    : { items: [], total: 0, page: 1, pageSize: 15 };

  const initialAuditLogs = {
    ...rawLogs,
    items: rawLogs.items as unknown as AuditLogItem[],
  };

  const initialStaffSummary = (
    canViewAudit && canViewStaff ? getStaffActivitySummary(ctx.activeBusiness.id) : []
  ) as unknown as StaffActivityItem[];

  return (
    <ReportsClient
      businessName={ctx.activeBusiness.name}
      initialOverview={overview}
      initialReport={initialReport}
      initialAuditSummary={initialAuditSummary}
      initialAuditLogs={initialAuditLogs}
      initialStaffSummary={initialStaffSummary}
      canViewFinancial={canViewFinancial}
      canExport={canExport}
      canViewAudit={canViewAudit}
      canViewStaff={canViewStaff}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <ReportsContent />
    </Suspense>
  );
}
