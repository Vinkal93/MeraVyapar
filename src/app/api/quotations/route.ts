import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { withFirestoreFlush } from "@/lib/db";
import {
  convertQuotationToInvoice,
  createQuotation,
  getQuotationDetails,
  listQuotations,
  updateQuotationStatus,
  type QuotationStatus,
} from "@/lib/quotation-service";

export async function GET(req: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = req.nextUrl.searchParams;
  const id = sp.get("id");
  if (id) {
    const detail = getQuotationDetails(ctx.activeBusiness.id, id);
    if (!detail) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
    return NextResponse.json({ detail });
  }

  return NextResponse.json({
    items: listQuotations(
      ctx.activeBusiness.id,
      sp.get("status") || "all",
      sp.get("search") || ""
    ),
  });
}

export async function POST(req: NextRequest) {
  return withFirestoreFlush(async () => {
    const ctx = await getSessionContext();
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!assertPermission(ctx, "sales:create")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
      const body = (await req.json()) as Record<string, unknown>;
      const action = String(body.action || "create");

      if (action === "create") {
        const created = createQuotation(
          ctx.activeBusiness.id,
          ctx.user.id,
          ctx.user.name,
          body as unknown as Parameters<typeof createQuotation>[3]
        );
        return NextResponse.json({ detail: created });
      }

      if (action === "status") {
        const updated = updateQuotationStatus(
          ctx.activeBusiness.id,
          ctx.user.id,
          ctx.user.name,
          String(body.quotationId || ""),
          String(body.status || "sent") as QuotationStatus
        );
        return NextResponse.json({ detail: updated });
      }

      if (action === "convert") {
        const result = convertQuotationToInvoice(
          ctx.activeBusiness.id,
          ctx.user.id,
          ctx.user.name,
          String(body.quotationId || ""),
          (body.paymentMethod as "cash" | "credit") || "credit",
          Number(body.amountReceived || 0)
        );
        return NextResponse.json(result);
      }

      return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Quotation operation failed" },
        { status: 400 }
      );
    }
  });
}
