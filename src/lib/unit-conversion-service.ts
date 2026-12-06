import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { MeasurementType } from "@/config/industry-templates";
import { getDb } from "./db";

export type RoundingMode = "round" | "ceil" | "floor";

export function normalizeUnitCode(u: string | null | undefined): string {
  return String(u || "")
    .trim()
    .toLowerCase();
}

export function validateUnitCompatibility(
  fromType: MeasurementType | string,
  toType: MeasurementType | string,
  isProductSpecific = false
): { valid: boolean; reason?: string } {
  const a = String(fromType || "count").toLowerCase();
  const b = String(toType || "count").toLowerCase();
  if (a === b) return { valid: true };
  // Packs (bag/box/bundle/roll/drum) can convert to count, weight, volume, or length when configured
  if (a === "pack" || b === "pack" || isProductSpecific) {
    return { valid: true };
  }
  return {
    valid: false,
    reason: `Incompatible unit conversion between '${a}' and '${b}'. Define a product-specific conversion instead.`,
  };
}

export function roundConvertedQuantity(
  value: number,
  decimalPlaces = 3,
  roundingMode: RoundingMode = "round"
): number {
  const dp = Math.max(0, Math.min(6, Number(decimalPlaces || 0)));
  const mult = Math.pow(10, dp);
  if (roundingMode === "ceil") {
    return Math.ceil(value * mult - 1e-12) / mult;
  }
  if (roundingMode === "floor") {
    return Math.floor(value * mult + 1e-12) / mult;
  }
  return Math.round((value + Number.EPSILON) * mult) / mult;
}

export function resolveConversionFactor(
  db: DatabaseSync,
  params: {
    businessId: string;
    productId?: string | null;
    fromUnit: string;
    toUnit: string;
  }
): { factor: number; roundingMode: RoundingMode } {
  const from = normalizeUnitCode(params.fromUnit);
  const to = normalizeUnitCode(params.toUnit);
  if (!from || !to || from === to) {
    return { factor: 1, roundingMode: "round" };
  }

  // 1. Check product-level purchase/sales conversion fields
  if (params.productId) {
    const prod = db
      .prepare(
        `SELECT unit, base_unit, purchase_unit, sales_unit,
                COALESCE(purchase_conversion_factor, 1) as purchase_factor,
                COALESCE(sales_conversion_factor, 1) as sales_factor
         FROM products WHERE id = ? AND business_id = ?`
      )
      .get(params.productId, params.businessId) as
      | {
          unit: string;
          base_unit: string | null;
          purchase_unit: string | null;
          sales_unit: string | null;
          purchase_factor: number;
          sales_factor: number;
        }
      | undefined;

    if (prod) {
      const base = normalizeUnitCode(prod.base_unit || prod.unit);
      if (to === base) {
        if (prod.purchase_unit && normalizeUnitCode(prod.purchase_unit) === from && prod.purchase_factor > 0) {
          return { factor: Number(prod.purchase_factor), roundingMode: "round" };
        }
        if (prod.sales_unit && normalizeUnitCode(prod.sales_unit) === from && prod.sales_factor > 0) {
          return { factor: Number(prod.sales_factor), roundingMode: "round" };
        }
      }
      if (from === base) {
        if (prod.purchase_unit && normalizeUnitCode(prod.purchase_unit) === to && prod.purchase_factor > 0) {
          return { factor: 1 / Number(prod.purchase_factor), roundingMode: "round" };
        }
        if (prod.sales_unit && normalizeUnitCode(prod.sales_unit) === to && prod.sales_factor > 0) {
          return { factor: 1 / Number(prod.sales_factor), roundingMode: "round" };
        }
      }
    }

    // 2. Product-specific row in unit_conversions
    const prodConv = db
      .prepare(
        `SELECT factor, rounding_mode FROM unit_conversions
         WHERE business_id = ? AND product_id = ? AND LOWER(from_unit) = ? AND LOWER(to_unit) = ? AND is_active = 1
         LIMIT 1`
      )
      .get(params.businessId, params.productId, from, to) as
      | { factor: number; rounding_mode: RoundingMode }
      | undefined;
    if (prodConv && prodConv.factor > 0) {
      return { factor: Number(prodConv.factor), roundingMode: prodConv.rounding_mode || "round" };
    }
  }

  // 3. Business-level direct conversion
  const direct = db
    .prepare(
      `SELECT factor, rounding_mode FROM unit_conversions
       WHERE business_id = ? AND product_id IS NULL AND LOWER(from_unit) = ? AND LOWER(to_unit) = ? AND is_active = 1
       LIMIT 1`
    )
    .get(params.businessId, from, to) as
    | { factor: number; rounding_mode: RoundingMode }
    | undefined;
  if (direct && direct.factor > 0) {
    return { factor: Number(direct.factor), roundingMode: direct.rounding_mode || "round" };
  }

  // 4. Business-level inverse conversion
  const inverse = db
    .prepare(
      `SELECT factor, rounding_mode FROM unit_conversions
       WHERE business_id = ? AND product_id IS NULL AND LOWER(from_unit) = ? AND LOWER(to_unit) = ? AND is_active = 1
       LIMIT 1`
    )
    .get(params.businessId, to, from) as
    | { factor: number; rounding_mode: RoundingMode }
    | undefined;
  if (inverse && inverse.factor > 0) {
    return { factor: 1 / Number(inverse.factor), roundingMode: inverse.rounding_mode || "round" };
  }

  // 5. Check inventory_units.base_unit_code
  const unitRow = db
    .prepare(
      `SELECT base_unit_code, COALESCE(conversion_factor, 1) as factor, COALESCE(rounding_mode, 'round') as rounding_mode
       FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = ? AND is_active = 1 LIMIT 1`
    )
    .get(params.businessId, from) as
    | { base_unit_code: string | null; factor: number; rounding_mode: RoundingMode }
    | undefined;
  if (unitRow?.base_unit_code && normalizeUnitCode(unitRow.base_unit_code) === to && unitRow.factor > 0) {
    return { factor: Number(unitRow.factor), roundingMode: unitRow.rounding_mode || "round" };
  }

  throw new Error(
    `No valid unit conversion found from '${params.fromUnit}' to base unit '${params.toUnit}'.`
  );
}

