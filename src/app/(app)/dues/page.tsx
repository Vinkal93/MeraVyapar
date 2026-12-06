import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDuesAndDefaulters } from "@/lib/dues-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { DuesClient } from "@/components/customers/dues-client";

async function DuesContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "customers:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view Due & Defaulters." />
      </PageContainer>
    );
  }

  const data = getDuesAndDefaulters(ctx.activeBusiness.id);

  return (
    <DuesClient
      initialSummary={data.summary}
      initialItems={data.items}
      business={data.business}
    />
  );
}

export default function DuesPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <DuesContent />
    </Suspense>
  );
}
