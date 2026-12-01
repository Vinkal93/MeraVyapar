import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import type { DateRangePreset } from "@/lib/dashboard-service";
import { getDb } from "@/lib/db";
import {
  createSalesInvoice,
  getSalesSummary,
  getSalesTransactions,
  searchSaleProducts,
  type CreateSaleInput,
} from "@/lib/sales-service";

export async function GET(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "all";
  const range = (searchParams.get("range") as DateRangePreset) ?? "thisMonth";
  const startDate = searchParams.get("startDate") ?? undefined;
  const endDate = searchParams.get("endDate") ?? undefined;

  const bizId = ctx.activeBusiness.id;
  const db = getDb();

  const summary = getSalesSummary(bizId, range, startDate, endDate);
  const transactions = getSalesTransactions(bizId, range, startDate, endDate);
  const { products, categories } = searchSaleProducts(bizId, q, category);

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
              COALESCE(round_off_enabled, 1) as round_off_enabled,
              COALESCE(allow_negative_stock, 0) as allow_negative_stock
       FROM businesses WHERE id = ?`
    )
    .get(bizId) as
    | { methods: string; round_off_enabled: number; allow_negative_stock: number }
    | undefined;

  let enabledPaymentMethods = ["cash", "upi", "card", "bank_transfer"];
  try {
    if (bizRow?.methods) enabledPaymentMethods = JSON.parse(bizRow.methods);
  } catch {
    // keep default
  }

  return NextResponse.json({
    summary,
    transactions,
    products,
    categories,
    customers,
    settings: {
      enabledPaymentMethods,
      roundOffEnabled: Boolean(bizRow?.round_off_enabled ?? 1),
      allowNegativeStock: Boolean(bizRow?.allow_negative_stock ?? 0),
    },
  });
}

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:create")) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  try {
    const body = (await req.json()) as CreateSaleInput & {
      productId?: string;
      quantity?: number;
    };

    // Support both full POS cart payload and quick-sale single-item payload
    let normalized: CreateSaleInput = body;
    if (!Array.isArray(body.items) && body.productId) {
      normalized = {
        ...body,
        items: [
          {
            productId: body.productId,
            name: "Product",
            quantity: Number(body.quantity ?? 1),
            unitPrice: 0,
          },
        ],
      };
    }

    const result = createSalesInvoice(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      normalized,
      {
        canDiscount: assertPermission(ctx, "sales:discount"),
        canPriceOverride: assertPermission(ctx, "sales:price_override"),
      }
    );

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create invoice." },
      { status: 400 }
    );
  }
}
