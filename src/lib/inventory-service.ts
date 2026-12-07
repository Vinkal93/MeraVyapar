import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { postInventoryAssetDelta } from "./accounting-integration";
import { recordAuditEvent } from "./audit-service";
import { getDb } from "./db";
import {
  type DateRangePreset,
  resolveDateBounds,
} from "./dashboard-service";

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export type MovementType =
  | "opening_stock"
  | "purchase_received"
  | "sale"
  | "sales_return"
  | "purchase_return"
  | "adjustment_increase"
  | "adjustment_decrease"
  | "reversal";

export interface ProductRecord {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  product_type: string;
  category: string;
  brand: string | null;
  model: string | null;
  sku: string;
  barcode: string | null;
  unit: string;
  hsn_code: string | null;
  gst_rate: number;
  tax_inclusive: number;
  sale_price: number;
  cost_price: number;
  stock_qty: number;
  low_stock_threshold: number;
  image_url: string | null;
  status: string;
  is_active: number;
  created_at: string;
  updated_at: string | null;
  stock_status: StockStatus;
}

export function deriveStockStatus(
  stockQty: number,
  threshold: number
): StockStatus {
  if (stockQty <= 0) return "out_of_stock";
  if (stockQty <= threshold) return "low_stock";
  return "in_stock";
}

function mapProductRow(row: Omit<ProductRecord, "stock_status">): ProductRecord {
  return {
    ...row,
    stock_status: deriveStockStatus(
      row.stock_qty,
      row.low_stock_threshold ?? 10
    ),
  };
}

