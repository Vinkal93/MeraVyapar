import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { getDb } from "@/lib/db";

const DEFAULT_UNITS = [
  { name: "Pieces", short_name: "pcs" },
  { name: "Kilograms", short_name: "kg" },
  { name: "Grams", short_name: "g" },
  { name: "Litres", short_name: "ltr" },
  { name: "Millilitres", short_name: "ml" },
  { name: "Boxes", short_name: "box" },
  { name: "Packs", short_name: "pack" },
  { name: "Dozen", short_name: "dozen" },
  { name: "Metres", short_name: "mtr" },
];

const DEFAULT_GROUPS = [
  "General",
  "Grocery",
  "Electronics",
  "Stationery",
  "Personal Care",
  "Beverages",
  "Hardware",
];

function ensureMasters(businessId: string) {
  const db = getDb();
  const unitCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM inventory_units WHERE business_id = ?")
      .get(businessId) as { c: number }
  ).c;
  if (unitCount === 0) {
    const ins = db.prepare(
      "INSERT OR IGNORE INTO inventory_units (id, business_id, name, short_name) VALUES (?, ?, ?, ?)"
    );
    for (const u of DEFAULT_UNITS) {
      ins.run(`unit_${crypto.randomUUID()}`, businessId, u.name, u.short_name);
    }
  }

  const grpCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM stock_groups WHERE business_id = ?")
      .get(businessId) as { c: number }
  ).c;
  if (grpCount === 0) {
    const ins = db.prepare(
      "INSERT OR IGNORE INTO stock_groups (id, business_id, name) VALUES (?, ?, ?)"
    );
    for (const g of DEFAULT_GROUPS) {
      ins.run(`sgrp_${crypto.randomUUID()}`, businessId, g);
    }
  }
}

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "inventory:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  ensureMasters(ctx.activeBusiness.id);
  const db = getDb();
  const units = db
    .prepare("SELECT * FROM inventory_units WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(ctx.activeBusiness.id) as Array<Record<string, unknown>>;
  const groups = db
    .prepare("SELECT * FROM stock_groups WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(ctx.activeBusiness.id) as Array<Record<string, unknown>>;

  return NextResponse.json({
    units: units.map((u) => ({ ...u })),
    groups: groups.map((g) => ({ ...g })),
  });
}

export async function POST(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !assertPermission(ctx, "inventory:manage") &&
    !assertPermission(ctx, "inventory:create")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  ensureMasters(ctx.activeBusiness.id);
  const db = getDb();
  const body = (await request.json()) as {
    kind: "unit" | "group";
    name: string;
    shortName?: string;
    description?: string;
  };

  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }

  if (body.kind === "unit") {
    const shortName = (body.shortName?.trim() || body.name.trim()).toLowerCase();
    const id = `unit_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT OR IGNORE INTO inventory_units (id, business_id, name, short_name) VALUES (?, ?, ?, ?)"
    ).run(id, ctx.activeBusiness.id, body.name.trim(), shortName);
  } else if (body.kind === "group") {
    const id = `sgrp_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT OR IGNORE INTO stock_groups (id, business_id, name, description) VALUES (?, ?, ?, ?)"
    ).run(id, ctx.activeBusiness.id, body.name.trim(), body.description?.trim() || null);
  } else {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  const units = db
    .prepare("SELECT * FROM inventory_units WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(ctx.activeBusiness.id) as Array<Record<string, unknown>>;
  const groups = db
    .prepare("SELECT * FROM stock_groups WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(ctx.activeBusiness.id) as Array<Record<string, unknown>>;

  return NextResponse.json({
    units: units.map((u) => ({ ...u })),
    groups: groups.map((g) => ({ ...g })),
  });
}
