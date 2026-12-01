import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "customers:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const customers = db
    .prepare(
      `SELECT id, name, phone, email, gstin, balance, created_at
       FROM customers
       WHERE business_id = ?
       ORDER BY created_at DESC`
    )
    .all(ctx.activeBusiness.id);

  return NextResponse.json({ customers });
}

export async function POST(req: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "customers:manage")) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    phone?: string;
    email?: string;
    gstin?: string;
  };

  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json(
      { error: "Customer name is required." },
      { status: 400 }
    );
  }

  const id = `cus_${crypto.randomUUID()}`;
  const db = getDb();

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO customers (id, business_id, name, phone, email, gstin)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.activeBusiness.id,
      name,
      body.phone?.trim() || null,
      body.email?.trim() || null,
      body.gstin?.trim() || null
    );

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'customer', 'New Customer', ?)`
    ).run(`act_${crypto.randomUUID()}`, ctx.activeBusiness.id, name);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
