import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import AppLoading from "../loading";
import { SalesClient } from "@/components/sales/sales-client";
import { assertPermission, requireSession } from "@/lib/auth";
import { listCashBankAccounts } from "@/lib/accounting-service";
import { getDb } from "@/lib/db";
import {
  getSalesSummary,
  getSalesTransactions,
  searchSaleProducts,
} from "@/lib/sales-service";

async function SalesContent() {
  await connection();
  const session = await requireSession();
  if (!assertPermission(session, "sales:view")) {
    redirect("/dashboard");
  }

  const bizId = session.activeBusiness.id;
  const db = getDb();

  const summary = getSalesSummary(bizId, "thisMonth");
  const transactions = getSalesTransactions(bizId, "thisMonth");
  const { products, categories } = searchSaleProducts(bizId, "", "all");

  const customers = (
    db
      .prepare(
        "SELECT id, name, phone, gstin FROM customers WHERE business_id = ? ORDER BY name ASC"
      )
      .all(bizId) as Array<{
      id: string;
      name: string;
      phone: string | null;
      gstin: string | null;
    }>
  ).map((c) => ({ ...c }));

  const bizRow = db
    .prepare(
      `SELECT COALESCE(enabled_payment_methods, '["cash","upi","card","bank_transfer"]') as methods,
              favorite_payment_methods as fav_methods,
              COALESCE(round_off_enabled, 1) as round_off_enabled,
              COALESCE(allow_negative_stock, 0) as allow_negative_stock,
              COALESCE(gst_enabled, 1) as gst_enabled
       FROM businesses WHERE id = ?`
    )
    .get(bizId) as
    | {
        methods: string;
        fav_methods: string | null;
        round_off_enabled: number;
        allow_negative_stock: number;
        gst_enabled: number;
      }
    | undefined;

  let enabledPaymentMethods = ["cash", "upi", "card", "bank_transfer", "credit"];
  try {
    if (bizRow?.methods) enabledPaymentMethods = JSON.parse(bizRow.methods);
    if (!bizRow?.fav_methods && !enabledPaymentMethods.includes("credit")) {
      enabledPaymentMethods.push("credit");
    }
  } catch {
    // keep default
  }

  let favoritePaymentMethods: string[] = enabledPaymentMethods.slice(0, 5);
  try {
    if (bizRow?.fav_methods) favoritePaymentMethods = JSON.parse(bizRow.fav_methods);
  } catch {
    // keep default
  }

  return (
    <SalesClient
      session={session}
      initialData={{
        summary,
        transactions: transactions as unknown as Array<{
          id: string;
          invoice_no: string;
          customer_name: string;
          customer_phone: string | null;
          status: string;
          total_amount: number;
          paid_amount: number;
          balance_due: number;
          payment_status: string;
          invoice_date: string;
        }>,
        products,
        categories,
        customers,
        cashBankAccounts: listCashBankAccounts(bizId).map((a) => ({
          id: String(a.id),
          account_name: String(a.account_name),
          account_kind: String(a.account_kind) as "cash" | "bank",
          current_balance: Number(a.current_balance || 0),
        })),
        settings: {
          enabledPaymentMethods,
          favoritePaymentMethods,
          roundOffEnabled: Boolean(bizRow?.round_off_enabled ?? 1),
          allowNegativeStock: Boolean(bizRow?.allow_negative_stock ?? 0),
          gstEnabled: Boolean(bizRow?.gst_enabled ?? 1),
        },
      }}
    />
  );
}

export default function SalesPage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <SalesContent />
    </Suspense>
  );
}
