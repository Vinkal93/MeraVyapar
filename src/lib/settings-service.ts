import crypto from "node:crypto";
import { getDb } from "./db";
import { initializeBusinessAccounting } from "./accounting-engine";
import { hashPassword, verifyPassword } from "./auth";
import { recordAuditEvent } from "./audit-service";
import type { BusinessRole } from "./permissions";

const ROLE_RANK: Record<BusinessRole, number> = {
  owner: 5,
  admin: 4,
  manager: 3,
  cashier: 2,
  staff: 1,
};

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function maskAccountNumber(acc?: string | null): string | null {
  if (!acc) return null;
  const clean = acc.trim();
  if (clean.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function getBusinessProfile(businessId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, name, gstin, plan, currency, allow_negative_stock,
              invoice_prefix, next_invoice_seq, purchase_prefix, next_purchase_seq,
              address, phone, email, enabled_payment_methods, round_off_enabled,
              COALESCE(gst_enabled, 1) as gst_enabled,
              logo_url, signature_url, business_type, owner_name, alt_phone, city, state,
              pincode, country, financial_year, description, website,
              updated_by, updated_at, created_at
       FROM businesses WHERE id = ?`
    )
    .get(businessId) as Record<string, unknown> | undefined;
  if (!row) throw new Error("Business not found.");
  return { ...row };
}

export function updateBusinessProfile(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: Record<string, unknown>
) {
  const db = getDb();
  const prev = getBusinessProfile(businessId);

  const name =
    input.name !== undefined ? String(input.name).trim() : String(prev.name);
  if (!name) throw new Error("Business name is required.");

  const email =
    input.email !== undefined
      ? String(input.email || "").trim() || null
      : (prev.email as string | null);
  if (email && !EMAIL_REGEX.test(email)) {
    throw new Error("Invalid email address format.");
  }

  const pincode =
    input.pincode !== undefined
      ? String(input.pincode || "").trim() || null
      : (prev.pincode as string | null);
  if (pincode && !/^\d{6}$/.test(pincode)) {
    throw new Error("PIN code must be 6 digits.");
  }

  const logoUrl =
    input.logo_url !== undefined
      ? String(input.logo_url || "").trim() || null
      : (prev.logo_url as string | null);
  if (logoUrl && logoUrl.length > 350_000) {
    throw new Error("Logo image is too large (max ~250KB).");
  }

  const signatureUrl =
    input.signature_url !== undefined
      ? String(input.signature_url || "").trim() || null
      : (prev.signature_url as string | null);
  if (signatureUrl && signatureUrl.length > 350_000) {
    throw new Error("Signature image is too large (max ~250KB).");
  }

  db.prepare(
    `UPDATE businesses SET
       name = ?,
       logo_url = ?,
       signature_url = ?,
       business_type = ?,
       owner_name = ?,
       email = ?,
       phone = ?,
       alt_phone = ?,
       address = ?,
       city = ?,
       state = ?,
       pincode = ?,
       country = ?,
       financial_year = ?,
       description = ?,
       website = ?,
       updated_by = ?,
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    name,
    logoUrl,
    signatureUrl,
    input.business_type !== undefined ? String(input.business_type) : prev.business_type,
    input.owner_name !== undefined ? String(input.owner_name || "").trim() || null : prev.owner_name,
    email,
    input.phone !== undefined ? String(input.phone || "").trim() || null : prev.phone,
    input.alt_phone !== undefined ? String(input.alt_phone || "").trim() || null : prev.alt_phone,
    input.address !== undefined ? String(input.address || "").trim() || null : prev.address,
    input.city !== undefined ? String(input.city || "").trim() || null : prev.city,
    input.state !== undefined ? String(input.state || "").trim() || null : prev.state,
    pincode,
    input.country !== undefined ? String(input.country || "India") : prev.country,
    input.financial_year !== undefined ? String(input.financial_year || "2026-27") : prev.financial_year,
    input.description !== undefined ? String(input.description || "").trim() || null : prev.description,
    input.website !== undefined ? String(input.website || "").trim() || null : prev.website,
    userId,
    businessId
  );

  const next = getBusinessProfile(businessId);
  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Business Profile Updated",
    entityType: "business",
    entityId: businessId,
    description: `Updated business profile for ${name}`,
    beforeState: { name: prev.name, email: prev.email, phone: prev.phone },
    afterState: { name: next.name, email: next.email, phone: next.phone },
  });

  return next;
}

