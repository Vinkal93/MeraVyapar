import { withFirestoreFlush } from "@/lib/db";
import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import {
  cancelSalesInvoice,
  getInvoiceDetails,
  recordInvoicePayment,
  type PaymentMethod,
} from "@/lib/sales-service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const details = getInvoiceDetails(ctx.activeBusiness.id, id);
  if (!details) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }
  return NextResponse.json(details);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = (await req.json()) as {
    action?: "payment" | "cancel";
    amount?: number;
    paymentMethod?: PaymentMethod;
    referenceNo?: string;
    reason?: string;
  };

  try {
    if (body.action === "payment") {
      if (!assertPermission(ctx, "sales:manage_payments") && !assertPermission(ctx, "sales:create")) {
        return NextResponse.json({ error: "Permission denied." }, { status: 403 });
      }
      const res = recordInvoicePayment(
        ctx.activeBusiness.id,
        ctx.user.id,
        ctx.user.name,
        id,
        {
          amount: Number(body.amount ?? 0),
          paymentMethod: body.paymentMethod ?? "cash",
          referenceNo: body.referenceNo,
        }
      );
      return NextResponse.json({ ok: true, ...res });
    }

    if (body.action === "cancel") {
      if (!assertPermission(ctx, "sales:cancel")) {
        return NextResponse.json({ error: "Permission denied." }, { status: 403 });
      }
      const res = cancelSalesInvoice(
        ctx.activeBusiness.id,
        ctx.user.id,
        ctx.user.name,
        id,
        body.reason
      );
      return NextResponse.json({ ok: true, ...res });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed." },
      { status: 400 }
    );
  }
  });
}