export function syncProductStockAlert(
  db: DatabaseSync,
  businessId: string,
  productId: string,
  productName: string,
  resultingQty: number,
  threshold: number,
  movementType: MovementType
) {
  let alertType:
    | "out_of_stock"
    | "low_stock"
    | "stock_updated"
    | "stock_adjustment"
    | "purchase_received" = "stock_updated";
  let message = `New stock: ${resultingQty} units`;

  if (resultingQty <= 0) {
    alertType = "out_of_stock";
    message = "Add stock immediately";
  } else if (resultingQty <= threshold) {
    alertType = "low_stock";
    message = `Only ${resultingQty} left in stock`;
  } else if (movementType === "purchase_received") {
    alertType = "purchase_received";
    message = `Purchase received • Stock: ${resultingQty}`;
  } else if (
    movementType === "adjustment_increase" ||
    movementType === "adjustment_decrease"
  ) {
    alertType = "stock_adjustment";
    message = `Stock adjusted to ${resultingQty}`;
  }

  // Deduplicate unread critical alerts for the same product & type
  if (alertType === "out_of_stock" || alertType === "low_stock") {
    const existing = db
      .prepare(
        `SELECT id FROM stock_alerts
         WHERE business_id = ? AND product_id = ? AND alert_type = ? AND is_read = 0
         LIMIT 1`
      )
      .get(businessId, productId, alertType);
    if (existing) return;
  }

  db.prepare(
    `INSERT INTO stock_alerts (id, business_id, product_id, product_name, alert_type, quantity, message)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `alt_${crypto.randomUUID()}`,
    businessId,
    productId,
    productName,
    alertType,
    resultingQty,
    message
  );
}

export function applyStockMovement(
  db: DatabaseSync,
  params: {
    businessId: string;
    productId: string;
    movementType: MovementType;
    quantity: number;
    referenceId?: string;
    referenceNo?: string;
    userId?: string;
    userName?: string;
    reason?: string;
    notes?: string;
    idempotencyKey?: string;
  }
): { previousQty: number; resultingQty: number; idempotentSkip: boolean } {
  const qty = Math.floor(Math.abs(params.quantity));
  if (qty <= 0 && params.movementType !== "opening_stock") {
    throw new Error("Movement quantity must be greater than zero.");
  }

  if (params.idempotencyKey) {
    const existing = db
      .prepare(
        `SELECT previous_qty, resulting_qty FROM stock_movements
         WHERE business_id = ? AND idempotency_key = ? LIMIT 1`
      )
      .get(params.businessId, params.idempotencyKey) as
      | { previous_qty: number; resulting_qty: number }
      | undefined;
    if (existing) {
      return {
        previousQty: existing.previous_qty,
        resultingQty: existing.resulting_qty,
        idempotentSkip: true,
      };
    }
  }

  const product = db
    .prepare(
      `SELECT id, name, unit, stock_qty, low_stock_threshold
       FROM products WHERE id = ? AND business_id = ? AND is_active = 1`
    )
    .get(params.productId, params.businessId) as
    | {
        id: string;
        name: string;
        unit: string;
        stock_qty: number;
        low_stock_threshold: number;
      }
    | undefined;

  if (!product) {
    throw new Error("Product not found in this business.");
  }

  const biz = db
    .prepare(
      "SELECT COALESCE(allow_negative_stock, 0) as allow_negative_stock FROM businesses WHERE id = ?"
    )
    .get(params.businessId) as { allow_negative_stock: number } | undefined;

  const isDecrease =
    params.movementType === "sale" ||
    params.movementType === "purchase_return" ||
    params.movementType === "adjustment_decrease";

  const delta = isDecrease ? -qty : qty;
  const previousQty = product.stock_qty;
  const resultingQty =
    params.movementType === "opening_stock" ? qty : previousQty + delta;

  if (resultingQty < 0 && !biz?.allow_negative_stock) {
    throw new Error(
      `Insufficient stock for ${product.name}. Available: ${previousQty} ${product.unit}`
    );
  }

  db.prepare(
    `INSERT INTO stock_movements (
       id, business_id, product_id, movement_type, quantity, unit,
       reference_id, reference_no, previous_qty, resulting_qty,
       user_id, user_name, reason, notes, idempotency_key
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `mov_${crypto.randomUUID()}`,
    params.businessId,
    product.id,
    params.movementType,
    delta,
    product.unit,
    params.referenceId ?? null,
    params.referenceNo ?? null,
    previousQty,
    resultingQty,
    params.userId ?? null,
    params.userName ?? null,
    params.reason ?? null,
    params.notes ?? null,
    params.idempotencyKey ?? null
  );

  db.prepare(
    `UPDATE products SET stock_qty = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(resultingQty, product.id, params.businessId);

  syncProductStockAlert(
    db,
    params.businessId,
    product.id,
    product.name,
    resultingQty,
    product.low_stock_threshold ?? 10,
    params.movementType
  );

  return { previousQty, resultingQty, idempotentSkip: false };
}

export function reverseTransactionMovements(
  db: DatabaseSync,
  businessId: string,
  referenceId: string,
  userId?: string,
  userName?: string,
  reason = "Transaction cancelled"
) {
  const originals = db
    .prepare(
      `SELECT id, product_id, quantity, unit, reference_no
       FROM stock_movements
       WHERE business_id = ? AND reference_id = ? AND movement_type != 'reversal'`
    )
    .all(businessId, referenceId) as Array<{
    id: string;
    product_id: string;
    quantity: number;
    unit: string;
    reference_no: string | null;
  }>;

  for (const orig of originals) {
    const idempotencyKey = `reversal:${orig.id}`;
    const existing = db
      .prepare(
        "SELECT id FROM stock_movements WHERE business_id = ? AND idempotency_key = ? LIMIT 1"
      )
      .get(businessId, idempotencyKey);
    if (existing) continue;

    const product = db
      .prepare(
        "SELECT stock_qty, name, low_stock_threshold FROM products WHERE id = ? AND business_id = ?"
      )
      .get(orig.product_id, businessId) as
      | { stock_qty: number; name: string; low_stock_threshold: number }
      | undefined;
    if (!product) continue;

    const reversalDelta = -orig.quantity;
    const previousQty = product.stock_qty;
    const resultingQty = previousQty + reversalDelta;

    db.prepare(
      `INSERT INTO stock_movements (
         id, business_id, product_id, movement_type, quantity, unit,
         reference_id, reference_no, previous_qty, resulting_qty,
         user_id, user_name, reason, idempotency_key
       ) VALUES (?, ?, ?, 'reversal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `mov_${crypto.randomUUID()}`,
      businessId,
      orig.product_id,
      reversalDelta,
      orig.unit,
      referenceId,
      orig.reference_no,
      previousQty,
      resultingQty,
      userId ?? null,
      userName ?? null,
      reason,
      idempotencyKey
    );

    db.prepare(
      "UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(resultingQty, orig.product_id, businessId);

    syncProductStockAlert(
      db,
      businessId,
      orig.product_id,
      product.name,
      resultingQty,
      product.low_stock_threshold ?? 10,
      "reversal"
    );
  }
}

export interface InventorySummary {
  totalProducts: number;
  inStockItems: number;
  lowStockItems: number;
  outOfStockItems: number;
  totalAvailableQty: number;
  totalStockInvestment: number;
  currentStockCostValue: number;
  expectedSalesValue: number;
  expectedGrossProfit: number;
}

export function getInventorySummary(
  businessId: string,
  includeCost = true
): InventorySummary {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         COUNT(*) as total_products,
         SUM(CASE WHEN stock_qty > COALESCE(low_stock_threshold, 10) THEN 1 ELSE 0 END) as in_stock,
         SUM(CASE WHEN stock_qty > 0 AND stock_qty <= COALESCE(low_stock_threshold, 10) THEN 1 ELSE 0 END) as low_stock,
         SUM(CASE WHEN stock_qty <= 0 THEN 1 ELSE 0 END) as out_of_stock,
         COALESCE(SUM(CASE WHEN stock_qty > 0 THEN stock_qty ELSE 0 END), 0) as total_available_qty,
         COALESCE(SUM(CASE WHEN stock_qty > 0 THEN stock_qty * COALESCE(cost_price, 0) ELSE 0 END), 0) as stock_cost_value,
         COALESCE(SUM(CASE WHEN stock_qty > 0 THEN stock_qty * COALESCE(sale_price, 0) ELSE 0 END), 0) as expected_sales_value
       FROM products
       WHERE business_id = ? AND is_active = 1`
    )
    .get(businessId) as {
    total_products: number;
    in_stock: number | null;
    low_stock: number | null;
    out_of_stock: number | null;
    total_available_qty: number | null;
    stock_cost_value: number | null;
    expected_sales_value: number | null;
  };

  const stockCostValue = includeCost
    ? Math.round((row.stock_cost_value ?? 0) * 100) / 100
    : 0;
  const expectedSalesValue =
    Math.round((row.expected_sales_value ?? 0) * 100) / 100;
  const expectedGrossProfit = includeCost
    ? Math.round((expectedSalesValue - stockCostValue) * 100) / 100
    : 0;

  return {
    totalProducts: row.total_products ?? 0,
    inStockItems: row.in_stock ?? 0,
    lowStockItems: row.low_stock ?? 0,
    outOfStockItems: row.out_of_stock ?? 0,
    totalAvailableQty: Math.round((row.total_available_qty ?? 0) * 100) / 100,
    totalStockInvestment: stockCostValue,
    currentStockCostValue: stockCostValue,
    expectedSalesValue,
    expectedGrossProfit,
  };
}

export interface ProductQueryFilters {
  q?: string;
  status?: "all" | StockStatus;
  category?: string;
  brand?: string;
  productType?: string;
  sortBy?:
    | "name"
    | "stock_qty"
    | "sale_price"
    | "cost_price"
    | "created_at"
    | "updated_at";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function getProducts(
  businessId: string,
  filters: ProductQueryFilters = {}
): {
  items: ProductRecord[];
  total: number;
  page: number;
  pageSize: number;
  categories: string[];
  brands: string[];
} {
  const db = getDb();
  const where: string[] = ["business_id = ?", "is_active = 1"];
  const params: Array<string | number> = [businessId];

  if (filters.q && filters.q.trim()) {
    const like = `%${filters.q.trim()}%`;
    where.push(
      "(name LIKE ? OR sku LIKE ? OR COALESCE(barcode, '') LIKE ? OR COALESCE(brand, '') LIKE ? OR category LIKE ?)"
    );
    params.push(like, like, like, like, like);
  }

  if (filters.status === "in_stock") {
    where.push("stock_qty > COALESCE(low_stock_threshold, 10)");
  } else if (filters.status === "low_stock") {
    where.push("stock_qty > 0 AND stock_qty <= COALESCE(low_stock_threshold, 10)");
  } else if (filters.status === "out_of_stock") {
    where.push("stock_qty <= 0");
  }

  if (filters.category && filters.category !== "all") {
    where.push("category = ?");
    params.push(filters.category);
  }
  if (filters.brand && filters.brand !== "all") {
    where.push("brand = ?");
    params.push(filters.brand);
  }
  if (filters.productType && filters.productType !== "all") {
    where.push("product_type = ?");
    params.push(filters.productType);
  }

  const whereSql = where.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM products WHERE ${whereSql}`)
    .get(...params) as { cnt: number };

  const sortColMap: Record<NonNullable<ProductQueryFilters["sortBy"]>, string> = {
    name: "name",
    stock_qty: "stock_qty",
    sale_price: "sale_price",
    cost_price: "cost_price",
    created_at: "created_at",
    updated_at: "COALESCE(updated_at, created_at)",
  };
  const sortCol = sortColMap[filters.sortBy ?? "created_at"] ?? "created_at";
  const sortDir = filters.sortDir === "asc" ? "ASC" : "DESC";

  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 10));
  const total = countRow.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT id, business_id, name, description,
              COALESCE(product_type, 'goods') as product_type,
              COALESCE(category, 'General') as category,
              brand, model, sku, barcode, unit, hsn_code, gst_rate,
              COALESCE(tax_inclusive, 0) as tax_inclusive,
              sale_price, cost_price, stock_qty,
              COALESCE(low_stock_threshold, 10) as low_stock_threshold,
              image_url, COALESCE(status, 'active') as status,
              is_active, created_at, updated_at
       FROM products
       WHERE ${whereSql}
       ORDER BY ${sortCol} ${sortDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset) as Array<Omit<ProductRecord, "stock_status">>;

  const catRows = db
    .prepare(
      "SELECT DISTINCT COALESCE(category, 'General') as c FROM products WHERE business_id = ? AND is_active = 1 ORDER BY c ASC"
    )
    .all(businessId) as Array<{ c: string }>;

  const brandRows = db
    .prepare(
      "SELECT DISTINCT brand as b FROM products WHERE business_id = ? AND is_active = 1 AND brand IS NOT NULL AND brand != '' ORDER BY b ASC"
    )
    .all(businessId) as Array<{ b: string }>;

  return {
    items: rows.map(mapProductRow),
    total,
    page,
    pageSize,
    categories: catRows.map((r) => r.c),
    brands: brandRows.map((r) => r.b),
  };
}