export function getBusinessPreferences(
  businessId: string,
  includeFullBank = false
): Record<string, unknown> {
  const db = getDb();
  let row = db
    .prepare("SELECT * FROM business_preferences WHERE business_id = ?")
    .get(businessId) as Record<string, unknown> | undefined;

  if (!row) {
    db.prepare(
      "INSERT OR IGNORE INTO business_preferences (business_id) VALUES (?)"
    ).run(businessId);
    row = db
      .prepare("SELECT * FROM business_preferences WHERE business_id = ?")
      .get(businessId) as Record<string, unknown>;
  }

  const biz = getBusinessProfile(businessId);
  const accRaw = row.account_number ? String(row.account_number) : null;

  return {
    ...row,
    account_number_masked: maskAccountNumber(accRaw),
    account_number: includeFullBank ? accRaw : maskAccountNumber(accRaw),
    invoice_prefix: biz.invoice_prefix,
    next_invoice_seq: biz.next_invoice_seq,
    purchase_prefix: biz.purchase_prefix,
    next_purchase_seq: biz.next_purchase_seq,
    currency: biz.currency,
    allow_negative_stock: biz.allow_negative_stock,
    round_off_enabled: biz.round_off_enabled,
    gst_enabled: biz.gst_enabled ?? 1,
    enabled_payment_methods: biz.enabled_payment_methods,
  };
}

