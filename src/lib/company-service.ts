import crypto from "node:crypto";
import { getDb } from "./db";
import { createSession, hashPassword, verifyPassword } from "./auth";
import { initializeBusinessAccounting } from "./accounting-engine";
import { recordAuditEvent } from "./audit-service";
import { validateGstinFormat } from "./gst-engine";

export function registerCompany(input: {
  companyName: string;
  businessType?: string;
  ownerName: string;
  phone?: string;
  email: string;
  website?: string;
  gstRegType?: string;
  gstin?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  adminUserId?: string;
  password: string;
  primaryWarehouseName?: string;
  currency?: string;
  financialYear?: string;
}) {
  const companyName = input.companyName?.trim();
  const adminName = input.adminName?.trim() || input.ownerName?.trim();
  const adminEmail = (input.adminEmail || input.email)?.trim().toLowerCase();
  const password = input.password ?? "";

  if (!companyName || !adminName || !adminEmail || password.length < 6) {
    throw new Error(
      "Company name, administrator name, valid email, and password (min 6 chars) are required."
    );
  }
  if (input.gstin && !validateGstinFormat(input.gstin).validFormat) {
    throw new Error("Invalid GSTIN format.");
  }
  if (input.pincode && !/^\d{6}$/.test(input.pincode.trim())) {
    throw new Error("PIN code must be 6 digits.");
  }

  const db = getDb();
  const existingUser = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(adminEmail);
  if (existingUser) {
    throw new Error("An account with this administrator email already exists.");
  }

  const companyId = `biz_${crypto.randomUUID()}`;
  const companyCode = `CMP-${crypto.randomInt(1000, 9999)}`;
  const userId = `usr_${crypto.randomUUID()}`;
  const warehouseId = `wh_${crypto.randomUUID()}`;
  const whName = input.primaryWarehouseName?.trim() || "Main Factory Warehouse";

  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, adminName, adminEmail, hashPassword(password));

    db.prepare(
      `INSERT INTO businesses (
         id, name, gstin, plan, currency, owner_name, business_type, phone, email,
         address, city, state, pincode, country, financial_year, website,
         account_model, company_code
       ) VALUES (?, ?, ?, 'pro', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'company', ?)`
    ).run(
      companyId,
      companyName,
      input.gstin?.trim().toUpperCase() || null,
      input.currency || "INR",
      input.ownerName?.trim() || adminName,
      input.businessType || "manufacturer",
      input.phone?.trim() || input.adminPhone?.trim() || null,
      input.email?.trim().toLowerCase() || adminEmail,
      input.address?.trim() || null,
      input.city?.trim() || null,
      input.state?.trim() || null,
      input.pincode?.trim() || null,
      input.country || "India",
      input.financialYear || "2026-27",
      input.website?.trim() || null,
      companyCode
    );

    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, 'owner', 1)"
    ).run(`mem_${crypto.randomUUID()}`, companyId, userId);

    db.prepare(
      `INSERT INTO warehouses (id, company_business_id, name, code, address, city, state, is_primary, is_active)
       VALUES (?, ?, ?, 'WH-01', ?, ?, ?, 1, 1)`
    ).run(
      warehouseId,
      companyId,
      whName,
      input.address?.trim() || null,
      input.city?.trim() || null,
      input.state?.trim() || null
    );

    initializeBusinessAccounting(db, companyId);

    recordAuditEvent(db, {
      businessId: companyId,
      userId,
      userName: adminName,
      userRole: "owner",
      module: "security",
      actionType: "Company Registered",
      entityType: "company",
      entityId: companyId,
      transactionRef: companyCode,
      description: `Registered company ${companyName} (${companyCode}) with primary warehouse ${whName}`,
    });

    db.exec("COMMIT");
    const sessionId = createSession(userId, companyId);
    return { companyId, companyCode, userId, warehouseId, sessionId };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function authenticateCompanyAdmin(input: {
  companyCode?: string;
  adminIdOrEmail: string;
  password: string;
}) {
  const code = input.companyCode?.trim().toUpperCase() || "";
  const ident = input.adminIdOrEmail?.trim().toLowerCase();
  if (!ident || !input.password) {
    throw new Error("Administrator Email/ID and password are required.");
  }

  const db = getDb();
  let company: { id: string; name: string; company_code: string | null } | undefined;
  let user:
    | {
        id: string;
        name: string;
        email: string;
        password_hash: string;
        role: string;
        is_active: number;
      }
    | undefined;

  if (code) {
    company = db
      .prepare(
        "SELECT id, name, company_code FROM businesses WHERE UPPER(company_code) = ? AND account_model = 'company'"
      )
      .get(code) as typeof company;
    if (!company) {
      throw new Error("Invalid Company ID.");
    }
    user = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.password_hash, bm.role, COALESCE(bm.is_active, 1) as is_active
         FROM business_members bm
         JOIN users u ON u.id = bm.user_id
         WHERE bm.business_id = ? AND (LOWER(u.email) = ? OR LOWER(u.id) = ?)
         LIMIT 1`
      )
      .get(company.id, ident, ident) as typeof user;
  } else {
    const match = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.password_hash, bm.role, COALESCE(bm.is_active, 1) as is_active,
                b.id as biz_id, b.name as biz_name, b.company_code as biz_code
         FROM business_members bm
         JOIN users u ON u.id = bm.user_id
         JOIN businesses b ON b.id = bm.business_id
         WHERE (LOWER(u.email) = ? OR LOWER(u.id) = ?)
           AND bm.role IN ('owner', 'admin')
         ORDER BY CASE WHEN b.account_model = 'company' THEN 0 ELSE 1 END, b.created_at ASC
         LIMIT 1`
      )
      .get(ident, ident) as
      | {
          id: string;
          name: string;
          email: string;
          password_hash: string;
          role: string;
          is_active: number;
          biz_id: string;
          biz_name: string;
          biz_code: string | null;
        }
      | undefined;
    if (match) {
      user = match;
      company = { id: match.biz_id, name: match.biz_name, company_code: match.biz_code };
    }
  }

  if (!company || !user || !verifyPassword(input.password, user.password_hash)) {
    throw new Error("Invalid administrator credentials.");
  }
  if (user.is_active !== 1) {
    throw new Error("Administrator account is suspended.");
  }
  if (user.role !== "owner" && user.role !== "admin") {
    throw new Error("Only authorized Company Administrators can access the Factory Portal.");
  }

  const sessionId = createSession(user.id, company.id);
  recordAuditEvent(db, {
    businessId: company.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    module: "security",
    actionType: "Company Admin Login",
    entityType: "session",
    entityId: sessionId,
    transactionRef: company.company_code || company.id,
    description: `${user.email} logged into Company Portal`,
  });

  return { sessionId, companyId: company.id, redirectTo: "/company" };
}

