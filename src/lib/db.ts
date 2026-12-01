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

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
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