export function updateBusinessPreferences(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: Record<string, unknown>
) {
  const db = getDb();
  const prev = getBusinessPreferences(businessId, true);

  // Invoice sequence safety check
  if (input.next_invoice_seq !== undefined) {
    const nextSeq = Math.floor(Number(input.next_invoice_seq));
    if (!Number.isFinite(nextSeq) || nextSeq < 1) {
      throw new Error("Starting invoice number must be at least 1.");
    }
    const issued = db
      .prepare("SELECT COUNT(*) as cnt FROM sales_invoices WHERE business_id = ?")
      .get(businessId) as { cnt: number };
    if (issued.cnt > 0 && nextSeq < Number(prev.next_invoice_seq)) {
      throw new Error(
        "Cannot decrease invoice sequence number after invoices have already been issued."
      );
    }
    db.prepare("UPDATE businesses SET next_invoice_seq = ? WHERE id = ?").run(
      nextSeq,
      businessId
    );
  }

  if (input.invoice_prefix !== undefined) {
    const prefix = String(input.invoice_prefix).trim().toUpperCase();
    if (!prefix) throw new Error("Invoice prefix cannot be empty.");
    db.prepare("UPDATE businesses SET invoice_prefix = ? WHERE id = ?").run(
      prefix,
      businessId
    );
  }

  if (input.allow_negative_stock !== undefined) {
    db.prepare("UPDATE businesses SET allow_negative_stock = ? WHERE id = ?").run(
      input.allow_negative_stock ? 1 : 0,
      businessId
    );
  }

  if (input.round_off_enabled !== undefined) {
    db.prepare("UPDATE businesses SET round_off_enabled = ? WHERE id = ?").run(
      input.round_off_enabled ? 1 : 0,
      businessId
    );
  }

  // Inventory valuation lock check
  if (
    input.stock_valuation_method !== undefined &&
    input.stock_valuation_method !== prev.stock_valuation_method
  ) {
    const movements = db
      .prepare("SELECT COUNT(*) as cnt FROM stock_movements WHERE business_id = ?")
      .get(businessId) as { cnt: number };
    if (movements.cnt > 0) {
      throw new Error(
        "Stock valuation method cannot be changed after inventory movements have been recorded."
      );
    }
  }

  // Bank & UPI validation
  const upiId =
    input.upi_id !== undefined
      ? String(input.upi_id || "").trim() || null
      : (prev.upi_id as string | null);
  if (upiId && !UPI_REGEX.test(upiId)) {
    throw new Error("Invalid UPI ID format (expected e.g. business@upi).");
  }

  const ifsc =
    input.ifsc !== undefined
      ? String(input.ifsc || "").trim().toUpperCase() || null
      : (prev.ifsc as string | null);
  if (ifsc && !IFSC_REGEX.test(ifsc)) {
    throw new Error("Invalid IFSC code format (expected 11-character e.g. SBIN0001234).");
  }

  // Preserve real account_number if caller sent back masked value
  let accountNumber = prev.account_number as string | null;
  if (input.account_number !== undefined) {
    const rawAcc = String(input.account_number || "").trim();
    if (!rawAcc) {
      accountNumber = null;
    } else if (!rawAcc.includes("•")) {
      if (!/^\d{6,20}$/.test(rawAcc)) {
        throw new Error("Bank account number must be 6 to 20 digits.");
      }
      accountNumber = rawAcc;
    }
  }

  const num = (key: string, fallback: unknown) =>
    input[key] !== undefined ? Number(input[key]) : Number(fallback ?? 0);
  const boolInt = (key: string, fallback: unknown) =>
    input[key] !== undefined ? (input[key] ? 1 : 0) : Number(fallback ?? 0);
  const str = (key: string, fallback: unknown) =>
    input[key] !== undefined ? String(input[key] ?? "") : String(fallback ?? "");

  db.prepare(
    `UPDATE business_preferences SET
       invoice_number_format = ?,
       auto_invoice_numbering = ?,
       default_due_days = ?,
       default_invoice_notes = ?,
       default_terms = ?,
       date_format = ?,
       decimal_precision = ?,
       show_logo = ?,
       show_hsn = ?,
       show_tax_breakdown = ?,
       show_bank_details = ?,
       show_upi_qr = ?,
       show_signature = ?,
       invoice_footer = ?,
       invoice_template_id = ?,
       invoice_primary_color = ?,
       invoice_secondary_color = ?,
       invoice_paper_size = ?,
       default_sales_doc_type = ?,
       default_purchase_doc_type = ?,
       default_payment_terms = ?,
       default_sales_discount = ?,
       default_purchase_discount = ?,
       default_price_type = ?,
       require_customer_for_sales = ?,
       require_supplier_for_purchases = ?,
       auto_stock_update = ?,
       stock_valuation_method = ?,
       default_low_stock_threshold = ?,
       default_unit = ?,
       batch_tracking = ?,
       expiry_tracking = ?,
       serial_tracking = ?,
       warehouse_enabled = ?,
       default_payment_method = ?,
       upi_id = ?,
       bank_name = ?,
       account_holder = ?,
       account_number = ?,
       ifsc = ?,
       branch_name = ?,
       payment_reminders_enabled = ?,
       notify_invoice = ?,
       notify_payment_received = ?,
       notify_payment_due = ?,
       notify_low_stock = ?,
       notify_purchase = ?,
       notify_daily_summary = ?,
       channel_in_app = ?,
       channel_email = ?,
       channel_whatsapp = ?,
       updated_by = ?,
       updated_at = datetime('now')
     WHERE business_id = ?`
  ).run(
    str("invoice_number_format", prev.invoice_number_format),
    boolInt("auto_invoice_numbering", prev.auto_invoice_numbering),
    Math.max(0, num("default_due_days", prev.default_due_days)),
    str("default_invoice_notes", prev.default_invoice_notes),
    str("default_terms", prev.default_terms),
    str("date_format", prev.date_format),
    Math.min(4, Math.max(0, num("decimal_precision", prev.decimal_precision))),
    boolInt("show_logo", prev.show_logo),
    boolInt("show_hsn", prev.show_hsn),
    boolInt("show_tax_breakdown", prev.show_tax_breakdown),
    boolInt("show_bank_details", prev.show_bank_details),
    boolInt("show_upi_qr", prev.show_upi_qr),
    boolInt("show_signature", prev.show_signature),
    str("invoice_footer", prev.invoice_footer),
    str("invoice_template_id", prev.invoice_template_id || "classic_business"),
    str("invoice_primary_color", prev.invoice_primary_color || "#172033"),
    str("invoice_secondary_color", prev.invoice_secondary_color || "#3478F6"),
    str("invoice_paper_size", prev.invoice_paper_size || "A4"),
    str("default_sales_doc_type", prev.default_sales_doc_type),
    str("default_purchase_doc_type", prev.default_purchase_doc_type),
    str("default_payment_terms", prev.default_payment_terms),
    Math.max(0, num("default_sales_discount", prev.default_sales_discount)),
    Math.max(0, num("default_purchase_discount", prev.default_purchase_discount)),
    str("default_price_type", prev.default_price_type),
    boolInt("require_customer_for_sales", prev.require_customer_for_sales),
    boolInt("require_supplier_for_purchases", prev.require_supplier_for_purchases),
    boolInt("auto_stock_update", prev.auto_stock_update),
    str("stock_valuation_method", prev.stock_valuation_method),
    Math.max(0, num("default_low_stock_threshold", prev.default_low_stock_threshold)),
    str("default_unit", prev.default_unit),
    boolInt("batch_tracking", prev.batch_tracking),
    boolInt("expiry_tracking", prev.expiry_tracking),
    boolInt("serial_tracking", prev.serial_tracking),
    boolInt("warehouse_enabled", prev.warehouse_enabled),
    str("default_payment_method", prev.default_payment_method),
    upiId,
    input.bank_name !== undefined ? String(input.bank_name || "").trim() || null : prev.bank_name,
    input.account_holder !== undefined ? String(input.account_holder || "").trim() || null : prev.account_holder,
    accountNumber,
    ifsc,
    input.branch_name !== undefined ? String(input.branch_name || "").trim() || null : prev.branch_name,
    boolInt("payment_reminders_enabled", prev.payment_reminders_enabled),
    boolInt("notify_invoice", prev.notify_invoice),
    boolInt("notify_payment_received", prev.notify_payment_received),
    boolInt("notify_payment_due", prev.notify_payment_due),
    boolInt("notify_low_stock", prev.notify_low_stock),
    boolInt("notify_purchase", prev.notify_purchase),
    boolInt("notify_daily_summary", prev.notify_daily_summary),
    boolInt("channel_in_app", prev.channel_in_app),
    boolInt("channel_email", prev.channel_email),
    boolInt("channel_whatsapp", prev.channel_whatsapp),
    userId,
    businessId
  );

  if (input.gst_enabled !== undefined) {
    db.prepare("UPDATE businesses SET gst_enabled = ? WHERE id = ?").run(
      input.gst_enabled ? 1 : 0,
      businessId
    );
  }

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Business Preferences Updated",
    entityType: "business_preferences",
    entityId: businessId,
    description: `Updated business preferences (${Object.keys(input).slice(0, 5).join(", ")})`,
    beforeState: {
      invoice_prefix: prev.invoice_prefix,
      allow_negative_stock: prev.allow_negative_stock,
      bank_name: prev.bank_name,
    },
    afterState: {
      invoice_prefix: input.invoice_prefix ?? prev.invoice_prefix,
      allow_negative_stock: input.allow_negative_stock ?? prev.allow_negative_stock,
      bank_name: input.bank_name ?? prev.bank_name,
    },
  });

  return getBusinessPreferences(businessId, false);
}

