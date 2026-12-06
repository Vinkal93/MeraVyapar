import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import { listAllTransactions } from "@/lib/transactions-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { TransactionsClient } from "@/components/transactions/transactions-client";

async function TransactionsContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "dashboard:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view transactions." />
      </PageContainer>
    );
  }

  const items = listAllTransactions(ctx.activeBusiness.id);
  const canDelete =
    assertPermission(ctx, "sales:cancel") ||
    assertPermission(ctx, "accounts:reverse_voucher");

  return <TransactionsClient initialItems={items} canDelete={canDelete} />;
}

export default function TransactionsPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <TransactionsContent />
    </Suspense>
  );
}
