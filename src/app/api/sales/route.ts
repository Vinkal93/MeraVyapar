import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const invoices = db
    .prepare(
      `SELECT id, invoice_no, customer_name, status, subtotal, tax_amount, return_amount, total_amount, invoice_date, created_at
       FROM sales_invoices
       WHERE business_id = ?
       ORDER BY invoice_date DESC, created_at DESC
       LIMIT 50`
    )
    .all(ctx.activeBusiness.id);

  return NextResponse.json({ invoices });
}

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "sales:create")) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  const body = (await req.json()) as {
    customerId?: string;
    customerName?: string;
    productId?: string;
    quantity?: number;
    invoiceDate?: string;
  };

  const productId = body.productId?.trim();
  const quantity = Math.floor(Number(body.quantity ?? 0));
  const customerName = body.customerName?.trim() || "Walk-in Customer";
  const invoiceDate =
    body.invoiceDate?.trim() || new Date().toISOString().slice(0, 10);

  if (!productId || !Number.isFinite(quantity) || quantity <= 0) {
    return NextResponse.json(
      { error: "Valid product and quantity (> 0) are required." },
      { status: 400 }
    );
  }

  const db = getDb();
  const product = db
    .prepare(
      `SELECT id, name, sale_price, cost_price, gst_rate, stock_qty
       FROM products
       WHERE id = ? AND business_id = ? AND is_active = 1`
    )
    .get(productId, ctx.activeBusiness.id) as
    | {
        id: string;
        name: string;
        sale_price: number;
        cost_price: number;
        gst_rate: number;
        stock_qty: number;
      }
    | undefined;

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  if (product.stock_qty < quantity) {
    return NextResponse.json(
      { error: `Insufficient stock. Available: ${product.stock_qty}` },
      { status: 400 }
    );
  }

  let resolvedCustomerId: string | null = null;
  let resolvedCustomerName = customerName;
  if (body.customerId) {
    const cust = db
      .prepare("SELECT id, name FROM customers WHERE id = ? AND business_id = ?")
      .get(body.customerId, ctx.activeBusiness.id) as
      | { id: string; name: string }
      | undefined;
    if (cust) {
      resolvedCustomerId = cust.id;
      resolvedCustomerName = cust.name;
    }
  }

  const subtotal = Math.round(product.sale_price * quantity * 100) / 100;
  const taxAmount = Math.round(subtotal * (product.gst_rate / 100) * 100) / 100;
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
  const invoiceId = `inv_${crypto.randomUUID()}`;
  const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO sales_invoices (id, business_id, invoice_no, customer_id, customer_name, status, subtotal, tax_amount, return_amount, total_amount, invoice_date)
       VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?, 0, ?, ?)`
    ).run(
      invoiceId,
      ctx.activeBusiness.id,
      invoiceNo,
      resolvedCustomerId,
      resolvedCustomerName,
      subtotal,
      taxAmount,
      totalAmount,
      invoiceDate
    );

    db.prepare(
      `INSERT INTO sales_items (id, business_id, invoice_id, product_id, product_name, quantity, unit_price, cost_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `si_${crypto.randomUUID()}`,
      ctx.activeBusiness.id,
      invoiceId,
      product.id,
      product.name,
      quantity,
      product.sale_price,
      product.cost_price,
      subtotal
    );

    db.prepare(
      "UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND business_id = ?"
    ).run(quantity, product.id, ctx.activeBusiness.id);

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'sale', 'New Sale', ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      ctx.activeBusiness.id,
      `${invoiceNo} • ${resolvedCustomerName}`,
      totalAmount
    );

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return NextResponse.json({ ok: true, id: invoiceId, invoiceNo, totalAmount }, { status: 201 });
}