export function getUserPreferences(userId: string) {
  const db = getDb();
  let row = db
    .prepare("SELECT * FROM user_preferences WHERE user_id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) {
    db.prepare(
      "INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)"
    ).run(userId);
    row = db
      .prepare("SELECT * FROM user_preferences WHERE user_id = ?")
      .get(userId) as Record<string, unknown>;
  }
  return { ...row };
}

export function updateUserPreferences(
  userId: string,
  input: Record<string, unknown>
) {
  const db = getDb();
  const prev = getUserPreferences(userId);

  db.prepare(
    `UPDATE user_preferences SET
       theme = ?,
       language = ?,
       date_format = ?,
       number_format = ?,
       currency_format = ?,
       sidebar_collapsed = ?,
       default_dashboard = ?,
       table_density = ?,
       notification_toast = ?,
       updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    input.theme !== undefined ? String(input.theme) : prev.theme,
    input.language !== undefined ? String(input.language) : prev.language,
    input.date_format !== undefined ? String(input.date_format) : prev.date_format,
    input.number_format !== undefined ? String(input.number_format) : prev.number_format,
    input.currency_format !== undefined ? String(input.currency_format) : prev.currency_format,
    input.sidebar_collapsed !== undefined
      ? input.sidebar_collapsed
        ? 1
        : 0
      : prev.sidebar_collapsed,
    input.default_dashboard !== undefined
      ? String(input.default_dashboard)
      : prev.default_dashboard,
    input.table_density !== undefined ? String(input.table_density) : prev.table_density,
    input.notification_toast !== undefined
      ? input.notification_toast
        ? 1
        : 0
      : prev.notification_toast,
    userId
  );

  return getUserPreferences(userId);
}

export function listStaffMembers(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT bm.id, bm.user_id, bm.role, bm.is_active, bm.updated_at,
              u.name, u.email, u.created_at
       FROM business_members bm
       JOIN users u ON u.id = bm.user_id
       WHERE bm.business_id = ?
       ORDER BY CASE bm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'manager' THEN 2 WHEN 'cashier' THEN 3 ELSE 4 END, u.name ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function inviteOrUpdateStaff(
  businessId: string,
  actorId: string,
  actorName: string,
  actorRole: BusinessRole,
  input: {
    name: string;
    email: string;
    role: BusinessRole;
    tempPassword?: string;
  }
) {
  const email = input.email?.trim().toLowerCase();
  const name = input.name?.trim();
  if (!name || !email || !EMAIL_REGEX.test(email)) {
    throw new Error("Valid staff name and email are required.");
  }
  if (!ROLE_RANK[input.role]) {
    throw new Error("Invalid staff role.");
  }
  if (ROLE_RANK[input.role] > ROLE_RANK[actorRole]) {
    throw new Error("You cannot assign a role higher than your own.");
  }
  if (input.role === "owner" && actorRole !== "owner") {
    throw new Error("Only an owner can assign the owner role.");
  }

  const db = getDb();
  let user = db
    .prepare("SELECT id, name, email FROM users WHERE email = ?")
    .get(email) as { id: string; name: string; email: string } | undefined;

  if (!user) {
    const pwd = input.tempPassword?.trim() || crypto.randomBytes(12).toString("hex");
    const newUserId = `usr_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(newUserId, name, email, hashPassword(pwd));
    user = { id: newUserId, name, email };
  }

  if (user.id === actorId && input.role !== actorRole) {
    throw new Error("You cannot change your own role.");
  }

  const existingMember = db
    .prepare("SELECT id, role FROM business_members WHERE business_id = ? AND user_id = ?")
    .get(businessId, user.id) as { id: string; role: BusinessRole } | undefined;

  if (existingMember) {
    if (ROLE_RANK[existingMember.role] > ROLE_RANK[actorRole]) {
      throw new Error("Cannot modify a member with a higher role than yours.");
    }
    db.prepare(
      "UPDATE business_members SET role = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(input.role, existingMember.id);
  } else {
    db.prepare(
      `INSERT INTO business_members (id, business_id, user_id, role, is_active, invited_by, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, datetime('now'))`
    ).run(`mem_${crypto.randomUUID()}`, businessId, user.id, input.role, actorId);
  }

  recordAuditEvent(db, {
    businessId,
    userId: actorId,
    userName: actorName,
    userRole: actorRole,
    module: "staff",
    actionType: existingMember ? "Staff Role Updated" : "Staff Member Added",
    entityType: "business_member",
    entityId: user.id,
    description: `${existingMember ? "Updated" : "Added"} ${name} (${email}) as ${input.role}`,
    afterState: { email, role: input.role },
  });

  return listStaffMembers(businessId);
}

export function toggleStaffStatus(
  businessId: string,
  actorId: string,
  actorName: string,
  actorRole: BusinessRole,
  memberId: string,
  isActive: boolean
) {
  const db = getDb();
  const member = db
    .prepare(
      `SELECT bm.*, u.email, u.name
       FROM business_members bm
       JOIN users u ON u.id = bm.user_id
       WHERE bm.id = ? AND bm.business_id = ?`
    )
    .get(memberId, businessId) as
    | { id: string; user_id: string; role: BusinessRole; email: string; name: string }
    | undefined;
  if (!member) throw new Error("Staff member not found.");
  if (member.user_id === actorId && !isActive) {
    throw new Error("You cannot deactivate your own account.");
  }
  if (member.role === "owner" && !isActive) {
    throw new Error("Business owner cannot be deactivated.");
  }

  db.prepare(
    "UPDATE business_members SET is_active = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(isActive ? 1 : 0, memberId);

  if (!isActive) {
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND active_business_id = ?").run(
      member.user_id,
      businessId
    );
  }

  recordAuditEvent(db, {
    businessId,
    userId: actorId,
    userName: actorName,
    userRole: actorRole,
    module: "staff",
    actionType: isActive ? "Staff Activated" : "Staff Deactivated",
    entityType: "business_member",
    entityId: member.user_id,
    description: `${isActive ? "Activated" : "Deactivated"} ${member.name} (${member.email})`,
  });

  return listStaffMembers(businessId);
}

export function changeUserPassword(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  currentPassword: string,
  newPassword: string
) {
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    throw new Error("New password must be at least 8 characters.");
  }
  const db = getDb();
  const user = db
    .prepare("SELECT id, password_hash FROM users WHERE id = ?")
    .get(userId) as { id: string; password_hash: string } | undefined;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    throw new Error("Current password is incorrect.");
  }

  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
    hashPassword(newPassword),
    userId
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "security",
    actionType: "Password Changed",
    entityType: "user",
    entityId: userId,
    description: `${userName} updated their account password`,
  });
}