export function getProductById(
  businessId: string,
  productId: string,
  includeCost: boolean
) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, business_id, name, description,
              COALESCE(product_type, 'goods') as product_type,
              COALESCE(category, 'General') as category,
              brand, model, sku, barcode, unit, hsn_code, gst_rate,
              COALESCE(tax_inclusive, 0) as tax_inclusive,
              sale_price, cost_price, stock_qty,
              COALESCE(low_stock_threshold, 10) as low_stock_threshold,
              image_url, COALESCE(status, 'active') as status,
              is_active, created_at, updated_at
       FROM products
       WHERE id = ? AND business_id = ?`
    )
    .get(productId, businessId) as Omit<ProductRecord, "stock_status"> | undefined;

  if (!row) return null;
  const product = mapProductRow(row);
  if (!includeCost) {
    product.cost_price = 0;
  }

  const movements = db
    .prepare(
      `SELECT id, movement_type, quantity, unit, reference_no,
              previous_qty, resulting_qty, user_name, reason, notes, created_at
       FROM stock_movements
       WHERE business_id = ? AND product_id = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(businessId, productId) as Array<Record<string, unknown>>;

  const salesPerf = db
    .prepare(
      `SELECT
         COALESCE(SUM(si.quantity), 0) as total_qty_sold,
         COALESCE(SUM(si.line_total), 0) as sales_revenue,
         MAX(inv.invoice_date) as last_sold_date
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE inv.business_id = ? AND si.product_id = ? AND inv.status = 'confirmed'`
    )
    .get(businessId, productId) as {
    total_qty_sold: number;
    sales_revenue: number;
    last_sold_date: string | null;
  };

  const purchasePerf = db
    .prepare(
      `SELECT
         COALESCE(SUM(quantity), 0) as total_qty_purchased,
         MAX(created_at) as last_purchased_date
       FROM stock_movements
       WHERE business_id = ? AND product_id = ? AND movement_type = 'purchase_received'`
    )
    .get(businessId, productId) as {
    total_qty_purchased: number;
    last_purchased_date: string | null;
  };

  const movSummary = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN movement_type = 'opening_stock' THEN quantity ELSE 0 END), 0) as opening_qty,
         COALESCE(SUM(CASE WHEN movement_type = 'purchase_received' THEN quantity ELSE 0 END), 0) as purchased_qty,
         COALESCE(SUM(CASE WHEN movement_type = 'sale' THEN ABS(quantity) ELSE 0 END), 0) as sold_qty,
         COALESCE(SUM(CASE WHEN movement_type = 'purchase_return' THEN ABS(quantity) ELSE 0 END), 0) as purchase_return_qty,
         COALESCE(SUM(CASE WHEN movement_type = 'sales_return' THEN quantity ELSE 0 END), 0) as sales_return_qty,
         COALESCE(SUM(CASE WHEN movement_type IN ('adjustment_increase', 'adjustment_decrease', 'reversal') THEN quantity ELSE 0 END), 0) as adjustment_qty
       FROM stock_movements
       WHERE business_id = ? AND product_id = ?`
    )
    .get(businessId, productId) as {
    opening_qty: number;
    purchased_qty: number;
    sold_qty: number;
    purchase_return_qty: number;
    sales_return_qty: number;
    adjustment_qty: number;
  };

  const purchaseBills = db
    .prepare(
      `SELECT pi.purchase_id, pur.bill_no, pur.bill_date, pur.supplier_name,
              pi.quantity, pi.unit, pi.unit_rate, pi.line_total
       FROM purchase_items pi
       JOIN purchase_invoices pur ON pur.id = pi.purchase_id
       WHERE pi.business_id = ? AND pi.product_id = ? AND pur.status = 'confirmed'
       ORDER BY pur.bill_date DESC, pur.created_at DESC
       LIMIT 20`
    )
    .all(businessId, productId) as Array<Record<string, unknown>>;

  const salesBills = db
    .prepare(
      `SELECT si.invoice_id, inv.invoice_no, inv.invoice_date, inv.customer_name,
              si.quantity, si.unit, si.unit_price, si.line_total
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE si.business_id = ? AND si.product_id = ? AND inv.status = 'confirmed'
       ORDER BY inv.invoice_date DESC, inv.created_at DESC
       LIMIT 20`
    )
    .all(businessId, productId) as Array<Record<string, unknown>>;

  const availableQty = Math.max(0, row.stock_qty);
  const currentInvestment = includeCost
    ? Math.round(availableQty * row.cost_price * 100) / 100
    : null;
  const expectedSalesValue = Math.round(availableQty * row.sale_price * 100) / 100;
  const expectedProfit = includeCost
    ? Math.round((expectedSalesValue - (currentInvestment ?? 0)) * 100) / 100
    : null;

  return {
    product,
    movements: movements.map((m) => ({ ...m })),
    purchaseBills: purchaseBills.map((b) => ({ ...b })),
    salesBills: salesBills.map((b) => ({ ...b })),
    financialSummary: {
      openingStockQty: movSummary.opening_qty,
      totalPurchasedQty: movSummary.purchased_qty,
      totalSoldQty: movSummary.sold_qty,
      totalPurchaseReturnQty: movSummary.purchase_return_qty,
      totalSalesReturnQty: movSummary.sales_return_qty,
      totalAdjustmentQty: movSummary.adjustment_qty,
      currentAvailableQty: row.stock_qty,
      averagePurchaseCost: includeCost ? Math.round(row.cost_price * 100) / 100 : null,
      sellingPrice: row.sale_price,
      currentStockInvestment: currentInvestment,
      expectedSalesValue,
      expectedProfit,
    },
    salesPerformance: {
      totalQtySold: salesPerf.total_qty_sold,
      salesRevenue: salesPerf.sales_revenue,
      lastSoldDate: salesPerf.last_sold_date,
    },
    purchaseHistory: {
      totalQtyPurchased: purchasePerf.total_qty_purchased,
      purchaseValue: includeCost
        ? Math.round(purchasePerf.total_qty_purchased * row.cost_price * 100) / 100
        : null,
      lastPurchasedDate: purchasePerf.last_purchased_date,
    },
    stockValuation: includeCost ? Math.round(row.stock_qty * row.cost_price * 100) / 100 : null,
  };
}

export interface CreateProductInput {
  name: string;
  description?: string;
  productType?: string;
  category?: string;
  brand?: string;
  model?: string;
  sku?: string;
  barcode?: string;
  unit?: string;
  hsnCode?: string;
  gstRate?: number;
  taxInclusive?: boolean;
  salePrice: number;
  costPrice?: number;
  openingStock?: number;
  lowStockThreshold?: number;
  imageUrl?: string;
  status?: string;
}

export function createProduct(
  businessId: string,
  userId: string,
  userName: string,
  input: CreateProductInput
): ProductRecord {
  const name = input.name.trim();
  if (!name) throw new Error("Product name is required.");
  if (!Number.isFinite(input.salePrice) || input.salePrice <= 0) {
    throw new Error("Selling price must be greater than 0.");
  }

  const costPrice = Number(input.costPrice ?? 0);
  if (!Number.isFinite(costPrice) || costPrice < 0) {
    throw new Error("Purchase/cost price cannot be negative.");
  }

  const openingStock = Math.floor(Number(input.openingStock ?? 0));
  if (!Number.isFinite(openingStock) || openingStock < 0) {
    throw new Error("Opening stock cannot be negative.");
  }

  const threshold = Math.max(
    0,
    Math.floor(Number(input.lowStockThreshold ?? 10))
  );
  const gstRate = Number(input.gstRate ?? 18);
  if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
    throw new Error("Tax rate must be between 0 and 100.");
  }

  const sku =
    input.sku?.trim() ||
    `SKU-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const barcode = input.barcode?.trim() || null;
  const unit = input.unit?.trim() || "pcs";
  const category = input.category?.trim() || "General";

  const db = getDb();

  const dupSku = db
    .prepare(
      "SELECT id FROM products WHERE business_id = ? AND sku = ? AND is_active = 1"
    )
    .get(businessId, sku);
  if (dupSku) {
    throw new Error(`SKU "${sku}" already exists in this business.`);
  }

  if (barcode) {
    const dupBar = db
      .prepare(
        "SELECT id FROM products WHERE business_id = ? AND barcode = ? AND is_active = 1"
      )
      .get(businessId, barcode);
    if (dupBar) {
      throw new Error(`Barcode "${barcode}" already exists in this business.`);
    }
  }

  const id = `prd_${crypto.randomUUID()}`;
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO products (
         id, business_id, name, description, product_type, category, brand, model,
         sku, barcode, unit, hsn_code, gst_rate, tax_inclusive,
         sale_price, cost_price, stock_qty, low_stock_threshold, image_url, status, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      name,
      input.description?.trim() || null,
      input.productType?.trim() || "goods",
      category,
      input.brand?.trim() || null,
      input.model?.trim() || null,
      sku,
      barcode,
      unit,
      input.hsnCode?.trim() || null,
      gstRate,
      input.taxInclusive ? 1 : 0,
      input.salePrice,
      costPrice,
      threshold,
      input.imageUrl?.trim() || null,
      input.status === "inactive" ? "inactive" : "active"
    );

    if (openingStock > 0) {
      applyStockMovement(db, {
        businessId,
        productId: id,
        movementType: "opening_stock",
        quantity: openingStock,
        userId,
        userName,
        reason: "Opening stock on product creation",
        idempotencyKey: `opening:${id}`,
      });
      if (costPrice > 0) {
        postInventoryAssetDelta(db, {
          businessId,
          sourceType: "opening_stock",
          sourceId: id,
          referenceNo: sku,
          qtyDelta: openingStock,
          costPrice,
          userId,
          userName,
          narration: `Opening stock for ${name} (${openingStock} ${unit})`,
        });
      }
    } else {
      syncProductStockAlert(
        db,
        businessId,
        id,
        name,
        0,
        threshold,
        "opening_stock"
      );
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name, amount)
       VALUES (?, ?, 'stock', 'Product Added', ?, ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      `${name} (${openingStock} ${unit})`,
      input.salePrice
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "inventory",
      actionType: "Product Added",
      entityType: "product",
      entityId: id,
      transactionRef: sku,
      description: `Created product ${name} with opening stock ${openingStock} ${unit}`,
      afterState: { name, sku, salePrice: input.salePrice, stockQty: openingStock },
      idempotencyKey: `aud:create_prd:${id}`,
    });

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const created = db
    .prepare(
      `SELECT id, business_id, name, description, product_type, category, brand, model,
              sku, barcode, unit, hsn_code, gst_rate, tax_inclusive,
              sale_price, cost_price, stock_qty, low_stock_threshold,
              image_url, status, is_active, created_at, updated_at
       FROM products WHERE id = ? AND business_id = ?`
    )
    .get(id, businessId) as Omit<ProductRecord, "stock_status">;

  return mapProductRow(created);
}

