import { Suspense } from "react";
import { connection } from "next/server";
import AppLoading from "../loading";
import { requireSession } from "@/lib/auth";
import { getSubscriptionState } from "@/lib/billing-service";
import { getDb } from "@/lib/db";
import { PlansPageClient } from "@/components/billing/plans-page-client";

async function PlansContent() {
  await connection();
  const ctx = await requireSession();
  const bizId = ctx.activeBusiness.id;
  const db = getDb();
  const subscription = getSubscriptionState(bizId);

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const productsCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1")
      .get(bizId) as { c: number }
  ).c;
  const invoicesThisMonth = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM sales_invoices WHERE business_id = ? AND status != 'cancelled' AND invoice_date >= ?"
      )
      .get(bizId, monthStart) as { c: number }
  ).c;
  const customersCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM customers WHERE business_id = ?")
      .get(bizId) as { c: number }
  ).c;
  const staffCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM business_members WHERE business_id = ? AND is_active = 1")
      .get(bizId) as { c: number }
  ).c;

  return (
    <PlansPageClient
      businessName={ctx.activeBusiness.name}
      userName={ctx.user.name}
      userEmail={ctx.user.email}
      subscription={subscription}
      usage={{
        productsCount,
        invoicesThisMonth,
        customersCount,
        staffCount,
      }}
    />
  );
}

export default function PlansPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <PlansContent />
    </Suspense>
  );
}
