import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { assertPermission, requireSession } from "@/lib/auth";
import { getSubscriptionState } from "@/lib/billing-service";
import {
  getGstOverview,
  getProductsMissingHsn,
  listHsnSac,
  listTaxRules,
} from "@/lib/gst-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { GstClient } from "@/components/gst/gst-client";

import { getDb } from "@/lib/db";

function getCurrentIndianFY(): string {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

async function GstTaxContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "gst:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view GST & Tax compliance." />
      </PageContainer>
    );
  }

  const sub = getSubscriptionState(ctx.activeBusiness.id);
  if (!sub.gstAllowed && sub.plan === "starter_499") {
    return (
      <PageContainer>
        <ErrorState message="Upgrade to the ₹999/month Pro Plan in Settings → Subscription & Plan to unlock GST & Tax Reports, GSTR-1/3B, E-Invoice, and GST PDF Exports." />
      </PageContainer>
    );
  }

  const bizFyRow = getDb()
    .prepare("SELECT financial_year FROM businesses WHERE id = ?")
    .get(ctx.activeBusiness.id) as { financial_year?: string | null } | undefined;
  const activeFy = bizFyRow?.financial_year?.trim() || getCurrentIndianFY();

  const overview = getGstOverview(ctx.activeBusiness.id, activeFy, "full_year");
  const rules = listTaxRules(ctx.activeBusiness.id, true);
  const hsn = listHsnSac(ctx.activeBusiness.id);
  const missingHsn = getProductsMissingHsn(ctx.activeBusiness.id);

  return (
    <GstClient
      businessName={ctx.activeBusiness.name}
      initialOverview={overview}
      initialRules={rules}
      initialHsn={hsn}
      initialMissingHsn={missingHsn}
      canManageSettings={assertPermission(ctx, "gst:manage_settings")}
      canManageRules={assertPermission(ctx, "gst:manage_rules")}
      canManageItc={assertPermission(ctx, "gst:manage_itc")}
      canExport={assertPermission(ctx, "gst:export")}
      canEinvoice={assertPermission(ctx, "gst:einvoice")}
      canEwayBill={assertPermission(ctx, "gst:eway_bill")}
    />
  );
}

export default function GstTaxPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <GstTaxContent />
    </Suspense>
  );
}