export function updateProduct(
  businessId: string,
  productId: string,
  input: Partial<CreateProductInput>
): ProductRecord {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM products WHERE id = ? AND business_id = ? AND is_active = 1")
    .get(productId, businessId) as Omit<ProductRecord, "stock_status"> | undefined;

  if (!existing) {
    throw new Error("Product not found.");
  }

  const nextName = input.name?.trim() || existing.name;
  const nextSku = input.sku?.trim() || existing.sku;
  const nextBarcode =
    input.barcode !== undefined ? input.barcode.trim() || null : existing.barcode;
  const nextSale =
    input.salePrice !== undefined ? Number(input.salePrice) : existing.sale_price;
  const nextCost =
    input.costPrice !== undefined ? Number(input.costPrice) : existing.cost_price;
  const nextThreshold =
    input.lowStockThreshold !== undefined
      ? Math.max(0, Math.floor(Number(input.lowStockThreshold)))
      : existing.low_stock_threshold ?? 10;

  if (!Number.isFinite(nextSale) || nextSale <= 0) {
    throw new Error("Selling price must be greater than 0.");
  }

  if (nextSku !== existing.sku) {
    const dup = db
      .prepare(
        "SELECT id FROM products WHERE business_id = ? AND sku = ? AND id != ? AND is_active = 1"
      )
      .get(businessId, nextSku, productId);
    if (dup) throw new Error(`SKU "${nextSku}" is already in use.`);
  }

  if (nextBarcode && nextBarcode !== existing.barcode) {
    const dupBar = db
      .prepare(
        "SELECT id FROM products WHERE business_id = ? AND barcode = ? AND id != ? AND is_active = 1"
      )
      .get(businessId, nextBarcode, productId);
    if (dupBar) throw new Error(`Barcode "${nextBarcode}" is already in use.`);
  }

  db.prepare(
    `UPDATE products SET
       name = ?, description = ?, product_type = ?, category = ?,
       brand = ?, model = ?, sku = ?, barcode = ?, unit = ?,
       hsn_code = ?, gst_rate = ?, tax_inclusive = ?,
       sale_price = ?, cost_price = ?, low_stock_threshold = ?,
       image_url = ?, status = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(
    nextName,
    input.description !== undefined ? input.description.trim() || null : existing.description,
    input.productType?.trim() || existing.product_type,
    input.category?.trim() || existing.category,
    input.brand !== undefined ? input.brand.trim() || null : existing.brand,
    input.model !== undefined ? input.model.trim() || null : existing.model,
    nextSku,
    nextBarcode,
    input.unit?.trim() || existing.unit,
    input.hsnCode !== undefined ? input.hsnCode.trim() || null : existing.hsn_code,
    input.gstRate !== undefined ? Number(input.gstRate) : existing.gst_rate,
    input.taxInclusive !== undefined ? (input.taxInclusive ? 1 : 0) : existing.tax_inclusive,
    nextSale,
    nextCost,
    nextThreshold,
    input.imageUrl !== undefined ? input.imageUrl.trim() || null : existing.image_url,
    input.status || existing.status,
    productId,
    businessId
  );

  const updated = db
    .prepare("SELECT * FROM products WHERE id = ? AND business_id = ?")
    .get(productId, businessId) as Omit<ProductRecord, "stock_status">;
  return mapProductRow(updated);
}

export function archiveOrDeleteProduct(
  businessId: string,
  userId: string,
  userName: string,
  productId: string
): { mode: "archived" | "deleted" } {
  const db = getDb();
  const prod = db
    .prepare("SELECT id, name FROM products WHERE id = ? AND business_id = ?")
    .get(productId, businessId) as { id: string; name: string } | undefined;

  if (!prod) throw new Error("Product not found.");

  const hasSales = db
    .prepare(
      "SELECT 1 FROM sales_items WHERE business_id = ? AND product_id = ? LIMIT 1"
    )
    .get(businessId, productId);

  const hasNonOpeningMovements = db
    .prepare(
      "SELECT 1 FROM stock_movements WHERE business_id = ? AND product_id = ? AND movement_type != 'opening_stock' LIMIT 1"
    )
    .get(businessId, productId);

  if (hasSales || hasNonOpeningMovements) {
    db.prepare(
      "UPDATE products SET is_active = 0, status = 'archived', updated_at = datetime('now') WHERE id = ? AND business_id = ?"
    ).run(productId, businessId);

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'stock', 'Product Archived', ?)`
    ).run(`act_${crypto.randomUUID()}`, businessId, `${prod.name} (by ${userName || userId})`);

    return { mode: "archived" };
  }

  db.prepare("DELETE FROM products WHERE id = ? AND business_id = ?").run(
    productId,
    businessId
  );
  db.prepare(
    `INSERT INTO activities (id, business_id, type, title, entity_name)
     VALUES (?, ?, 'stock', 'Product Deleted', ?)`
  ).run(`act_${crypto.randomUUID()}`, businessId, prod.name);

  return { mode: "deleted" };
}

