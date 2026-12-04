import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import { getDb, withFirestoreFlush } from "@/lib/db";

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

const DEFAULT_CATEGORIES = [
  "Standard",
  "Fast Moving",
  "Premium",
  "Finished Goods",
  "Raw Material",
  "Seasonal",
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

  const catCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM stock_categories WHERE business_id = ?")
      .get(businessId) as { c: number }
  ).c;
  if (catCount === 0) {
    const ins = db.prepare(
      "INSERT OR IGNORE INTO stock_categories (id, business_id, name) VALUES (?, ?, ?)"
    );
    for (const c of DEFAULT_CATEGORIES) {
      ins.run(`scat_${crypto.randomUUID()}`, businessId, c);
    }
  }
}

function fetchAllMasters(businessId: string) {
  const db = getDb();
  const units = db
    .prepare("SELECT * FROM inventory_units WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(businessId) as Array<Record<string, unknown>>;
  const groups = db
    .prepare("SELECT * FROM stock_groups WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(businessId) as Array<Record<string, unknown>>;
  const categories = db
    .prepare("SELECT * FROM stock_categories WHERE business_id = ? AND is_active = 1 ORDER BY name ASC")
    .all(businessId) as Array<Record<string, unknown>>;

  return {
    units: units.map((u) => ({ ...u })),
    groups: groups.map((g) => ({ ...g })),
    categories: categories.map((c) => ({ ...c })),
  };
}

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!assertPermission(ctx, "inventory:view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  ensureMasters(ctx.activeBusiness.id);
  return NextResponse.json(fetchAllMasters(ctx.activeBusiness.id), {
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  });
}

export async function POST(request: NextRequest) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !assertPermission(ctx, "inventory:manage") &&
    !assertPermission(ctx, "inventory:create")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const bizId = ctx.activeBusiness.id;
    ensureMasters(bizId);
    const db = getDb();
    const body = (await request.json()) as {
      kind: "unit" | "group" | "category";
      name: string;
      shortName?: string;
      description?: string;
    };

    const trimmedName = body.name?.trim();
    if (!trimmedName) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    }

    if (body.kind === "unit") {
      const shortName = (body.shortName?.trim() || trimmedName).toLowerCase();
      const existing = db
        .prepare(
          "SELECT id, is_active FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = LOWER(?)"
        )
        .get(bizId, shortName) as { id: string; is_active: number } | undefined;

      if (existing) {
        if (existing.is_active === 1) {
          return NextResponse.json(
            { error: `Unit symbol "${shortName}" already exists.` },
            { status: 400 }
          );
        }
        db.prepare(
          "UPDATE inventory_units SET name = ?, is_active = 1 WHERE id = ?"
        ).run(trimmedName, existing.id);
      } else {
        db.prepare(
          "INSERT INTO inventory_units (id, business_id, name, short_name, is_active) VALUES (?, ?, ?, ?, 1)"
        ).run(`unit_${crypto.randomUUID()}`, bizId, trimmedName, shortName);
      }
    } else if (body.kind === "group") {
      const existing = db
        .prepare(
          "SELECT id, is_active FROM stock_groups WHERE business_id = ? AND LOWER(name) = LOWER(?)"
        )
        .get(bizId, trimmedName) as { id: string; is_active: number } | undefined;

      if (existing) {
        if (existing.is_active === 1) {
          return NextResponse.json(
            { error: `Stock Group "${trimmedName}" already exists.` },
            { status: 400 }
          );
        }
        db.prepare(
          "UPDATE stock_groups SET description = ?, is_active = 1 WHERE id = ?"
        ).run(body.description?.trim() || null, existing.id);
      } else {
        db.prepare(
          "INSERT INTO stock_groups (id, business_id, name, description, is_active) VALUES (?, ?, ?, ?, 1)"
        ).run(`sgrp_${crypto.randomUUID()}`, bizId, trimmedName, body.description?.trim() || null);
      }
    } else if (body.kind === "category") {
      const existing = db
        .prepare(
          "SELECT id, is_active FROM stock_categories WHERE business_id = ? AND LOWER(name) = LOWER(?)"
        )
        .get(bizId, trimmedName) as { id: string; is_active: number } | undefined;

      if (existing) {
        if (existing.is_active === 1) {
          return NextResponse.json(
            { error: `Stock Category "${trimmedName}" already exists.` },
            { status: 400 }
          );
        }
        db.prepare(
          "UPDATE stock_categories SET description = ?, is_active = 1 WHERE id = ?"
        ).run(body.description?.trim() || null, existing.id);
      } else {
        db.prepare(
          "INSERT INTO stock_categories (id, business_id, name, description, is_active) VALUES (?, ?, ?, ?, 1)"
        ).run(`scat_${crypto.randomUUID()}`, bizId, trimmedName, body.description?.trim() || null);
      }
    } else {
      return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
    }

    return NextResponse.json(fetchAllMasters(bizId));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save master." },
      { status: 500 }
    );
  }
  });
}

export async function DELETE(request: NextRequest) {
  return withFirestoreFlush(async () => {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !assertPermission(ctx, "inventory:manage") &&
    !assertPermission(ctx, "inventory:delete")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const kind = searchParams.get("kind");
  if (!id || !kind) {
    return NextResponse.json({ error: "Missing id or kind" }, { status: 400 });
  }

  const db = getDb();
  const table =
    kind === "unit"
      ? "inventory_units"
      : kind === "group"
        ? "stock_groups"
        : kind === "category"
          ? "stock_categories"
          : null;

  if (!table) {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  db.prepare(`UPDATE ${table} SET is_active = 0 WHERE id = ? AND business_id = ?`).run(
    id,
    ctx.activeBusiness.id
  );

  return NextResponse.json(fetchAllMasters(ctx.activeBusiness.id));
  });
}