export function listActiveSessions(userId: string, currentSessionId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, active_business_id, expires_at, created_at
       FROM sessions
       WHERE user_id = ? AND datetime(expires_at) > datetime('now')
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    ...r,
    is_current: r.id === currentSessionId,
  }));
}

export function revokeOtherSessions(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  currentSessionId: string
) {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?")
    .run(userId, currentSessionId);

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "security",
    actionType: "Other Sessions Revoked",
    entityType: "session",
    entityId: userId,
    description: `Signed out ${res.changes} other active session(s)`,
  });

  return Number(res.changes ?? 0);
}

export function getNotificationProviderStatus() {
  return {
    in_app: { configured: true, status: "active", label: "In-App Database Notifications" },
    email: {
      configured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
      status: process.env.SMTP_HOST && process.env.SMTP_USER ? "active" : "not_configured",
      label: "Email (SMTP)",
    },
    whatsapp: {
      configured: Boolean(process.env.WHATSAPP_API_TOKEN),
      status: process.env.WHATSAPP_API_TOKEN ? "active" : "not_configured",
      label: "WhatsApp Business API",
    },
  };
}

export function getSubscriptionAndUsage(businessId: string) {
  const db = getDb();
  const biz = getBusinessProfile(businessId);
  const plan = String(biz.plan || "free");

  const products = (
    db.prepare("SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1").get(businessId) as { c: number }
  ).c;
  const invoices = (
    db.prepare("SELECT COUNT(*) as c FROM sales_invoices WHERE business_id = ?").get(businessId) as { c: number }
  ).c;
  const staff = (
    db.prepare("SELECT COUNT(*) as c FROM business_members WHERE business_id = ? AND is_active = 1").get(businessId) as { c: number }
  ).c;

  return {
    plan,
    status: "active",
    startedAt: biz.created_at,
    limits: plan === "pro" ? { products: "Unlimited", invoices: "Unlimited", staff: 25 } : { products: 500, invoices: 1000, staff: 3 },
    usage: { products, invoices, staff },
    billingIntegrationConfigured: Boolean(process.env.RAZORPAY_KEY_ID || process.env.STRIPE_SECRET_KEY),
  };
}