export function authenticateCompanyShop(input: {
  companyCode?: string;
  shopOrEmployeeId: string;
  password: string;
}) {
  const code = input.companyCode?.trim().toUpperCase() || "";
  const empId = input.shopOrEmployeeId?.trim().toUpperCase();
  if (!empId || !input.password) {
    throw new Error("Branch Login ID and password are required.");
  }

  const db = getDb();
  const cred = (
    code
      ? db
          .prepare(
            `SELECT c.*, b.status as branch_status, b.shop_name
             FROM company_shop_credentials c
             JOIN company_branches b ON b.id = c.branch_id
             WHERE UPPER(c.company_code) = ? AND (UPPER(c.employee_id) = ? OR UPPER(c.shop_code) = ?)
             LIMIT 1`
          )
          .get(code, empId, empId)
      : db
          .prepare(
            `SELECT c.*, b.status as branch_status, b.shop_name
             FROM company_shop_credentials c
             JOIN company_branches b ON b.id = c.branch_id
             WHERE UPPER(c.employee_id) = ? OR UPPER(c.shop_code) = ?
             LIMIT 1`
          )
          .get(empId, empId)
  ) as
    | {
        id: string;
        company_business_id: string;
        branch_id: string;
        shop_business_id: string;
        user_id: string;
        employee_id: string;
        password_hash: string;
        role: string;
        is_active: number;
        branch_status: string;
        shop_name: string;
      }
    | undefined;

  if (!cred || !verifyPassword(input.password, cred.password_hash)) {
    throw new Error("Invalid company shop credentials.");
  }
  if (cred.is_active !== 1 || cred.branch_status !== "active") {
    throw new Error("This shop's company access has been deactivated or revoked.");
  }

  db.prepare(
    "UPDATE company_shop_credentials SET last_login_at = datetime('now') WHERE id = ?"
  ).run(cred.id);

  const sessionId = createSession(cred.user_id, cred.shop_business_id);
  recordAuditEvent(db, {
    businessId: cred.company_business_id,
    userId: cred.user_id,
    userName: cred.shop_name,
    userRole: cred.role,
    module: "security",
    actionType: "Company Shop Login",
    entityType: "company_branch",
    entityId: cred.branch_id,
    transactionRef: cred.employee_id,
    description: `Shop ${cred.shop_name} logged in with ${cred.employee_id}`,
  });

  return { sessionId, shopBusinessId: cred.shop_business_id, redirectTo: "/dashboard" };
}

export function listWarehouses(companyBusinessId: string): Array<Record<string, unknown>> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT w.*, COALESCE(SUM(ws.quantity), 0) as total_stock
       FROM warehouses w
       LEFT JOIN warehouse_stock ws ON ws.warehouse_id = w.id
       WHERE w.company_business_id = ? AND w.is_active = 1
       GROUP BY w.id
       ORDER BY w.is_primary DESC, w.name ASC`
    )
    .all(companyBusinessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createWarehouse(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  input: { name: string; code?: string; address?: string; city?: string; state?: string }
) {
  const name = input.name?.trim();
  if (!name) throw new Error("Warehouse name is required.");
  const db = getDb();
  const existingCount = (
    db
      .prepare("SELECT COUNT(*) as cnt FROM warehouses WHERE company_business_id = ?")
      .get(companyBusinessId) as { cnt: number }
  ).cnt;
  const code = input.code?.trim().toUpperCase() || `WH-${String(existingCount + 1).padStart(2, "0")}`;
  const id = `wh_${crypto.randomUUID()}`;

  db.prepare(
    `INSERT INTO warehouses (id, company_business_id, name, code, address, city, state, is_primary, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    id,
    companyBusinessId,
    name,
    code,
    input.address?.trim() || null,
    input.city?.trim() || null,
    input.state?.trim() || null,
    existingCount === 0 ? 1 : 0
  );

  recordAuditEvent(db, {
    businessId: companyBusinessId,
    userId: actorId,
    userName: actorName,
    userRole: actorRole,
    module: "inventory",
    actionType: "Warehouse Created",
    entityType: "warehouse",
    entityId: id,
    description: `Created warehouse ${name} (${code})`,
  });

  return { id, name, code };
}