export function adjustProductStock(
  businessId: string,
  userId: string,
  userName: string,
  params: {
    productId: string;
    adjustmentType: "increase" | "decrease" | "set_physical";
    quantity: number;
    reason: string;
    notes?: string;
  }
) {
  const db = getDb();
  const prod = db
    .prepare(
      "SELECT id, name, sku, cost_price, stock_qty FROM products WHERE id = ? AND business_id = ? AND is_active = 1"
    )
    .get(params.productId, businessId) as
    | { id: string; name: string; sku: string; cost_price: number; stock_qty: number }
    | undefined;

  if (!prod) throw new Error("Product not found.");

  const inputQty = Math.floor(Number(params.quantity));
  if (!Number.isFinite(inputQty) || inputQty < 0) {
    throw new Error("Invalid adjustment quantity.");
  }

  let movementType: MovementType;
  let moveQty: number;

  if (params.adjustmentType === "increase") {
    if (inputQty <= 0) throw new Error("Quantity must be greater than 0.");
    movementType = "adjustment_increase";
    moveQty = inputQty;
  } else if (params.adjustmentType === "decrease") {
    if (inputQty <= 0) throw new Error("Quantity must be greater than 0.");
    movementType = "adjustment_decrease";
    moveQty = inputQty;
  } else {
    const diff = inputQty - prod.stock_qty;
    if (diff === 0) {
      return { previousQty: prod.stock_qty, resultingQty: prod.stock_qty };
    }
    movementType = diff > 0 ? "adjustment_increase" : "adjustment_decrease";
    moveQty = Math.abs(diff);
  }

  db.exec("BEGIN");
  try {
    const res = applyStockMovement(db, {
      businessId,
      productId: prod.id,
      movementType,
      quantity: moveQty,
      userId,
      userName,
      reason: params.reason.trim() || "Manual stock adjustment",
      notes: params.notes?.trim() || undefined,
    });

    const signedDelta = res.resultingQty - res.previousQty;
    if (signedDelta !== 0 && prod.cost_price > 0) {
      postInventoryAssetDelta(db, {
        businessId,
        sourceType: "stock_adjustment",
        sourceId: `adj_${prod.id}_${Date.now()}`,
        referenceNo: prod.sku,
        qtyDelta: signedDelta,
        costPrice: prod.cost_price,
        userId,
        userName,
        narration: `Stock adjustment for ${prod.name} (${res.previousQty} → ${res.resultingQty})`,
      });
    }

    db.prepare(
      `INSERT INTO activities (id, business_id, type, title, entity_name)
       VALUES (?, ?, 'stock', 'Stock Adjusted', ?)`
    ).run(
      `act_${crypto.randomUUID()}`,
      businessId,
      `${prod.name} (${res.previousQty} → ${res.resultingQty})`
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      module: "inventory",
      actionType: "Stock Adjusted",
      entityType: "product",
      entityId: prod.id,
      description: `Adjusted stock for ${prod.name}: ${res.previousQty} → ${res.resultingQty}`,
      beforeState: { stock_qty: res.previousQty },
      afterState: { stock_qty: res.resultingQty, reason: params.reason },
    });

    db.exec("COMMIT");
    return res;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export interface StockAlertItem {
  id: string;
  product_id: string;
  product_name: string;
  alert_type: string;
  quantity: number;
  message: string;
  is_read: number;
  created_at: string;
}

export function getStockAlerts(businessId: string, limit = 10): StockAlertItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, product_id, product_name, alert_type, quantity, message, is_read, created_at
       FROM stock_alerts
       WHERE business_id = ?
       ORDER BY is_read ASC, created_at DESC
       LIMIT ?`
    )
    .all(businessId, limit) as unknown as StockAlertItem[];
  return rows.map((r) => ({ ...r }));
}

export function getTopSellingInventoryProducts(
  businessId: string,
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  limit = 5
) {
  const bounds = resolveDateBounds(preset, customStart, customEnd);
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT
         si.product_id as productId,
         COALESCE(p.name, si.product_name) as productName,
         p.image_url as imageUrl,
         COALESCE(p.unit, 'pcs') as unit,
         COALESCE(SUM(si.quantity), 0) as netQtySold,
         COALESCE(SUM(si.line_total), 0) as netSales
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       LEFT JOIN products p ON p.id = si.product_id
       WHERE inv.business_id = ?
         AND inv.status = 'confirmed'
         AND inv.invoice_date BETWEEN ? AND ?
       GROUP BY COALESCE(si.product_id, si.product_name)
       ORDER BY netQtySold DESC
       LIMIT ?`
    )
    .all(businessId, bounds.start, bounds.end, limit) as Array<{
    productId: string | null;
    productName: string;
    imageUrl: string | null;
    unit: string;
    netQtySold: number;
    netSales: number;
  }>;

  return rows.map((r) => ({ ...r }));
}
