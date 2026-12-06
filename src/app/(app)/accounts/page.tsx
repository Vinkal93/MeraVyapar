import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import {
  getAccountsDashboard,
  listAccountGroups,
  listLedgers,
} from "@/lib/accounting-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { AccountsClient } from "@/components/accounts/accounts-client";

async function AccountsContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "accounts:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view Accounts & Finance." />
      </PageContainer>
    );
  }

  const businessId = ctx.activeBusiness.id;
  const dashboard = getAccountsDashboard(businessId);
  const groups = listAccountGroups(businessId);
  const ledgers = listLedgers(businessId);

  return (
    <AccountsClient
      businessName={ctx.activeBusiness.name}
      initialDashboard={dashboard}
      initialGroups={groups}
      initialLedgers={ledgers}
      canManageMasters={assertPermission(ctx, "accounts:manage_masters")}
      canCreateVoucher={assertPermission(ctx, "accounts:create_voucher")}
      canReverseVoucher={assertPermission(ctx, "accounts:reverse_voucher")}
      canViewReports={assertPermission(ctx, "accounts:view_reports")}
    />
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <AccountsContent />
    </Suspense>
  );
}