export function listCompanyBranches(companyBusinessId: string): Array<Record<string, unknown>> {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const rows = db
    .prepare(
      `SELECT cb.*, csc.employee_id, csc.is_active as cred_active, csc.last_login_at,
              w.name as warehouse_name
       FROM company_branches cb
       LEFT JOIN company_shop_credentials csc ON csc.branch_id = cb.id
       LEFT JOIN warehouses w ON w.id = cb.assigned_warehouse_id
       WHERE cb.company_business_id = ?
       ORDER BY cb.created_at DESC`
    )
    .all(companyBusinessId) as Array<Record<string, unknown>>;

  return rows.map((b) => {
    const shopBizId = String(b.shop_business_id);
    const inv = db
      .prepare(
        `SELECT COUNT(*) as total_products,
                COALESCE(SUM(stock_qty), 0) as total_qty,
                COALESCE(SUM(stock_qty * cost_price), 0) as stock_value,
                SUM(CASE WHEN stock_qty <= low_stock_threshold THEN 1 ELSE 0 END) as low_stock
         FROM products WHERE business_id = ? AND is_active = 1`
      )
      .get(shopBizId) as {
      total_products: number;
      total_qty: number;
      stock_value: number;
      low_stock: number | null;
    };

    const todaySales = (
      db
        .prepare(
          "SELECT COALESCE(SUM(total_amount - return_amount), 0) as s FROM sales_invoices WHERE business_id = ? AND status = 'confirmed' AND invoice_date = ?"
        )
        .get(shopBizId, today) as { s: number }
    ).s;

    const monthlySales = (
      db
        .prepare(
          "SELECT COALESCE(SUM(total_amount - return_amount), 0) as s FROM sales_invoices WHERE business_id = ? AND status = 'confirmed' AND invoice_date >= ?"
        )
        .get(shopBizId, monthStart) as { s: number }
    ).s;

    return {
      ...b,
      total_products: inv.total_products ?? 0,
      total_qty: inv.total_qty ?? 0,
      stock_value: Math.round((inv.stock_value ?? 0) * 100) / 100,
      low_stock_items: inv.low_stock ?? 0,
      today_sales: Math.round(todaySales * 100) / 100,
      monthly_sales: Math.round(monthlySales * 100) / 100,
    };
  });
}

