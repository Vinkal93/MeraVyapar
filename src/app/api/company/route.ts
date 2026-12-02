import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  adjustWarehouseStock,
  getCentralInventory,
  getCompanyOverview,
  listWarehouses,
} from "@/lib/company-service";

export async function GET(req: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "company:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const mode = req.nextUrl.searchParams.get("mode") || "overview";
  const businessId = ctx.activeBusiness.id;

  if (mode === "warehouses") {
    return NextResponse.json({ warehouses: listWarehouses(businessId) });
  }
  if (mode === "inventory") {
    return NextResponse.json({ inventory: getCentralInventory(businessId) });
  }

  const overview = getCompanyOverview(businessId);
  return NextResponse.json({
    overview,
    warehouses: listWarehouses(businessId),
    inventory: getCentralInventory(businessId),
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "company:manage_warehouse")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      warehouseId?: string;
      productId?: string;
      quantityChange?: number;
      reason?: string;
    };

    const result = adjustWarehouseStock(
      ctx.activeBusiness.id,
      ctx.user.id,
      ctx.user.name,
      ctx.activeBusiness.role,
      {
        warehouseId: String(body.warehouseId || ""),
        productId: String(body.productId || ""),
        quantityChange: Number(body.quantityChange || 0),
        reason: body.reason ? String(body.reason) : undefined,
      }
    );

    return NextResponse.json({ success: true, result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update warehouse stock." },
      { status: 400 }
    );
  }
}
