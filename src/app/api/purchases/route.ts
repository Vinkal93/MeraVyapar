import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "purchase:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const purchases = db
    .prepare(
      `SELECT id, bill_no, supplier_name, status, return_amount, total_amount, bill_date, created_at
       FROM purchase_invoices
       WHERE business_id = ?
       ORDER BY bill_date DESC, created_at DESC
       LIMIT 50`
    )
    .all(ctx.activeBusiness.id);

  return NextResponse.json({ purchases });
}

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "purchase:create")) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  const body = (await req.json()) as {
    supplierId?: string;
    supplierName?: string;
    productId?: string;
    quantity?: number;
    unitCost?: number;
    billDate?: string;
  };

  const supplierName = body.supplierName?.trim() || "Direct Supplier";
  const quantity = Math.floor(Number(body.quantity ?? 0));
  const unitCost = Number(body.unitCost ?? 0);
  const billDate = body.billDate?.trim() || new Date().toISOString().slice(0, 10);

  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost <= 0) {
    return NextResponse.json(
      { error: "Valid quantity (> 0) and unit cost (> 0) are required." },
      { status: 400 }
    );
  }

  const db = getDb();
  let resolvedSupplierId: string | null = null;
  let resolvedSupplierName = supplierName;

  if (body.supplierId) {
    const sup = db
      .prepare("SELECT id, name FROM suppliers WHERE id = ? AND business_id = ?")
      .get(body.supplierId, ctx.activeBusiness.id) as
      | { id: string; name: string }
      | undefined;
    if (sup) {
      resolvedSupplierId = sup.id;
      resolvedSupplierName = sup.name;
    }
  }

  const totalAmount = Math.round(quantity * unitCost * 100) / 100;
  const purchaseId = `pur_${crypto.randomUUID()}`;
  const billNo = `PUR-${Date.now().toString().slice(-6)}`;

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO purchase_invoices (id, business_id, bill_no, supplier_id, supplier_name, status, return_amount, total_amount, bill_date)
       VALUES (?, ?, ?, ?, ?, 'confirmed', 0, ?, ?)`
    ).run(
      purchaseId,
      ctx.activeBusiness.id,
      billNo,
      resolvedSupplierId,
      resolvedSupplierName,
      totalAmount,
      billDate
    );

    if (body.productId) {
      db.prepare(
        "UPDATE products SET stock_qty = stock_qty + ?, cost_price = ? WHERE id = ? AND business_id = ?"
      ).run(quantity, unitCost, body.productId, ctx.activeBusiness.id);
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'purchase', 'New Purchase', ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      ctx.activeBusiness.id,
      `${billNo} • ${resolvedSupplierName}`,
      totalAmount
    );

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return NextResponse.json({ ok: true, id: purchaseId, billNo, totalAmount }, { status: 201 });
}
