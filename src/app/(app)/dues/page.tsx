import { connection } from "next/server";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDuesAndDefaulters } from "@/lib/dues-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { DuesClient } from "@/components/customers/dues-client";

export default async function DuesPage() {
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
