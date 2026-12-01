import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "mera-vyapar-data")
  : path.join(process.cwd(), ".data");
const DB_PATH = path.join(DATA_DIR, "mera-vyapar.db");

declare global {
  var __mvDb: DatabaseSync | undefined;
}

function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function ensureColumns(
  db: DatabaseSync,
  table: string,
  columns: Array<{ name: string; def: string }>
) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  const names = new Set(existing.map((c) => c.name));
  for (const col of columns) {
    if (!names.has(col.name)) {
      try {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.def};`);
      } catch (err) {
        if (!String(err).includes("duplicate column name")) throw err;
      }
    }
  }
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      gstin TEXT,
      plan TEXT NOT NULL DEFAULT 'free',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_members (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner','admin','manager','cashier','staff')),
      UNIQUE (business_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      active_business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sku TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      sale_price REAL NOT NULL,
      cost_price REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 18,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_products_biz ON products(business_id, is_active);

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      gstin TEXT,
      balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_customers_biz ON customers(business_id);

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      gstin TEXT,
      balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_suppliers_biz ON suppliers(business_id);

    CREATE TABLE IF NOT EXISTS sales_invoices (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      invoice_no TEXT NOT NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('confirmed','draft','cancelled','returned')),
      subtotal REAL NOT NULL,
      tax_amount REAL NOT NULL DEFAULT 0,
      return_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sales_biz_date ON sales_invoices(business_id, invoice_date, status);

    CREATE TABLE IF NOT EXISTS sales_items (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      cost_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sales_items_biz ON sales_items(business_id, invoice_id);

    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      bill_no TEXT NOT NULL,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
      supplier_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('confirmed','draft','cancelled','returned')),
      return_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      bill_date TEXT NOT NULL,
      due_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_purchase_biz_date ON purchase_invoices(business_id, bill_date, status);

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_expenses_biz_date ON expenses(business_id, expense_date);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_biz ON notifications(business_id, is_read);

    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      entity_name TEXT NOT NULL,
      amount REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_activities_biz ON activities(business_id, created_at);

    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_type TEXT NOT NULL DEFAULT 'reminder'
    );
    CREATE INDEX IF NOT EXISTS idx_calendar_biz_date ON calendar_events(business_id, event_date);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK (
        movement_type IN (
          'opening_stock',
          'purchase_received',
          'sale',
          'sales_return',
          'purchase_return',
          'adjustment_increase',
          'adjustment_decrease',
          'reversal'
        )
      ),
      quantity INTEGER NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      reference_id TEXT,
      reference_no TEXT,
      previous_qty INTEGER NOT NULL,
      resulting_qty INTEGER NOT NULL,
      user_id TEXT,
      user_name TEXT,
      reason TEXT,
      notes TEXT,
      idempotency_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_movements_biz_prod ON stock_movements(business_id, product_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_movements_idempotency ON stock_movements(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

    CREATE TABLE IF NOT EXISTS stock_alerts (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      product_name TEXT NOT NULL,
      alert_type TEXT NOT NULL CHECK (
        alert_type IN ('out_of_stock', 'low_stock', 'stock_updated', 'stock_adjustment', 'purchase_received')
      ),
      quantity INTEGER NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_stock_alerts_biz ON stock_alerts(business_id, is_read, created_at);

    CREATE TABLE IF NOT EXISTS invoice_payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','upi','card','bank_transfer')),
      reference_no TEXT,
      account_name TEXT,
      status TEXT NOT NULL DEFAULT 'confirmed',
      recorded_by TEXT,
      recorded_by_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_payments_biz_inv ON invoice_payments(business_id, invoice_id);

    CREATE TABLE IF NOT EXISTS sales_returns (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      condition TEXT NOT NULL DEFAULT 'sellable',
      refund_amount REAL NOT NULL,
      reason TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_returns_biz_inv ON sales_returns(business_id, invoice_id);

    CREATE TABLE IF NOT EXISTS purchase_items (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      purchase_id TEXT NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      sku TEXT,
      hsn_code TEXT,
      unit TEXT NOT NULL DEFAULT 'pcs',
      quantity REAL NOT NULL,
      unit_rate REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 18,
      tax_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL,
      returned_qty REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_purchase_items_biz ON purchase_items(business_id, purchase_id);

    CREATE TABLE IF NOT EXISTS purchase_payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      purchase_id TEXT NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','upi','card','bank_transfer')),
      reference_no TEXT,
      account_name TEXT,
      status TEXT NOT NULL DEFAULT 'confirmed',
      recorded_by TEXT,
      recorded_by_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_pur_pay_biz ON purchase_payments(business_id, purchase_id);

    CREATE TABLE IF NOT EXISTS purchase_returns (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      purchase_id TEXT NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      refund_amount REAL NOT NULL,
      reason TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_pur_ret_biz ON purchase_returns(business_id, purchase_id);

    CREATE TABLE IF NOT EXISTS supplier_ledger (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      purchase_id TEXT REFERENCES purchase_invoices(id) ON DELETE SET NULL,
      reference_no TEXT,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('purchase','payment','return','reversal')),
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sup_ledger_biz ON supplier_ledger(business_id, supplier_id, created_at);

    CREATE TABLE IF NOT EXISTS customer_ledger (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      invoice_id TEXT REFERENCES sales_invoices(id) ON DELETE SET NULL,
      payment_id TEXT,
      reference_no TEXT,
      entry_type TEXT NOT NULL CHECK (entry_type IN ('opening','sale','payment','return','adjustment','reversal')),
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_cust_ledger_biz ON customer_ledger(business_id, customer_id, created_at);

    CREATE TABLE IF NOT EXISTS customer_payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      unallocated_amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','upi','card','bank_transfer')),
      deposit_account TEXT,
      reference_no TEXT,
      payment_date TEXT NOT NULL,
      notes TEXT,
      recorded_by TEXT,
      recorded_by_name TEXT,
      idempotency_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_cust_pay_biz ON customer_payments(business_id, customer_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cust_pay_idem ON customer_payments(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

    CREATE TABLE IF NOT EXISTS supplier_products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      supplier_sku TEXT,
      last_purchase_rate REAL NOT NULL DEFAULT 0,
      min_order_qty INTEGER NOT NULL DEFAULT 1,
      is_preferred INTEGER NOT NULL DEFAULT 0,
      last_purchase_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (business_id, supplier_id, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_sup_prod_biz ON supplier_products(business_id, supplier_id);

    CREATE TABLE IF NOT EXISTS supplier_payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      unallocated_amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','upi','card','bank_transfer')),
      source_account TEXT,
      reference_no TEXT,
      payment_date TEXT NOT NULL,
      notes TEXT,
      recorded_by TEXT,
      recorded_by_name TEXT,
      idempotency_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sup_pay_biz ON supplier_payments(business_id, supplier_id, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sup_pay_idem ON supplier_payments(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      po_no TEXT NOT NULL,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      supplier_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('draft','pending_approval','approved','sent','partially_received','received','cancelled')),
      order_date TEXT NOT NULL,
      expected_date TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      terms TEXT,
      notes TEXT,
      approved_by TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_po_biz ON purchase_orders(business_id, supplier_id, status);

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      po_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'pcs',
      ordered_qty REAL NOT NULL,
      received_qty REAL NOT NULL DEFAULT 0,
      unit_rate REAL NOT NULL,
      gst_rate REAL NOT NULL DEFAULT 18,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
      user_id TEXT,
      user_name TEXT,
      user_role TEXT,
      module TEXT NOT NULL,
      action_type TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      transaction_ref TEXT,
      description TEXT NOT NULL,
      before_state TEXT,
      after_state TEXT,
      metadata TEXT,
      status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success','failed','denied')),
      idempotency_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_biz_date ON audit_logs(business_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_biz_mod ON audit_logs(business_id, module, action_type);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_idem ON audit_logs(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
  `);

  ensureColumns(db, "businesses", [
    { name: "currency", def: "TEXT NOT NULL DEFAULT 'INR'" },
    { name: "allow_negative_stock", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "invoice_prefix", def: "TEXT NOT NULL DEFAULT 'INV'" },
    { name: "next_invoice_seq", def: "INTEGER NOT NULL DEFAULT 1008" },
    { name: "purchase_prefix", def: "TEXT NOT NULL DEFAULT 'PUR'" },
    { name: "next_purchase_seq", def: "INTEGER NOT NULL DEFAULT 503" },
    { name: "customer_prefix", def: "TEXT NOT NULL DEFAULT 'CUST'" },
    { name: "next_customer_seq", def: "INTEGER NOT NULL DEFAULT 103" },
    { name: "supplier_prefix", def: "TEXT NOT NULL DEFAULT 'SUP'" },
    { name: "next_supplier_seq", def: "INTEGER NOT NULL DEFAULT 102" },
    { name: "po_prefix", def: "TEXT NOT NULL DEFAULT 'PO'" },
    { name: "next_po_seq", def: "INTEGER NOT NULL DEFAULT 201" },
    { name: "block_on_credit_limit", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "address", def: "TEXT" },
    { name: "phone", def: "TEXT" },
    { name: "email", def: "TEXT" },
    { name: "enabled_payment_methods", def: "TEXT NOT NULL DEFAULT '[\"cash\",\"upi\",\"card\",\"bank_transfer\"]'" },
    { name: "round_off_enabled", def: "INTEGER NOT NULL DEFAULT 1" },
  ]);

  ensureColumns(db, "suppliers", [
    { name: "supplier_code", def: "TEXT" },
    { name: "supplier_type", def: "TEXT NOT NULL DEFAULT 'distributor'" },
    { name: "category", def: "TEXT NOT NULL DEFAULT 'General'" },
    { name: "contact_person", def: "TEXT" },
    { name: "alt_phone", def: "TEXT" },
    { name: "whatsapp", def: "TEXT" },
    { name: "website", def: "TEXT" },
    { name: "business_name", def: "TEXT" },
    { name: "gst_type", def: "TEXT NOT NULL DEFAULT 'unregistered'" },
    { name: "pan", def: "TEXT" },
    { name: "tax_treatment", def: "TEXT" },
    { name: "billing_address", def: "TEXT" },
    { name: "shipping_address", def: "TEXT" },
    { name: "city", def: "TEXT" },
    { name: "district", def: "TEXT" },
    { name: "pincode", def: "TEXT" },
    { name: "country", def: "TEXT NOT NULL DEFAULT 'India'" },
    { name: "opening_balance", def: "REAL NOT NULL DEFAULT 0" },
    { name: "opening_balance_type", def: "TEXT NOT NULL DEFAULT 'payable'" },
    { name: "credit_limit", def: "REAL NOT NULL DEFAULT 0" },
    { name: "credit_period_days", def: "INTEGER NOT NULL DEFAULT 30" },
    { name: "payment_terms", def: "TEXT" },
    { name: "preferred_payment_method", def: "TEXT DEFAULT 'bank_transfer'" },
    { name: "bank_account_holder", def: "TEXT" },
    { name: "bank_name", def: "TEXT" },
    { name: "bank_account_number", def: "TEXT" },
    { name: "bank_ifsc", def: "TEXT" },
    { name: "bank_branch", def: "TEXT" },
    { name: "notes", def: "TEXT" },
    { name: "internal_remarks", def: "TEXT" },
    { name: "tags", def: "TEXT" },
    { name: "status", def: "TEXT NOT NULL DEFAULT 'active'" },
    { name: "updated_at", def: "TEXT" },
  ]);

  ensureColumns(db, "customers", [
    { name: "customer_code", def: "TEXT" },
    { name: "customer_type", def: "TEXT NOT NULL DEFAULT 'retail'" },
    { name: "alt_phone", def: "TEXT" },
    { name: "whatsapp", def: "TEXT" },
    { name: "business_name", def: "TEXT" },
    { name: "gst_type", def: "TEXT NOT NULL DEFAULT 'unregistered'" },
    { name: "pan", def: "TEXT" },
    { name: "category", def: "TEXT NOT NULL DEFAULT 'General'" },
    { name: "billing_address", def: "TEXT" },
    { name: "shipping_address", def: "TEXT" },
    { name: "city", def: "TEXT" },
    { name: "district", def: "TEXT" },
    { name: "state", def: "TEXT" },
    { name: "pincode", def: "TEXT" },
    { name: "country", def: "TEXT NOT NULL DEFAULT 'India'" },
    { name: "opening_balance", def: "REAL NOT NULL DEFAULT 0" },
    { name: "opening_balance_type", def: "TEXT NOT NULL DEFAULT 'receivable'" },
    { name: "credit_limit", def: "REAL NOT NULL DEFAULT 0" },
    { name: "credit_period_days", def: "INTEGER NOT NULL DEFAULT 30" },
    { name: "payment_terms", def: "TEXT" },
    { name: "notes", def: "TEXT" },
    { name: "tags", def: "TEXT" },
    { name: "status", def: "TEXT NOT NULL DEFAULT 'active'" },
    { name: "advance_balance", def: "REAL NOT NULL DEFAULT 0" },
    { name: "updated_at", def: "TEXT" },
  ]);

  ensureColumns(db, "suppliers", [
    { name: "address", def: "TEXT" },
    { name: "state", def: "TEXT" },
  ]);

  ensureColumns(db, "purchase_invoices", [
    { name: "supplier_phone", def: "TEXT" },
    { name: "supplier_gstin", def: "TEXT" },
    { name: "supplier_address", def: "TEXT" },
    { name: "supplier_state", def: "TEXT" },
    { name: "supplier_invoice_no", def: "TEXT" },
    { name: "reference_no", def: "TEXT" },
    { name: "subtotal", def: "REAL NOT NULL DEFAULT 0" },
    { name: "discount_type", def: "TEXT NOT NULL DEFAULT 'fixed'" },
    { name: "discount_value", def: "REAL NOT NULL DEFAULT 0" },
    { name: "discount_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "shipping_charges", def: "REAL NOT NULL DEFAULT 0" },
    { name: "cgst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "sgst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "igst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "tax_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "round_off", def: "REAL NOT NULL DEFAULT 0" },
    { name: "paid_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "balance_due", def: "REAL NOT NULL DEFAULT 0" },
    { name: "payment_status", def: "TEXT NOT NULL DEFAULT 'paid'" },
    { name: "is_interstate", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "idempotency_key", def: "TEXT" },
    { name: "created_by", def: "TEXT" },
    { name: "created_by_name", def: "TEXT" },
    { name: "updated_at", def: "TEXT" },
  ]);

  ensureColumns(db, "sales_invoices", [
    { name: "customer_phone", def: "TEXT" },
    { name: "customer_gstin", def: "TEXT" },
    { name: "customer_address", def: "TEXT" },
    { name: "discount_type", def: "TEXT NOT NULL DEFAULT 'fixed'" },
    { name: "discount_value", def: "REAL NOT NULL DEFAULT 0" },
    { name: "discount_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "shipping_charges", def: "REAL NOT NULL DEFAULT 0" },
    { name: "cgst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "sgst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "igst_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "round_off", def: "REAL NOT NULL DEFAULT 0" },
    { name: "paid_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "balance_due", def: "REAL NOT NULL DEFAULT 0" },
    { name: "payment_status", def: "TEXT NOT NULL DEFAULT 'paid'" },
    { name: "is_interstate", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "idempotency_key", def: "TEXT" },
    { name: "created_by", def: "TEXT" },
    { name: "created_by_name", def: "TEXT" },
  ]);

  ensureColumns(db, "sales_items", [
    { name: "description", def: "TEXT" },
    { name: "sku", def: "TEXT" },
    { name: "hsn_code", def: "TEXT" },
    { name: "unit", def: "TEXT NOT NULL DEFAULT 'pcs'" },
    { name: "gst_rate", def: "REAL NOT NULL DEFAULT 18" },
    { name: "tax_inclusive", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "tax_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "discount_amount", def: "REAL NOT NULL DEFAULT 0" },
    { name: "is_custom", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "returned_qty", def: "REAL NOT NULL DEFAULT 0" },
  ]);

  ensureColumns(db, "products", [
    { name: "description", def: "TEXT" },
    { name: "product_type", def: "TEXT NOT NULL DEFAULT 'goods'" },
    { name: "category", def: "TEXT NOT NULL DEFAULT 'General'" },
    { name: "brand", def: "TEXT" },
    { name: "model", def: "TEXT" },
    { name: "barcode", def: "TEXT" },
    { name: "hsn_code", def: "TEXT" },
    { name: "tax_inclusive", def: "INTEGER NOT NULL DEFAULT 0" },
    { name: "low_stock_threshold", def: "INTEGER NOT NULL DEFAULT 10" },
    { name: "image_url", def: "TEXT" },
    { name: "status", def: "TEXT NOT NULL DEFAULT 'active'" },
    { name: "updated_at", def: "TEXT" },
  ]);

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_biz_sku
      ON products(business_id, sku) WHERE is_active = 1 AND sku IS NOT NULL AND sku != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_biz_barcode
      ON products(business_id, barcode) WHERE is_active = 1 AND barcode IS NOT NULL AND barcode != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_biz_idempotency
      ON sales_invoices(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_biz_invno
      ON sales_invoices(business_id, invoice_no);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pur_biz_idempotency
      ON purchase_invoices(business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pur_biz_billno
      ON purchase_invoices(business_id, bill_no);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cust_biz_code
      ON customers(business_id, customer_code) WHERE customer_code IS NOT NULL AND customer_code != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sup_biz_code
      ON suppliers(business_id, supplier_code) WHERE supplier_code IS NOT NULL AND supplier_code != '';
  `);
}

function seedDemoData(db: DatabaseSync) {
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get("demo@meravyapar.in") as { id: string } | undefined;
  if (existing) return;

  const userId = "usr_demo_owner";
  const bizId1 = "biz_sharma_mart";
  const bizId2 = "biz_sharma_wholesale";

  db.prepare(
    "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
  ).run(userId, "Vinkal Prajapati", "demo@meravyapar.in", hashPasswordSync("Demo@1234"));

  db.prepare(
    "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, ?)"
  ).run(bizId1, "Sharma Retail & Electronics", "07AABCS1429B1ZS", "free");

  db.prepare(
    "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, ?)"
  ).run(bizId2, "Sharma Wholesale Hub", "07AABCS1429B2ZR", "pro");

  db.prepare(
    "INSERT INTO business_members (id, business_id, user_id, role) VALUES (?, ?, ?, ?)"
  ).run("mem_1", bizId1, userId, "owner");

  db.prepare(
    "INSERT INTO business_members (id, business_id, user_id, role) VALUES (?, ?, ?, ?)"
  ).run("mem_2", bizId2, userId, "owner");

  const products = [
    { id: "prd_1", name: "Mobile Phone Cover", sku: "MPC-101", unit: "pcs", sale: 390, cost: 220, stock: 185 },
    { id: "prd_2", name: "USB-C Fast Cable", sku: "USB-204", unit: "pcs", sale: 295, cost: 165, stock: 240 },
    { id: "prd_3", name: "10000mAh Power Bank", sku: "PBK-309", unit: "pcs", sale: 785, cost: 520, stock: 64 },
    { id: "prd_4", name: "Wireless Earphones", sku: "EAR-412", unit: "pcs", sale: 350, cost: 210, stock: 98 },
    { id: "prd_5", name: "Tempered Glass Guard", sku: "TGG-515", unit: "pcs", sale: 150, cost: 65, stock: 255 },
  ];

  const insertProd = db.prepare(
    "INSERT INTO products (id, business_id, name, sku, unit, sale_price, cost_price, gst_rate, stock_qty) VALUES (?, ?, ?, ?, ?, ?, ?, 18, ?)"
  );
  for (const p of products) {
    insertProd.run(p.id, bizId1, p.name, p.sku, p.unit, p.sale, p.cost, p.stock);
  }

  db.prepare(
    "INSERT INTO customers (id, business_id, name, phone, email, balance) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("cus_1", bizId1, "Rahul Kumar", "+91 98110 22334", "rahul.k@example.in", 0);
  db.prepare(
    "INSERT INTO customers (id, business_id, name, phone, email, balance) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("cus_2", bizId1, "Anita Verma", "+91 98220 44556", "anita.v@example.in", 2450);

  db.prepare(
    "INSERT INTO suppliers (id, business_id, name, phone, email, balance) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("sup_1", bizId1, "Metro Tech Distributors", "+91 98765 11223", "orders@metrotech.in", 8750);

  // Relative dates anchored around today so Last 7 Days / Today / This Month always show real data
  const today = new Date();
  const fmt = (daysAgo: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };

  const salesSeed = [
    { id: "inv_1", no: "INV-1001", custId: "cus_1", cust: "Rahul Kumar", daysAgo: 0, prd: products[0], qty: 12 },
    { id: "inv_2", no: "INV-1002", custId: "cus_2", cust: "Anita Verma", daysAgo: 1, prd: products[2], qty: 10 },
    { id: "inv_3", no: "INV-1003", custId: "cus_1", cust: "Rahul Kumar", daysAgo: 2, prd: products[1], qty: 20 },
    { id: "inv_4", no: "INV-1004", custId: "cus_2", cust: "Anita Verma", daysAgo: 3, prd: products[3], qty: 18 },
    { id: "inv_5", no: "INV-1005", custId: "cus_1", cust: "Rahul Kumar", daysAgo: 5, prd: products[0], qty: 20 },
    { id: "inv_6", no: "INV-1006", custId: "cus_2", cust: "Anita Verma", daysAgo: 9, prd: products[4], qty: 30 },
    { id: "inv_7", no: "INV-1007", custId: "cus_1", cust: "Rahul Kumar", daysAgo: 12, prd: products[1], qty: 16 },
  ];

  const insertSale = db.prepare(
    "INSERT INTO sales_invoices (id, business_id, invoice_no, customer_id, customer_name, status, subtotal, tax_amount, return_amount, total_amount, invoice_date, due_date) VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?, 0, ?, ?, ?)"
  );
  const insertSaleItem = db.prepare(
    "INSERT INTO sales_items (id, business_id, invoice_id, product_id, product_name, quantity, unit_price, cost_price, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );

  for (const s of salesSeed) {
    const lineTotal = s.prd.sale * s.qty;
    const tax = Math.round(lineTotal * 0.18);
    const total = lineTotal + tax;
    const invDate = fmt(s.daysAgo);
    const dueDate = fmt(s.daysAgo - 7);
    insertSale.run(s.id, bizId1, s.no, s.custId, s.cust, lineTotal, tax, total, invDate, dueDate);
    insertSaleItem.run(
      `si_${s.id}`,
      bizId1,
      s.id,
      s.prd.id,
      s.prd.name,
      s.qty,
      s.prd.sale,
      s.prd.cost,
      lineTotal
    );
  }

  db.prepare(
    "INSERT INTO purchase_invoices (id, business_id, bill_no, supplier_id, supplier_name, status, return_amount, total_amount, bill_date, due_date) VALUES (?, ?, ?, ?, ?, 'confirmed', 0, ?, ?, ?)"
  ).run("pur_1", bizId1, "PUR-501", "sup_1", "Metro Tech Distributors", 18500, fmt(1), fmt(-5));

  db.prepare(
    "INSERT INTO purchase_invoices (id, business_id, bill_no, supplier_id, supplier_name, status, return_amount, total_amount, bill_date, due_date) VALUES (?, ?, ?, ?, ?, 'confirmed', 0, ?, ?, ?)"
  ).run("pur_2", bizId1, "PUR-502", "sup_1", "Metro Tech Distributors", 13700, fmt(4), fmt(-2));

  db.prepare(
    "INSERT INTO expenses (id, business_id, title, amount, expense_date) VALUES (?, ?, ?, ?, ?)"
  ).run("exp_1", bizId1, "Store Electricity & Internet", 2200, fmt(2));

  db.prepare(
    "INSERT INTO notifications (id, business_id, title, message, category, is_read) VALUES (?, ?, ?, ?, ?, 0)"
  ).run("not_1", bizId1, "Low Stock Alert", "10000mAh Power Bank stock is at 64 pcs.", "warning");
  db.prepare(
    "INSERT INTO notifications (id, business_id, title, message, category, is_read) VALUES (?, ?, ?, ?, ?, 0)"
  ).run("not_2", bizId1, "Payment Due Reminder", "Supplier bill PUR-501 due in 5 days.", "info");

  db.prepare(
    "INSERT INTO activities (id, business_id, type, title, entity_name, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-10 minutes'))"
  ).run("act_1", bizId1, "sale", "New Sale", "INV-1001 • Rahul Kumar", 5522);
  db.prepare(
    "INSERT INTO activities (id, business_id, type, title, entity_name, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-1 hour'))"
  ).run("act_2", bizId1, "purchase", "New Purchase", "PUR-501 • Metro Tech Distributors", 18500);
  db.prepare(
    "INSERT INTO activities (id, business_id, type, title, entity_name, amount, created_at) VALUES (?, ?, ?, ?, ?, NULL, datetime('now', '-2 hours'))"
  ).run("act_3", bizId1, "stock", "Stock Updated", "Mobile Phone Cover (+50)");
  db.prepare(
    "INSERT INTO activities (id, business_id, type, title, entity_name, amount, created_at) VALUES (?, ?, ?, ?, ?, NULL, datetime('now', '-3 hours'))"
  ).run("act_4", bizId1, "customer", "New Customer", "Rahul Kumar");

  db.prepare(
    "INSERT INTO calendar_events (id, business_id, title, event_date, event_type) VALUES (?, ?, ?, ?, ?)"
  ).run("cal_1", bizId1, "GST Return Filing Reminder", fmt(-3), "tax");
  db.prepare(
    "INSERT INTO calendar_events (id, business_id, title, event_date, event_type) VALUES (?, ?, ?, ?, ?)"
  ).run("cal_2", bizId1, "Supplier Payment Due: Metro Tech", fmt(0), "payment");
}

export function getDb(): DatabaseSync {
  if (!globalThis.__mvDb) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const db = new DatabaseSync(DB_PATH);
    initSchema(db);
    seedDemoData(db);
    globalThis.__mvDb = db;
  }
  return globalThis.__mvDb;
}