export function createCompanyBranch(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  input: {
    shopName: string;
    shopCode?: string;
    shopType?: string;
    branchManager?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    assignedWarehouseId?: string;
    employeeId?: string;
    password: string;
  }
) {
  if (!input.shopName?.trim() || !input.password || input.password.length < 6) {
    throw new Error("Shop name and a password (min 6 characters) are required.");
  }

  const db = getDb();
  const company = db
    .prepare("SELECT id, name, company_code, currency FROM businesses WHERE id = ?")
    .get(companyBusinessId) as
    | { id: string; name: string; company_code: string | null; currency: string }
    | undefined;
  if (!company) throw new Error("Company not found.");

  const companyCode = company.company_code || `CMP-${crypto.randomInt(1000, 9999)}`;
  if (!company.company_code) {
    db.prepare("UPDATE businesses SET company_code = ?, account_model = 'company' WHERE id = ?").run(
      companyCode,
      companyBusinessId
    );
  }

  const shopCode = (
    input.shopCode?.trim() || `SHP-${crypto.randomInt(100, 999)}`
  ).toUpperCase();

  let employeeId = input.employeeId?.trim().toUpperCase() || "";
  if (employeeId) {
    if (!/^[A-Z]{4}[0-9]{4}$/.test(employeeId)) {
      throw new Error("Branch Login ID must be 4 English letters followed by 4 digits (e.g. SHOP1001).");
    }
    const existingCred = db
      .prepare("SELECT id FROM company_shop_credentials WHERE UPPER(employee_id) = ? LIMIT 1")
      .get(employeeId);
    if (existingCred) {
      throw new Error(`Branch Login ID "${employeeId}" is already in use.`);
    }
  } else {
    const lettersOnly = input.shopName.replace(/[^A-Za-z]/g, "").toUpperCase();
    const prefix = (lettersOnly + "SHOP").slice(0, 4);
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `${prefix}${crypto.randomInt(1000, 9999)}`;
      const exists = db
        .prepare("SELECT id FROM company_shop_credentials WHERE UPPER(employee_id) = ? LIMIT 1")
        .get(candidate);
      if (!exists) {
        employeeId = candidate;
        break;
      }
    }
    if (!employeeId) {
      employeeId = `${prefix}${String(Date.now()).slice(-4)}`;
    }
  }
  const shopBusinessId = `biz_${crypto.randomUUID()}`;
  const branchId = `brn_${crypto.randomUUID()}`;
  const credId = `cred_${crypto.randomUUID()}`;
  const userId = `usr_${crypto.randomUUID()}`;
  const shopEmail =
    input.email?.trim().toLowerCase() ||
    `${shopCode.toLowerCase()}.${companyCode.toLowerCase()}@shop.meravyapar.internal`;

  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(
      userId,
      input.branchManager?.trim() || `${input.shopName.trim()} Manager`,
      shopEmail,
      hashPassword(input.password)
    );

    db.prepare(
      `INSERT INTO businesses (
         id, name, plan, currency, owner_name, business_type, phone, email,
         address, city, state, pincode, account_model, parent_company_id
       ) VALUES (?, ?, 'pro', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'company_shop', ?)`
    ).run(
      shopBusinessId,
      input.shopName.trim(),
      company.currency || "INR",
      input.branchManager?.trim() || null,
      input.shopType || "retail",
      input.phone?.trim() || null,
      shopEmail,
      input.address?.trim() || null,
      input.city?.trim() || null,
      input.state?.trim() || null,
      input.pincode?.trim() || null,
      companyBusinessId
    );

    db.prepare(
      "INSERT INTO business_members (id, business_id, user_id, role, is_active) VALUES (?, ?, ?, 'manager', 1)"
    ).run(`mem_${crypto.randomUUID()}`, shopBusinessId, userId);

    initializeBusinessAccounting(db, shopBusinessId);

    db.prepare(
      `INSERT INTO company_branches (
         id, company_business_id, shop_business_id, shop_code, shop_name,
         shop_type, branch_manager, phone, email, address, city, state,
         pincode, opening_date, assigned_warehouse_id, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
    ).run(
      branchId,
      companyBusinessId,
      shopBusinessId,
      shopCode,
      input.shopName.trim(),
      input.shopType || "retail",
      input.branchManager?.trim() || null,
      input.phone?.trim() || null,
      shopEmail,
      input.address?.trim() || null,
      input.city?.trim() || null,
      input.state?.trim() || null,
      input.pincode?.trim() || null,
      new Date().toISOString().slice(0, 10),
      input.assignedWarehouseId || null
    );

    db.prepare(
      `INSERT INTO company_shop_credentials (
         id, company_business_id, branch_id, shop_business_id, user_id,
         company_code, shop_code, employee_id, password_hash, role, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manager', 1)`
    ).run(
      credId,
      companyBusinessId,
      branchId,
      shopBusinessId,
      userId,
      companyCode,
      shopCode,
      employeeId,
      hashPassword(input.password)
    );

    recordAuditEvent(db, {
      businessId: companyBusinessId,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      module: "staff",
      actionType: "Company Shop Created",
      entityType: "company_branch",
      entityId: branchId,
      transactionRef: shopCode,
      description: `Created shop ${input.shopName.trim()} (${shopCode}) with login ID ${employeeId}`,
    });

    db.exec("COMMIT");
    return { branchId, shopBusinessId, companyCode, shopCode, employeeId };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function toggleBranchAccess(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  branchId: string,
  active: boolean
) {
  const db = getDb();
  const branch = db
    .prepare(
      "SELECT * FROM company_branches WHERE id = ? AND company_business_id = ?"
    )
    .get(branchId, companyBusinessId) as Record<string, unknown> | undefined;
  if (!branch) throw new Error("Shop branch not found.");

  const shopBizId = String(branch.shop_business_id);

  db.prepare(
    "UPDATE company_branches SET status = ? WHERE id = ? AND company_business_id = ?"
  ).run(active ? "active" : "inactive", branchId, companyBusinessId);

  db.prepare(
    "UPDATE company_shop_credentials SET is_active = ? WHERE branch_id = ? AND company_business_id = ?"
  ).run(active ? 1 : 0, branchId, companyBusinessId);

  db.prepare(
    "UPDATE business_members SET is_active = ?, updated_at = datetime('now') WHERE business_id = ?"
  ).run(active ? 1 : 0, shopBizId);

  if (!active) {
    db.prepare("DELETE FROM sessions WHERE active_business_id = ?").run(shopBizId);
  }

  recordAuditEvent(db, {
    businessId: companyBusinessId,
    userId: actorId,
    userName: actorName,
    userRole: actorRole,
    module: "security",
    actionType: active ? "Shop Access Restored" : "Shop Access Revoked",
    entityType: "company_branch",
    entityId: branchId,
    description: `${active ? "Activated" : "Revoked"} access for ${String(branch.shop_name)}`,
  });
}

export function adjustWarehouseStock(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  input: {
    warehouseId: string;
    productId: string;
    quantityChange: number;
    reason?: string;
  }
) {
  const qtyChange = Math.trunc(Number(input.quantityChange));
  if (!Number.isFinite(qtyChange) || qtyChange === 0) {
    throw new Error("Non-zero quantity change is required.");
  }

  const db = getDb();
  const wh = db
    .prepare("SELECT id, name FROM warehouses WHERE id = ? AND company_business_id = ?")
    .get(input.warehouseId, companyBusinessId) as { id: string; name: string } | undefined;
  if (!wh) throw new Error("Warehouse not found.");

  const prod = db
    .prepare("SELECT id, name, sku FROM products WHERE id = ? AND business_id = ? AND is_active = 1")
    .get(input.productId, companyBusinessId) as { id: string; name: string; sku: string } | undefined;
  if (!prod) throw new Error("Central catalog product not found.");

  const curRow = db
    .prepare("SELECT id, quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ?")
    .get(wh.id, prod.id) as { id: string; quantity: number } | undefined;
  const curQty = curRow?.quantity ?? 0;
  const nextQty = curQty + qtyChange;
  if (nextQty < 0) {
    throw new Error(`Insufficient warehouse stock (${curQty} available).`);
  }

  db.exec("BEGIN");
  try {
    if (curRow) {
      db.prepare(
        "UPDATE warehouse_stock SET quantity = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(nextQty, curRow.id);
    } else {
      db.prepare(
        "INSERT INTO warehouse_stock (id, company_business_id, warehouse_id, product_id, quantity) VALUES (?, ?, ?, ?, ?)"
      ).run(`whs_${crypto.randomUUID()}`, companyBusinessId, wh.id, prod.id, nextQty);
    }

    recordAuditEvent(db, {
      businessId: companyBusinessId,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      module: "inventory",
      actionType: "Warehouse Stock Updated",
      entityType: "warehouse_stock",
      entityId: prod.id,
      description: `${wh.name}: ${prod.name} (${curQty} -> ${nextQty})`,
      beforeState: { quantity: curQty },
      afterState: { quantity: nextQty, reason: input.reason || "Adjustment" },
    });

    db.exec("COMMIT");
    return { warehouseId: wh.id, productId: prod.id, quantity: nextQty };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function getCentralInventory(companyBusinessId: string) {
  const db = getDb();
  const products = db
    .prepare(
      `SELECT id, name, sku, barcode, category, unit, sale_price, cost_price, low_stock_threshold
       FROM products WHERE business_id = ? AND is_active = 1 ORDER BY name ASC`
    )
    .all(companyBusinessId) as Array<Record<string, unknown>>;

  const whList = listWarehouses(companyBusinessId);
  const branches = db
    .prepare(
      "SELECT id, shop_business_id, shop_name, shop_code FROM company_branches WHERE company_business_id = ?"
    )
    .all(companyBusinessId) as Array<{
    id: string;
    shop_business_id: string;
    shop_name: string;
    shop_code: string;
  }>;

  return products.map((p) => {
    const pid = String(p.id);
    const sku = String(p.sku);

    const whRows = db
      .prepare(
        `SELECT ws.warehouse_id, w.name as warehouse_name, ws.quantity
         FROM warehouse_stock ws
         JOIN warehouses w ON w.id = ws.warehouse_id
         WHERE ws.company_business_id = ? AND ws.product_id = ?`
      )
      .all(companyBusinessId, pid) as Array<{
      warehouse_id: string;
      warehouse_name: string;
      quantity: number;
    }>;

    const warehouseStock = whRows.reduce((s, r) => s + Number(r.quantity || 0), 0);

    const shopBreakdown = branches.map((b) => {
      const sp = db
        .prepare(
          "SELECT stock_qty, low_stock_threshold FROM products WHERE business_id = ? AND sku = ? AND is_active = 1 LIMIT 1"
        )
        .get(b.shop_business_id, sku) as
        | { stock_qty: number; low_stock_threshold: number }
        | undefined;
      return {
        branchId: b.id,
        shopBusinessId: b.shop_business_id,
        shopName: b.shop_name,
        shopCode: b.shop_code,
        quantity: sp?.stock_qty ?? 0,
      };
    });

    const shopStock = shopBreakdown.reduce((s, r) => s + r.quantity, 0);
    const consolidatedStock = warehouseStock + shopStock;

    return {
      ...p,
      warehouseStock,
      shopStock,
      consolidatedStock,
      warehouseBreakdown: whList.map((w) => ({
        warehouseId: String(w.id),
        warehouseName: String(w.name),
        quantity:
          whRows.find((r) => r.warehouse_id === String(w.id))?.quantity ?? 0,
      })),
      shopBreakdown,
    };
  });
}

export function createStockTransfer(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  input: {
    sourceType: "warehouse" | "shop";
    sourceId: string;
    destinationType: "warehouse" | "shop";
    destinationId: string;
    transferDate?: string;
    notes?: string;
    items: Array<{ productId: string; quantity: number }>;
    idempotencyKey?: string;
  }
) {
  const db = getDb();
  if (input.idempotencyKey) {
    const dup = db
      .prepare(
        "SELECT id, transfer_no, status FROM stock_transfers WHERE company_business_id = ? AND idempotency_key = ?"
      )
      .get(companyBusinessId, input.idempotencyKey) as
      | { id: string; transfer_no: string; status: string }
      | undefined;
    if (dup) return { ...dup, idempotentHit: true };
  }

  if (input.sourceId === input.destinationId && input.sourceType === input.destinationType) {
    throw new Error("Source and destination cannot be the same location.");
  }
  if (!input.items || input.items.length === 0) {
    throw new Error("At least one transfer item is required.");
  }

  const resolveLoc = (type: "warehouse" | "shop", id: string) => {
    if (type === "warehouse") {
      const w = db
        .prepare("SELECT id, name FROM warehouses WHERE id = ? AND company_business_id = ?")
        .get(id, companyBusinessId) as { id: string; name: string } | undefined;
      if (!w) throw new Error("Warehouse location not found.");
      return w.name;
    }
    const b = db
      .prepare(
        "SELECT id, shop_name FROM company_branches WHERE (id = ? OR shop_business_id = ?) AND company_business_id = ?"
      )
      .get(id, id, companyBusinessId) as { id: string; shop_name: string } | undefined;
    if (!b) throw new Error("Shop location not found.");
    return b.shop_name;
  };

  const sourceName = resolveLoc(input.sourceType, input.sourceId);
  const destinationName = resolveLoc(input.destinationType, input.destinationId);

  const cnt = (
    db
      .prepare("SELECT COUNT(*) as c FROM stock_transfers WHERE company_business_id = ?")
      .get(companyBusinessId) as { c: number }
  ).c;
  const transferNo = `TRF-${1001 + cnt}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const transferId = `trf_${crypto.randomUUID()}`;

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO stock_transfers (
         id, company_business_id, transfer_no, source_type, source_id, source_name,
         destination_type, destination_id, destination_name, transfer_date,
         status, notes, idempotency_key, created_by, created_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?, ?)`
    ).run(
      transferId,
      companyBusinessId,
      transferNo,
      input.sourceType,
      input.sourceId,
      sourceName,
      input.destinationType,
      input.destinationId,
      destinationName,
      input.transferDate || new Date().toISOString().slice(0, 10),
      input.notes ?? null,
      input.idempotencyKey ?? null,
      actorId,
      actorName
    );

    const insItem = db.prepare(
      `INSERT INTO stock_transfer_items (
         id, transfer_id, product_id, product_name, sku, requested_qty
       ) VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const it of input.items) {
      const qty = Math.trunc(Number(it.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error("Transfer quantity must be greater than zero.");
      }
      const prod = db
        .prepare("SELECT id, name, sku FROM products WHERE id = ? AND business_id = ?")
        .get(it.productId, companyBusinessId) as
        | { id: string; name: string; sku: string }
        | undefined;
      if (!prod) throw new Error("Central product not found.");
      insItem.run(
        `trfi_${crypto.randomUUID()}`,
        transferId,
        prod.id,
        prod.name,
        prod.sku,
        qty
      );
    }

    recordAuditEvent(db, {
      businessId: companyBusinessId,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      module: "inventory",
      actionType: "Stock Transfer Created",
      entityType: "stock_transfer",
      entityId: transferId,
      transactionRef: transferNo,
      description: `Created transfer ${transferNo}: ${sourceName} -> ${destinationName}`,
    });

    db.exec("COMMIT");
    return { id: transferId, transfer_no: transferNo, status: "pending_approval", idempotentHit: false };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function approveAndDispatchTransfer(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  transferId: string
) {
  const db = getDb();
  const trf = db
    .prepare("SELECT * FROM stock_transfers WHERE id = ? AND company_business_id = ?")
    .get(transferId, companyBusinessId) as Record<string, unknown> | undefined;
  if (!trf) throw new Error("Stock transfer not found.");
  if (trf.status !== "pending_approval" && trf.status !== "approved" && trf.status !== "draft") {
    throw new Error(`Cannot dispatch transfer in status "${String(trf.status)}".`);
  }

  const items = db
    .prepare("SELECT * FROM stock_transfer_items WHERE transfer_id = ?")
    .all(transferId) as Array<{
    id: string;
    product_id: string;
    product_name: string;
    sku: string;
    requested_qty: number;
  }>;

  db.exec("BEGIN");
  try {
    for (const item of items) {
      if (trf.source_type === "warehouse") {
        const ws = db
          .prepare("SELECT id, quantity FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? AND company_business_id = ?")
          .get(String(trf.source_id), item.product_id, companyBusinessId) as
          | { id: string; quantity: number }
          | undefined;
        const avail = ws?.quantity ?? 0;
        if (avail < item.requested_qty) {
          throw new Error(
            `Insufficient warehouse stock for ${item.product_name} (${avail} available, ${item.requested_qty} requested).`
          );
        }
        db.prepare(
          "UPDATE warehouse_stock SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ? AND company_business_id = ?"
        ).run(item.requested_qty, ws!.id, companyBusinessId);
      } else {
        const branch = db
          .prepare("SELECT shop_business_id FROM company_branches WHERE (id = ? OR shop_business_id = ?) AND company_business_id = ?")
          .get(String(trf.source_id), String(trf.source_id), companyBusinessId) as
          | { shop_business_id: string }
          | undefined;
        if (!branch) throw new Error("Source shop not found.");
        const sp = db
          .prepare("SELECT id, stock_qty FROM products WHERE business_id = ? AND sku = ? AND is_active = 1")
          .get(branch.shop_business_id, item.sku) as
          | { id: string; stock_qty: number }
          | undefined;
        const avail = sp?.stock_qty ?? 0;
        if (avail < item.requested_qty) {
          throw new Error(`Insufficient shop stock for ${item.product_name}.`);
        }
        db.prepare("UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND business_id = ?").run(
          item.requested_qty,
          sp!.id,
          branch.shop_business_id
        );
      }

      db.prepare(
        "UPDATE stock_transfer_items SET dispatched_qty = ?, in_transit_qty = ? WHERE id = ?"
      ).run(item.requested_qty, item.requested_qty, item.id);
    }

    db.prepare(
      `UPDATE stock_transfers
       SET status = 'dispatched', authorized_by = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(actorId, transferId);

    recordAuditEvent(db, {
      businessId: companyBusinessId,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      module: "inventory",
      actionType: "Stock Transfer Dispatched",
      entityType: "stock_transfer",
      entityId: transferId,
      transactionRef: String(trf.transfer_no),
      description: `Dispatched ${String(trf.transfer_no)} (${String(trf.source_name)} -> ${String(trf.destination_name)})`,
    });

    db.exec("COMMIT");
    return { status: "dispatched" };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function receiveStockTransfer(
  companyBusinessId: string,
  actorId: string,
  actorName: string,
  actorRole: string,
  transferId: string,
  receipts: Array<{
    transferItemId: string;
    acceptedQty: number;
    damagedQty?: number;
    rejectedQty?: number;
  }>
) {
  const db = getDb();
  const trf = db
    .prepare("SELECT * FROM stock_transfers WHERE id = ? AND company_business_id = ?")
    .get(transferId, companyBusinessId) as Record<string, unknown> | undefined;
  if (!trf) throw new Error("Stock transfer not found.");
  if (trf.status !== "dispatched" && trf.status !== "partially_received") {
    throw new Error("Transfer must be dispatched before receiving.");
  }

  let destShopBizId: string | null = null;
  if (trf.destination_type === "shop") {
    const b = db
      .prepare("SELECT shop_business_id FROM company_branches WHERE (id = ? OR shop_business_id = ?) AND company_business_id = ?")
      .get(String(trf.destination_id), String(trf.destination_id), companyBusinessId) as
      | { shop_business_id: string }
      | undefined;
    if (!b) throw new Error("Destination shop not found.");
    destShopBizId = b.shop_business_id;
  }

  db.exec("BEGIN");
  try {
    for (const r of receipts) {
      const item = db
        .prepare("SELECT * FROM stock_transfer_items WHERE id = ? AND transfer_id = ?")
        .get(r.transferItemId, transferId) as
        | {
            id: string;
            product_id: string;
            product_name: string;
            sku: string;
            in_transit_qty: number;
            accepted_qty: number;
            damaged_qty: number;
            rejected_qty: number;
          }
        | undefined;
      if (!item) throw new Error("Transfer item not found.");

      const acc = Math.max(0, Math.trunc(Number(r.acceptedQty || 0)));
      const dmg = Math.max(0, Math.trunc(Number(r.damagedQty || 0)));
      const rej = Math.max(0, Math.trunc(Number(r.rejectedQty || 0)));
      const totalHandled = acc + dmg + rej;

      if (totalHandled <= 0 || totalHandled > item.in_transit_qty) {
        throw new Error(
          `Invalid receipt quantities for ${item.product_name} (in transit: ${item.in_transit_qty}).`
        );
      }

      if (acc > 0) {
        if (trf.destination_type === "warehouse") {
          const ws = db
            .prepare("SELECT id FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ? AND company_business_id = ?")
            .get(String(trf.destination_id), item.product_id, companyBusinessId) as { id: string } | undefined;
          if (ws) {
            db.prepare("UPDATE warehouse_stock SET quantity = quantity + ? WHERE id = ? AND company_business_id = ?").run(
              acc,
              ws.id,
              companyBusinessId
            );
          } else {
            db.prepare(
              "INSERT INTO warehouse_stock (id, company_business_id, warehouse_id, product_id, quantity) VALUES (?, ?, ?, ?, ?)"
            ).run(`whs_${crypto.randomUUID()}`, companyBusinessId, String(trf.destination_id), item.product_id, acc);
          }
        } else if (destShopBizId) {
          const centralProd = db
            .prepare("SELECT * FROM products WHERE id = ? AND business_id = ?")
            .get(item.product_id, companyBusinessId) as Record<string, unknown>;
          const existingShopProd = db
            .prepare("SELECT id, stock_qty FROM products WHERE business_id = ? AND sku = ? AND is_active = 1")
            .get(destShopBizId, item.sku) as { id: string; stock_qty: number } | undefined;

          if (existingShopProd) {
            db.prepare("UPDATE products SET stock_qty = stock_qty + ? WHERE id = ? AND business_id = ?").run(
              acc,
              existingShopProd.id,
              destShopBizId
            );
          } else {
            db.prepare(
              `INSERT INTO products (
                 id, business_id, name, sku, barcode, category, unit, sale_price,
                 cost_price, gst_rate, hsn_code, low_stock_threshold, stock_qty, is_active
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
            ).run(
              `prd_${crypto.randomUUID()}`,
              destShopBizId,
              String(centralProd.name),
              String(centralProd.sku),
              centralProd.barcode ? String(centralProd.barcode) : null,
              String(centralProd.category || "General"),
              String(centralProd.unit || "pcs"),
              Number(centralProd.sale_price || 0),
              Number(centralProd.cost_price || 0),
              Number(centralProd.gst_rate || 18),
              centralProd.hsn_code ? String(centralProd.hsn_code) : null,
              Number(centralProd.low_stock_threshold || 10),
              acc
            );
          }
        }
      }

      db.prepare(
        `UPDATE stock_transfer_items
         SET accepted_qty = accepted_qty + ?,
             damaged_qty = damaged_qty + ?,
             rejected_qty = rejected_qty + ?,
             in_transit_qty = in_transit_qty - ?
         WHERE id = ?`
      ).run(acc, dmg, rej, totalHandled, item.id);
    }

    const remainingTransit = (
      db
        .prepare("SELECT COALESCE(SUM(in_transit_qty), 0) as rem FROM stock_transfer_items WHERE transfer_id = ?")
        .get(transferId) as { rem: number }
    ).rem;

    const nextStatus = remainingTransit === 0 ? "received" : "partially_received";
    db.prepare(
      "UPDATE stock_transfers SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, transferId);

    recordAuditEvent(db, {
      businessId: companyBusinessId,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
      module: "inventory",
      actionType: "Stock Transfer Received",
      entityType: "stock_transfer",
      entityId: transferId,
      transactionRef: String(trf.transfer_no),
      description: `Received ${String(trf.transfer_no)} -> ${nextStatus}`,
    });

    db.exec("COMMIT");
    return { status: nextStatus, remainingTransit };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function listStockTransfers(
  companyBusinessId: string
): Array<Record<string, unknown> & { items: Array<Record<string, unknown>> }> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM stock_transfers WHERE company_business_id = ? ORDER BY created_at DESC"
    )
    .all(companyBusinessId) as Array<Record<string, unknown>>;

  return rows.map((t) => {
    const items = db
      .prepare("SELECT * FROM stock_transfer_items WHERE transfer_id = ?")
      .all(String(t.id)) as Array<Record<string, unknown>>;
    return { ...t, items: items.map((i) => ({ ...i })) };
  });
}

export function getCompanyOverview(companyBusinessId: string) {
  const db = getDb();
  const company = db
    .prepare("SELECT id, name, company_code, currency FROM businesses WHERE id = ?")
    .get(companyBusinessId) as
    | { id: string; name: string; company_code: string | null; currency: string }
    | undefined;
  if (company && !company.company_code) {
    const assignedCode = `CMP-${crypto.randomInt(1000, 9999)}`;
    db.prepare("UPDATE businesses SET company_code = ? WHERE id = ?").run(
      assignedCode,
      companyBusinessId
    );
    company.company_code = assignedCode;
  }
  const branches = listCompanyBranches(companyBusinessId);
  const centralInv = getCentralInventory(companyBusinessId);
  const transfers = listStockTransfers(companyBusinessId);

  const totalShops = branches.length;
  const activeShops = branches.filter((b) => b.status === "active").length;
  const totalProducts = centralInv.length;
  const consolidatedStockQty = centralInv.reduce(
    (s, p) => s + Number(p.consolidatedStock || 0),
    0
  );
  const totalStockValuation = centralInv.reduce(
    (s, p) => s + Number(p.consolidatedStock || 0) * Number((p as Record<string, unknown>).cost_price || 0),
    0
  );
  const todaySales = branches.reduce((s, b) => s + Number(b.today_sales || 0), 0);
  const monthlySales = branches.reduce((s, b) => s + Number(b.monthly_sales || 0), 0);
  const totalStockDistributed = transfers
    .filter((t) => t.status === "received" || t.status === "partially_received")
    .reduce(
      (s, t) =>
        s +
        (t.items as Array<{ accepted_qty: number }>).reduce(
          (a, i) => a + Number(i.accepted_qty || 0),
          0
        ),
      0
    );
  const pendingTransfers = transfers.filter(
    (t) =>
      t.status === "pending_approval" ||
      t.status === "approved" ||
      t.status === "dispatched" ||
      t.status === "partially_received"
  ).length;
  const lowStockProducts = branches.reduce(
    (s, b) => s + Number(b.low_stock_items || 0),
    0
  );

  return {
    company: company ? { ...company } : null,
    kpis: {
      totalShops,
      activeShops,
      totalProducts,
      consolidatedStockQty,
      totalStockValuation: Math.round(totalStockValuation * 100) / 100,
      todaySales: Math.round(todaySales * 100) / 100,
      monthlySales: Math.round(monthlySales * 100) / 100,
      totalStockDistributed,
      pendingTransfers,
      lowStockProducts,
    },
    branches,
    warehouses: listWarehouses(companyBusinessId),
  };
}