export function convertToBaseUnit(
  db: DatabaseSync,
  params: {
    businessId: string;
    productId: string;
    quantity: number;
    transactionUnit?: string | null;
  }
): { baseQuantity: number; factor: number; baseUnit: string } {
  const prod = db
    .prepare("SELECT unit, base_unit FROM products WHERE id = ? AND business_id = ?")
    .get(params.productId, params.businessId) as
    | { unit: string; base_unit: string | null }
    | undefined;

  if (!prod) {
    throw new Error("Product not found for unit conversion.");
  }

  const baseUnit = prod.base_unit || prod.unit || "pcs";
  const txUnit = params.transactionUnit?.trim() || baseUnit;
  if (normalizeUnitCode(txUnit) === normalizeUnitCode(baseUnit)) {
    return { baseQuantity: Number(params.quantity), factor: 1, baseUnit };
  }

  const { factor, roundingMode } = resolveConversionFactor(db, {
    businessId: params.businessId,
    productId: params.productId,
    fromUnit: txUnit,
    toUnit: baseUnit,
  });

  const unitMeta = db
    .prepare(
      "SELECT COALESCE(decimal_places, 3) as dp FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = ? LIMIT 1"
    )
    .get(params.businessId, normalizeUnitCode(baseUnit)) as { dp: number } | undefined;

  const baseQuantity = roundConvertedQuantity(
    Number(params.quantity) * factor,
    unitMeta?.dp ?? 3,
    roundingMode
  );

  return { baseQuantity, factor, baseUnit };
}

export function listUnitConversions(businessId: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT uc.*, p.name as product_name
       FROM unit_conversions uc
       LEFT JOIN products p ON p.id = uc.product_id
       WHERE uc.business_id = ? AND uc.is_active = 1
       ORDER BY uc.from_unit ASC, uc.to_unit ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
}

export function upsertUnitConversion(
  businessId: string,
  input: {
    productId?: string | null;
    fromUnit: string;
    toUnit: string;
    factor: number;
    measurementType?: MeasurementType;
    roundingMode?: RoundingMode;
    isConfigurable?: boolean;
  }
) {
  const db = getDb();
  const from = normalizeUnitCode(input.fromUnit);
  const to = normalizeUnitCode(input.toUnit);
  const factor = Number(input.factor);

  if (!from || !to) {
    throw new Error("Source and target unit symbols are required.");
  }
  if (from === to) {
    throw new Error("Source and target units cannot be the same.");
  }
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new Error("Conversion factor must be greater than 0.");
  }

  const fromUnitRow = db
    .prepare(
      "SELECT measurement_type FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = ? LIMIT 1"
    )
    .get(businessId, from) as { measurement_type?: string } | undefined;
  const toUnitRow = db
    .prepare(
      "SELECT measurement_type FROM inventory_units WHERE business_id = ? AND LOWER(short_name) = ? LIMIT 1"
    )
    .get(businessId, to) as { measurement_type?: string } | undefined;

  if (fromUnitRow?.measurement_type && toUnitRow?.measurement_type) {
    const compat = validateUnitCompatibility(
      fromUnitRow.measurement_type,
      toUnitRow.measurement_type,
      Boolean(input.productId)
    );
    if (!compat.valid) {
      throw new Error(compat.reason);
    }
  }

  const id = `uconv_${crypto.randomUUID()}`;
  const productId = input.productId || null;

  const existing = db
    .prepare(
      `SELECT id FROM unit_conversions
       WHERE business_id = ? AND COALESCE(product_id, '') = COALESCE(?, '') AND LOWER(from_unit) = ? AND LOWER(to_unit) = ?`
    )
    .get(businessId, productId, from, to) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE unit_conversions
       SET factor = ?, measurement_type = ?, rounding_mode = ?, is_configurable = ?, is_active = 1, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      factor,
      input.measurementType || fromUnitRow?.measurement_type || "count",
      input.roundingMode || "round",
      input.isConfigurable === false ? 0 : 1,
      existing.id
    );
    return existing.id;
  }

  db.prepare(
    `INSERT INTO unit_conversions (
       id, business_id, product_id, from_unit, to_unit, factor, measurement_type, rounding_mode, is_configurable, is_active
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    id,
    businessId,
    productId,
    from,
    to,
    factor,
    input.measurementType || fromUnitRow?.measurement_type || "count",
    input.roundingMode || "round",
    input.isConfigurable === false ? 0 : 1
  );
  return id;
}
