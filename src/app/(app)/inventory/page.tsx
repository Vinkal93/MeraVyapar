import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import AppLoading from "../loading";
import { InventoryClient } from "@/components/inventory/inventory-client";
import { assertPermission, requireSession } from "@/lib/auth";
import {
  getInventorySummary,
  getProducts,
  getStockAlerts,
  getTopSellingInventoryProducts,
} from "@/lib/inventory-service";

async function InventoryContent() {
  await connection();
  const session = await requireSession();
  if (!assertPermission(session, "inventory:view")) {
    redirect("/dashboard");
  }

  const bizId = session.activeBusiness.id;
  const includeCost = assertPermission(session, "inventory:view_cost");

  const summary = getInventorySummary(bizId, includeCost);
  const productPage = getProducts(bizId, { page: 1, pageSize: 10 });
  if (!includeCost) {
    productPage.items = productPage.items.map((p) => ({ ...p, cost_price: 0 }));
  }

  const alerts = getStockAlerts(bizId, 8);
  const topSelling = getTopSellingInventoryProducts(
    bizId,
    "thisMonth",
    undefined,
    undefined,
    5
  );

  return (
    <InventoryClient
      session={session}
      initialData={{
        summary,
        ...productPage,
        alerts,
        topSelling,
      }}
    />
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <InventoryContent />
    </Suspense>
  );
}
