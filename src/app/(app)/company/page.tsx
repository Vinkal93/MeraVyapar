import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import {
  getCentralInventory,
  getCompanyOverview,
  listStockTransfers,
} from "@/lib/company-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { CompanyClient } from "@/components/company/company-client";

async function CompanyAdminContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "company:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to access Company Admin." />
      </PageContainer>
    );
  }

  const overview = getCompanyOverview(ctx.activeBusiness.id);
  const inventory = getCentralInventory(ctx.activeBusiness.id);
  const transfers = listStockTransfers(ctx.activeBusiness.id);

  return (
    <CompanyClient
      initialOverview={overview as never}
      initialInventory={inventory as never}
      initialTransfers={transfers as never}
    />
  );
}

export default function CompanyAdminPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <CompanyAdminContent />
    </Suspense>
  );
}
