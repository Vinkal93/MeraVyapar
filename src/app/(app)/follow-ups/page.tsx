import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import { getPaymentFollowUpsDashboard } from "@/lib/follow-ups-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { FollowUpsClient } from "@/components/follow-ups/follow-ups-client";

async function FollowUpsContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "customers:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view Payment Follow-ups." />
      </PageContainer>
    );
  }

  const initialData = getPaymentFollowUpsDashboard(ctx.activeBusiness.id);

  return (
    <FollowUpsClient
      initialData={initialData}
      businessName={ctx.activeBusiness.name}
    />
  );
}

export default function FollowUpsPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <FollowUpsContent />
    </Suspense>
  );
}