export function listBackups(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM business_backups WHERE business_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createBusinessBackupExport(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string
) {
  const db = getDb();
  const profile = getBusinessProfile(businessId);
  const preferences = getBusinessPreferences(businessId, false);
  const products = db.prepare("SELECT * FROM products WHERE business_id = ?").all(businessId);
  const customers = db.prepare("SELECT * FROM customers WHERE business_id = ?").all(businessId);
  const suppliers = db.prepare("SELECT * FROM suppliers WHERE business_id = ?").all(businessId);
  const sales = db.prepare("SELECT * FROM sales_invoices WHERE business_id = ?").all(businessId);
  const purchases = db.prepare("SELECT * FROM purchase_invoices WHERE business_id = ?").all(businessId);

  const recordCount =
    products.length + customers.length + suppliers.length + sales.length + purchases.length;

  const backupId = `bkp_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO business_backups (id, business_id, export_type, record_count, status, created_by, created_by_name)
     VALUES (?, ?, 'full_json', ?, 'completed', ?, ?)`
  ).run(backupId, businessId, recordCount, userId, userName);

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Business Backup Exported",
    entityType: "business_backup",
    entityId: backupId,
    description: `Exported full business JSON backup (${recordCount} records)`,
  });

  return {
    backupId,
    exportedAt: new Date().toISOString(),
    business: profile,
    preferences,
    counts: {
      products: products.length,
      customers: customers.length,
      suppliers: suppliers.length,
      sales: sales.length,
      purchases: purchases.length,
    },
    data: { products, customers, suppliers, sales, purchases },
  };
}

