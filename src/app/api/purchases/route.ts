import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import type { DateRangePreset } from "@/lib/dashboard-service";
import { getDb } from "@/lib/db";
import {
  createPurchase,
  getPurchaseBills,
  getPurchaseSummary,
  type CreatePurchaseInput,
  type PurchaseTab,
} from "@/lib/purchase-service";
import { searchSaleProducts } from "@/lib/sales-service";

export async function GET(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "purchase:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const tab = (searchParams.get("tab") as PurchaseTab) ?? "all";
  const q = searchParams.get("q") ?? "";
  const range = (searchParams.get("range") as DateRangePreset) ?? "thisMonth";
  const startDate = searchParams.get("startDate") ?? undefined;
  const endDate = searchParams.get("endDate") ?? undefined;
  const page = Number(searchParams.get("page") ?? 1);
  const pageSize = Number(searchParams.get("pageSize") ?? 10);

  const bizId = ctx.activeBusiness.id;
  const db = getDb();

  const summary = getPurchaseSummary(bizId, range, startDate, endDate);
  const bills = getPurchaseBills(bizId, {
    tab,
    q,
    preset: range,
    startDate,
    endDate,
    page,
    pageSize,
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

  return NextResponse.json({
    summary,
    ...bills,
    products,
    categories,
    suppliers,
  });
}

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "purchase:create")) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  try {
    const body = (await req.json()) as CreatePurchaseInput & {
      productId?: string;
      quantity?: number;
      unitCost?: number;
    };

    let normalized: CreatePurchaseInput = body;
    if (!Array.isArray(body.items) && body.productId) {
      normalized = {
        ...body,
        supplierId: body.supplierId,
        items: [
          {
            productId: body.productId,
            name: "Purchased Item",
            quantity: Number(body.quantity ?? 1),
            unitRate: Number(body.unitCost ?? 0),
          },
        ],
        amountPaid: 0,
      };
    }

    const result = createPurchase(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      normalized
    );

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create purchase." },
      { status: 400 }
    );
  }
}
