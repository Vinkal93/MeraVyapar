import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import AppLoading from "../loading";
import { PurchaseClient } from "@/components/purchase/purchase-client";
import { assertPermission, requireSession } from "@/lib/auth";
import { listCashBankAccounts } from "@/lib/accounting-service";
import { getDb } from "@/lib/db";
import { getPurchaseBills, getPurchaseSummary } from "@/lib/purchase-service";
import { searchSaleProducts } from "@/lib/sales-service";

async function PurchaseContent() {
  await connection();
  const session = await requireSession();
  if (!assertPermission(session, "purchase:view")) {
    redirect("/dashboard");
  }

  const bizId = session.activeBusiness.id;
  const db = getDb();

  const summary = getPurchaseSummary(bizId, "thisMonth");
  const bills = getPurchaseBills(bizId, {
    tab: "all",
    preset: "thisMonth",
    page: 1,
    pageSize: 10,
  });

  const { products, categories } = searchSaleProducts(bizId, "", "all");
  const suppliers = (
    db
      .prepare(
        "SELECT id, name, phone, gstin, address, state, balance FROM suppliers WHERE business_id = ? ORDER BY name ASC"
      )
      .all(bizId) as Array<{
      id: string;
      name: string;
      phone: string | null;
      gstin: string | null;
      address: string | null;
      state: string | null;
      balance: number;
    }>
  ).map((s) => ({ ...s }));

  return (
    <PurchaseClient
      session={session}
      initialData={{
        summary,
        ...bills,
        products,
        categories,
        suppliers,
        cashBankAccounts: listCashBankAccounts(bizId).map((a) => ({
          id: String(a.id),
          account_name: String(a.account_name),
          account_kind: String(a.account_kind) as "cash" | "bank",
          current_balance: Number(a.current_balance || 0),
        })),
      }}
    />
  );
}

export default function PurchasePage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <PurchaseContent />
    </Suspense>
  );
}