export function eraseBusinessDataAndResetOnboarding(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string
) {
  const db = getDb();
  const tablesToClear = [
    "invoice_otp_sessions",
    "invoice_verification_tokens",
    "sales_quotation_items",
    "sales_quotations",
    "payment_follow_ups",
    "sales_returns",
    "sales_items",
    "sales_invoices",
    "purchase_returns",
    "purchase_items",
    "purchase_invoices",
    "customer_payments",
    "supplier_payments",
    "stock_movements",
    "products",
    "stock_groups",
    "stock_categories",
    "inventory_units",
    "party_notes",
    "party_documents",
    "party_credit_configs",
    "customers",
    "suppliers",
    "expenses",
    "accounting_entries",
    "accounting_vouchers",
    "cash_bank_accounts",
    "account_ledgers",
    "account_groups",
    "cost_centres",
    "saved_custom_reports",
    "business_template_applications",
    "activities",
  ];

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const tbl of tablesToClear) {
      db.prepare(`DELETE FROM ${tbl} WHERE business_id = ?`).run(businessId);
    }
    db.prepare(
      `UPDATE businesses
       SET onboarding_completed = 0,
           primary_business_nature = NULL,
           secondary_business_natures = '[]',
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(businessId);

    initializeBusinessAccounting(db, businessId);

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "settings",
      actionType: "Business Data Erased & Onboarding Reset",
      entityType: "business",
      entityId: businessId,
      description: "Erased all business data and reset store setup to onboarding.",
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return { ok: true };
}
