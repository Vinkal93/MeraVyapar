import crypto from "node:crypto";
import { getDb } from "./db";
import { recordAuditEvent } from "./audit-service";
import {
  getTaxPeriodBounds,
  resolveStateCode,
  validateGstinFormat,
  validateHsnSacCode,
} from "./gst-engine";
import { roundMoney } from "./sales-calc";

export type GstReportKey =
  | "gst_sales_register"
  | "gst_purchase_register"
  | "cgst_summary"
  | "sgst_summary"
  | "igst_summary"
  | "cess_summary"
  | "hsn_summary"
  | "rate_summary"
  | "itc_report"
  | "output_tax_report"
  | "itc_reconciliation"
  | "gst_liability"
  | "gstr1_prep"
  | "gstr3b_prep"
  | "einvoice_register"
  | "eway_bill_register"
  | "credit_note_register"
  | "debit_note_register";

export interface GstBusinessConfig {
  business_id: string;
  legal_name: string;
  trade_name: string;
  gstin: string | null;
  registration_type: string;
  state: string | null;
  state_code: string | null;
  principal_address: string | null;
  additional_locations: string | null;
  registration_date: string | null;
  financial_year: string;
  filing_frequency: string;
  composition_scheme: number;
  composition_rate: number;
  gst_enabled: number;
  default_tax_inclusive: number;
  default_place_of_supply: string | null;
  default_invoice_type: string;
  hsn_required: number;
  rounding_rule: string;
  einvoice_enabled: number;
  einvoice_threshold: number;
  eway_bill_enabled: number;
  eway_bill_threshold: number;
  verification_status: string;
  verification_provider: string | null;
  verified_at: string | null;
  updated_at: string;
}

export function getGstConfig(businessId: string): GstBusinessConfig {
  const db = getDb();
  let row = db
    .prepare("SELECT * FROM gst_business_configs WHERE business_id = ?")
    .get(businessId) as Record<string, unknown> | undefined;

  if (!row) {
    const biz = db
      .prepare("SELECT name, gstin, address FROM businesses WHERE id = ?")
      .get(businessId) as
      | { name: string; gstin: string | null; address: string | null }
      | undefined;
    const gstinInfo = biz?.gstin ? validateGstinFormat(biz.gstin) : null;
    db.prepare(
      `INSERT OR IGNORE INTO gst_business_configs (
         business_id, legal_name, trade_name, gstin, registration_type,
         state, state_code, principal_address
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      businessId,
      biz?.name ?? "",
      biz?.name ?? "",
      biz?.gstin ?? null,
      biz?.gstin ? "regular" : "unregistered",
      gstinInfo?.stateName ?? null,
      gstinInfo?.stateCode ?? null,
      biz?.address ?? null
    );
    row = db
      .prepare("SELECT * FROM gst_business_configs WHERE business_id = ?")
      .get(businessId) as Record<string, unknown>;
  }
  return { ...row } as unknown as GstBusinessConfig;
}

export function upsertGstConfig(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: Partial<GstBusinessConfig>
): GstBusinessConfig {
  const db = getDb();
  const prev = getGstConfig(businessId);

  let gstin = input.gstin !== undefined ? input.gstin?.trim().toUpperCase() || null : prev.gstin;
  let stateCode = input.state_code !== undefined ? input.state_code : prev.state_code;
  let stateName = input.state !== undefined ? input.state : prev.state;

  const regType = input.registration_type ?? prev.registration_type;
  if (regType !== "unregistered" && gstin) {
    const v = validateGstinFormat(gstin);
    if (!v.validFormat) {
      throw new Error(v.error || "Invalid GSTIN format.");
    }
    gstin = v.normalized;
    if (!stateCode) stateCode = v.stateCode;
    if (!stateName) stateName = v.stateName;
  } else if (stateName && !stateCode) {
    stateCode = resolveStateCode(stateName);
  }

  const isComp =
    regType === "composition" || Boolean(input.composition_scheme) ? 1 : 0;
  const compRate = Math.max(0, Number(input.composition_rate ?? prev.composition_rate ?? 1));
  const gstChanged = gstin !== prev.gstin;

  db.prepare(
    `UPDATE gst_business_configs SET
       legal_name = ?,
       trade_name = ?,
       gstin = ?,
       registration_type = ?,
       state = ?,
       state_code = ?,
       principal_address = ?,
       additional_locations = ?,
       registration_date = ?,
       financial_year = ?,
       filing_frequency = ?,
       composition_scheme = ?,
       composition_rate = ?,
       gst_enabled = ?,
       default_tax_inclusive = ?,
       default_place_of_supply = ?,
       default_invoice_type = ?,
       hsn_required = ?,
       rounding_rule = ?,
       einvoice_enabled = ?,
       einvoice_threshold = ?,
       eway_bill_enabled = ?,
       eway_bill_threshold = ?,
       verification_status = ?,
       updated_at = datetime('now')
     WHERE business_id = ?`
  ).run(
    input.legal_name ?? prev.legal_name,
    input.trade_name ?? prev.trade_name,
    gstin,
    regType,
    stateName,
    stateCode,
    input.principal_address ?? prev.principal_address,
    input.additional_locations ?? prev.additional_locations,
    input.registration_date ?? prev.registration_date,
    input.financial_year ?? prev.financial_year,
    input.filing_frequency ?? prev.filing_frequency,
    isComp,
    compRate,
    input.gst_enabled !== undefined ? (input.gst_enabled ? 1 : 0) : prev.gst_enabled,
    input.default_tax_inclusive !== undefined
      ? (input.default_tax_inclusive ? 1 : 0)
      : prev.default_tax_inclusive,
    input.default_place_of_supply ?? prev.default_place_of_supply,
    isComp ? "bill_of_supply" : input.default_invoice_type ?? prev.default_invoice_type,
    input.hsn_required !== undefined ? (input.hsn_required ? 1 : 0) : prev.hsn_required,
    input.rounding_rule ?? prev.rounding_rule,
    input.einvoice_enabled !== undefined
      ? (input.einvoice_enabled ? 1 : 0)
      : prev.einvoice_enabled,
    Number(input.einvoice_threshold ?? prev.einvoice_threshold),
    input.eway_bill_enabled !== undefined
      ? (input.eway_bill_enabled ? 1 : 0)
      : prev.eway_bill_enabled,
    Number(input.eway_bill_threshold ?? prev.eway_bill_threshold),
    gstChanged ? "unverified" : prev.verification_status,
    businessId
  );

  // Sync primary GSTIN on businesses table
  db.prepare("UPDATE businesses SET gstin = ? WHERE id = ?").run(gstin, businessId);

  const next = getGstConfig(businessId);
  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "GST Configuration Updated",
    entityType: "gst_config",
    entityId: businessId,
    description: `Updated GST configuration (${regType}, GSTIN: ${gstin || "None"})`,
    beforeState: prev as unknown as Record<string, unknown>,
    afterState: next as unknown as Record<string, unknown>,
  });
  return next;
}

export async function verifyGstinWithProvider(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  gstinRaw: string
) {
  const formatCheck = validateGstinFormat(gstinRaw);
  if (!formatCheck.validFormat) {
    return {
      verified: false,
      status: "invalid_format",
      formatCheck,
      message: formatCheck.error || "Invalid GSTIN format.",
    };
  }

  const apiUrl = process.env.GST_VERIFICATION_API_URL;
  const apiKey = process.env.GST_VERIFICATION_API_KEY;
  if (!apiUrl || !apiKey) {
    return {
      verified: false,
      status: "provider_not_configured",
      formatCheck,
      message:
        "GSTIN format and check-digit validated locally, but live GSTN verification requires an authorized GSP/GSTIN verification API (GST_VERIFICATION_API_URL & GST_VERIFICATION_API_KEY). Format validity is not treated as active registration proof.",
    };
  }

  const db = getDb();
  try {
    const res = await fetch(`${apiUrl}?gstin=${encodeURIComponent(formatCheck.normalized)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`Verification API returned HTTP ${res.status}`);
    }
    const payload = (await res.json()) as {
      active?: boolean;
      legalName?: string;
      tradeName?: string;
      provider?: string;
    };
    const status = payload.active ? "verified" : "inactive";
    db.prepare(
      `UPDATE gst_business_configs
       SET verification_status = ?, verification_provider = ?, verified_at = datetime('now')
       WHERE business_id = ?`
    ).run(status, payload.provider ?? "Configured GSP", businessId);

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "settings",
      actionType: "GSTIN Verification Checked",
      entityType: "gst_config",
      entityId: businessId,
      description: `Verified GSTIN ${formatCheck.normalized} -> ${status}`,
    });

    return {
      verified: Boolean(payload.active),
      status,
      formatCheck,
      providerData: payload,
    };
  } catch (err) {
    return {
      verified: false,
      status: "verification_failed",
      formatCheck,
      message: err instanceof Error ? err.message : "GSTIN verification API failed.",
    };
  }
}

export function listTaxRules(businessId: string, includeInactive = true) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM gst_tax_rules
       WHERE business_id = ? ${includeInactive ? "" : "AND is_active = 1"}
       ORDER BY effective_from DESC, created_at DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function createTaxRule(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    taxCategory: string;
    rate: number;
    cessRate?: number;
    effectiveFrom: string;
    effectiveUntil?: string | null;
    supplyType?: string;
    hsnSacCode?: string | null;
    businessCategory?: string;
    notificationRef?: string | null;
    lastVerifiedDate?: string | null;
  }
) {
  if (!input.taxCategory?.trim()) throw new Error("Tax category is required.");
  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error("Tax rate must be between 0 and 100.");
  }
  if (!input.effectiveFrom) throw new Error("Effective from date is required.");

  const db = getDb();
  const id = `rule_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO gst_tax_rules (
       id, business_id, tax_category, rate, cess_rate, effective_from,
       effective_until, supply_type, hsn_sac_code, business_category,
       notification_ref, is_active, last_verified_date
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(
    id,
    businessId,
    input.taxCategory.trim(),
    rate,
    Math.max(0, Number(input.cessRate ?? 0)),
    input.effectiveFrom,
    input.effectiveUntil || null,
    input.supplyType ?? "all",
    input.hsnSacCode?.trim() || null,
    input.businessCategory ?? "regular",
    input.notificationRef?.trim() || null,
    input.lastVerifiedDate || new Date().toISOString().slice(0, 10)
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Tax Rule Created",
    entityType: "gst_tax_rule",
    entityId: id,
    description: `Added tax rule ${input.taxCategory} (${rate}%) effective ${input.effectiveFrom}`,
    afterState: input as unknown as Record<string, unknown>,
  });

  return { id };
}

export function toggleTaxRule(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  ruleId: string,
  isActive: boolean
) {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM gst_tax_rules WHERE id = ? AND business_id = ?")
    .get(ruleId, businessId) as Record<string, unknown> | undefined;
  if (!existing) throw new Error("Tax rule not found.");

  db.prepare("UPDATE gst_tax_rules SET is_active = ? WHERE id = ? AND business_id = ?").run(
    isActive ? 1 : 0,
    ruleId,
    businessId
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "Tax Rule Status Changed",
    entityType: "gst_tax_rule",
    entityId: ruleId,
    description: `${isActive ? "Activated" : "Deactivated"} tax rule ${String(existing.tax_category)}`,
    beforeState: { is_active: existing.is_active },
    afterState: { is_active: isActive ? 1 : 0 },
  });
}

export function resolveEffectiveTaxRule(
  businessId: string,
  params: { hsnSacCode?: string | null; date: string; supplyType?: string }
) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM gst_tax_rules
       WHERE business_id = ? AND is_active = 1
         AND effective_from <= ?
         AND (effective_until IS NULL OR effective_until >= ?)
         AND (hsn_sac_code IS NULL OR hsn_sac_code = ?)
       ORDER BY CASE WHEN hsn_sac_code IS NOT NULL THEN 0 ELSE 1 END, effective_from DESC
       LIMIT 1`
    )
    .get(
      businessId,
      params.date,
      params.date,
      params.hsnSacCode ?? ""
    ) as Record<string, unknown> | undefined;

  return row ? { ...row } : null;
}

export function listHsnSac(businessId: string, q?: string) {
  const db = getDb();
  if (q && q.trim()) {
    const like = `%${q.trim()}%`;
    const rows = db
      .prepare(
        `SELECT * FROM hsn_sac_master
         WHERE business_id = ? AND (code LIKE ? OR description LIKE ?)
         ORDER BY code ASC`
      )
      .all(businessId, like, like) as Array<Record<string, unknown>>;
    return rows.map((r) => ({ ...r }));
  }
  const rows = db
    .prepare("SELECT * FROM hsn_sac_master WHERE business_id = ? ORDER BY code ASC")
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function upsertHsnSac(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    code: string;
    codeType: "HSN" | "SAC";
    description: string;
    gstRate: number;
    cessRate?: number;
    unit?: string;
    status?: string;
  }
) {
  const check = validateHsnSacCode(input.code, input.codeType);
  if (!check.valid) throw new Error(check.error);
  if (!input.description?.trim()) throw new Error("Description is required.");

  const db = getDb();
  const code = input.code.trim();
  const existing = db
    .prepare("SELECT id FROM hsn_sac_master WHERE business_id = ? AND code = ?")
    .get(businessId, code) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE hsn_sac_master
       SET code_type = ?, description = ?, gst_rate = ?, cess_rate = ?, unit = ?, status = ?
       WHERE id = ? AND business_id = ?`
    ).run(
      input.codeType,
      input.description.trim(),
      Number(input.gstRate),
      Number(input.cessRate ?? 0),
      input.unit ?? "pcs",
      input.status ?? "active",
      existing.id,
      businessId
    );
    return { id: existing.id, updated: true };
  }

  const id = `hsn_${crypto.randomUUID()}`;
  db.prepare(
    `INSERT INTO hsn_sac_master (
       id, business_id, code, code_type, description, gst_rate, cess_rate, unit, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    businessId,
    code,
    input.codeType,
    input.description.trim(),
    Number(input.gstRate),
    Number(input.cessRate ?? 0),
    input.unit ?? "pcs",
    input.status ?? "active"
  );

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "inventory",
    actionType: "HSN/SAC Classification Added",
    entityType: "hsn_sac",
    entityId: id,
    description: `Added ${input.codeType} ${code} (${input.gstRate}%)`,
  });

  return { id, updated: false };
}

export function getProductsMissingHsn(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, name, sku, product_type, gst_rate
       FROM products
       WHERE business_id = ? AND is_active = 1 AND (hsn_code IS NULL OR TRIM(hsn_code) = '')
       ORDER BY name ASC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function syncAndListItcRecords(
  businessId: string,
  fy: string,
  period?: string | null
) {
  const db = getDb();
  const purchases = db
    .prepare(
      `SELECT id, supplier_gstin, supplier_invoice_no, bill_no, bill_date,
              subtotal, return_amount, cgst_amount, sgst_amount, igst_amount, cess_amount
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND tax_amount > 0`
    )
    .all(businessId) as Array<{
    id: string;
    supplier_gstin: string | null;
    supplier_invoice_no: string | null;
    bill_no: string;
    bill_date: string;
    subtotal: number;
    return_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    cess_amount: number;
  }>;

  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO gst_itc_records (
       id, business_id, purchase_invoice_id, supplier_gstin, supplier_invoice_no,
       invoice_date, taxable_value, cgst, sgst, igst, cess, eligibility, reconciliation_status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', 'pending')`
  );

  for (const p of purchases) {
    insertStmt.run(
      `itc_${crypto.randomUUID()}`,
      businessId,
      p.id,
      p.supplier_gstin,
      p.supplier_invoice_no || p.bill_no,
      p.bill_date,
      roundMoney(Math.max(0, p.subtotal - p.return_amount)),
      p.cgst_amount,
      p.sgst_amount,
      p.igst_amount,
      p.cess_amount ?? 0
    );
  }

  const bounds = getTaxPeriodBounds(fy, period);
  const rows = db
    .prepare(
      `SELECT r.*, p.bill_no, p.supplier_name
       FROM gst_itc_records r
       JOIN purchase_invoices p ON p.id = r.purchase_invoice_id
       WHERE r.business_id = ? AND r.invoice_date BETWEEN ? AND ?
       ORDER BY r.invoice_date DESC`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;

  return rows.map((r) => ({ ...r }));
}

export function updateItcClassification(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  itcId: string,
  input: {
    eligibility: "eligible" | "ineligible" | "pending_review" | "reversed";
    reversalAmount?: number;
    reason: string;
  }
) {
  if (!input.reason?.trim()) {
    throw new Error("A reason is required to change ITC classification.");
  }
  const db = getDb();
  const prev = db
    .prepare("SELECT * FROM gst_itc_records WHERE id = ? AND business_id = ?")
    .get(itcId, businessId) as Record<string, unknown> | undefined;
  if (!prev) throw new Error("ITC record not found.");

  const reversal =
    input.eligibility === "reversed"
      ? roundMoney(Math.max(0, Number(input.reversalAmount ?? 0)))
      : 0;

  db.prepare(
    `UPDATE gst_itc_records
     SET eligibility = ?, reversal_amount = ?, reason = ?, updated_by = ?, updated_at = datetime('now')
     WHERE id = ? AND business_id = ?`
  ).run(input.eligibility, reversal, input.reason.trim(), userId, itcId, businessId);

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "purchase",
    actionType: "ITC Classification Updated",
    entityType: "gst_itc",
    entityId: itcId,
    description: `Changed ITC status to ${input.eligibility} (${input.reason.trim()})`,
    beforeState: { eligibility: prev.eligibility, reversal_amount: prev.reversal_amount },
    afterState: { eligibility: input.eligibility, reversal_amount: reversal, reason: input.reason.trim() },
  });
}

export function getGstOverview(
  businessId: string,
  fy: string,
  period?: string | null
) {
  const db = getDb();
  const bounds = getTaxPeriodBounds(fy, period);
  const config = getGstConfig(businessId);
  const itcRows = syncAndListItcRecords(businessId, fy, period);

  const out = db
    .prepare(
      `SELECT
         COALESCE(SUM(subtotal - return_amount), 0) as taxable_turnover,
         COALESCE(SUM(cgst_amount), 0) as out_cgst,
         COALESCE(SUM(sgst_amount), 0) as out_sgst,
         COALESCE(SUM(igst_amount), 0) as out_igst,
         COALESCE(SUM(cess_amount), 0) as out_cess,
         COALESCE(SUM(tax_amount), 0) as out_tax,
         COALESCE(SUM(CASE WHEN tax_amount = 0 THEN (subtotal - return_amount) ELSE 0 END), 0) as exempt_turnover
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?`
    )
    .get(businessId, bounds.startDate, bounds.endDate) as {
    taxable_turnover: number;
    out_cgst: number;
    out_sgst: number;
    out_igst: number;
    out_cess: number;
    out_tax: number;
    exempt_turnover: number;
  };

  const inp = db
    .prepare(
      `SELECT
         COALESCE(SUM(cgst_amount), 0) as in_cgst,
         COALESCE(SUM(sgst_amount), 0) as in_sgst,
         COALESCE(SUM(igst_amount), 0) as in_igst,
         COALESCE(SUM(cess_amount), 0) as in_cess,
         COALESCE(SUM(tax_amount), 0) as in_tax
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?`
    )
    .get(businessId, bounds.startDate, bounds.endDate) as {
    in_cgst: number;
    in_sgst: number;
    in_igst: number;
    in_cess: number;
    in_tax: number;
  };

  let eligibleItc = 0;
  let ineligibleItc = 0;
  let pendingItc = 0;
  let reversedItc = 0;
  for (const r of itcRows) {
    const taxSum =
      Number(r.cgst ?? 0) + Number(r.sgst ?? 0) + Number(r.igst ?? 0) + Number(r.cess ?? 0);
    if (r.eligibility === "eligible") eligibleItc += taxSum;
    else if (r.eligibility === "ineligible") ineligibleItc += taxSum;
    else if (r.eligibility === "reversed") reversedItc += Number(r.reversal_amount ?? taxSum);
    else pendingItc += taxSum;
  }

  const outputGst = roundMoney(out.out_tax + out.out_cess);
  const inputGst = roundMoney(inp.in_tax + inp.in_cess);
  const netEstimatedLiability = roundMoney(Math.max(0, outputGst - eligibleItc));

  const monthlyOut = db
    .prepare(
      `SELECT strftime('%Y-%m', invoice_date) as ym,
              COALESCE(SUM(tax_amount + cess_amount), 0) as output_gst
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
       GROUP BY ym ORDER BY ym ASC`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<{
    ym: string;
    output_gst: number;
  }>;

  const monthlyIn = db
    .prepare(
      `SELECT strftime('%Y-%m', bill_date) as ym,
              COALESCE(SUM(tax_amount + cess_amount), 0) as input_gst
       FROM purchase_invoices
       WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
       GROUP BY ym ORDER BY ym ASC`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<{
    ym: string;
    input_gst: number;
  }>;

  const monthMap = new Map<string, { month: string; outputGst: number; inputGst: number }>();
  for (const m of monthlyOut) {
    monthMap.set(m.ym, { month: m.ym, outputGst: roundMoney(m.output_gst), inputGst: 0 });
  }
  for (const m of monthlyIn) {
    const cur = monthMap.get(m.ym) ?? { month: m.ym, outputGst: 0, inputGst: 0 };
    cur.inputGst = roundMoney(m.input_gst);
    monthMap.set(m.ym, cur);
  }
  const monthlyTrend = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      netLiability: roundMoney(Math.max(0, m.outputGst - m.inputGst)),
    }));

  const rateDistribution = db
    .prepare(
      `SELECT si.gst_rate as rate,
              COALESCE(SUM(si.tax_amount), 0) as tax_amount,
              COALESCE(SUM(si.line_total - si.tax_amount), 0) as taxable_value
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE inv.business_id = ? AND inv.status = 'confirmed' AND inv.invoice_date BETWEEN ? AND ?
       GROUP BY si.gst_rate ORDER BY si.gst_rate ASC`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<{
    rate: number;
    tax_amount: number;
    taxable_value: number;
  }>;

  return {
    config,
    periodLabel: bounds.label,
    outputGst,
    inputGst,
    eligibleItc: roundMoney(eligibleItc),
    ineligibleItc: roundMoney(ineligibleItc),
    pendingItc: roundMoney(pendingItc),
    reversedItc: roundMoney(reversedItc),
    netEstimatedLiability,
    taxableTurnover: roundMoney(out.taxable_turnover),
    exemptTurnover: roundMoney(out.exempt_turnover),
    isEstimatedOnly: true,
    breakdown: {
      outCgst: roundMoney(out.out_cgst),
      outSgst: roundMoney(out.out_sgst),
      outIgst: roundMoney(out.out_igst),
      outCess: roundMoney(out.out_cess),
      inCgst: roundMoney(inp.in_cgst),
      inSgst: roundMoney(inp.in_sgst),
      inIgst: roundMoney(inp.in_igst),
      inCess: roundMoney(inp.in_cess),
    },
    monthlyTrend,
    rateDistribution: rateDistribution.map((r) => ({ ...r })),
    missingHsnCount: getProductsMissingHsn(businessId).length,
  };
}

export function listTaxTransactions(
  businessId: string,
  fy: string,
  period?: string | null,
  typeFilter: "all" | "sales" | "purchase" = "all"
) {
  const db = getDb();
  const bounds = getTaxPeriodBounds(fy, period);
  const items: Array<Record<string, unknown>> = [];

  if (typeFilter === "all" || typeFilter === "sales") {
    const sRows = db
      .prepare(
        `SELECT id, 'Output (Sales)' as direction, invoice_no as doc_no,
                invoice_date as doc_date, customer_name as party_name,
                customer_gstin as party_gstin, document_type,
                (subtotal - return_amount) as taxable_value,
                cgst_amount, sgst_amount, igst_amount, cess_amount, tax_amount,
                total_amount, is_interstate, place_of_supply
         FROM sales_invoices
         WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
         ORDER BY invoice_date DESC`
      )
      .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;
    items.push(...sRows.map((r) => ({ ...r })));
  }

  if (typeFilter === "all" || typeFilter === "purchase") {
    const pRows = db
      .prepare(
        `SELECT id, 'Input (Purchase)' as direction, bill_no as doc_no,
                bill_date as doc_date, supplier_name as party_name,
                supplier_gstin as party_gstin, document_type,
                (subtotal - return_amount) as taxable_value,
                cgst_amount, sgst_amount, igst_amount, cess_amount, tax_amount,
                total_amount, is_interstate, place_of_supply
         FROM purchase_invoices
         WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
         ORDER BY bill_date DESC`
      )
      .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;
    items.push(...pRows.map((r) => ({ ...r })));
  }

  return items.sort((a, b) =>
    String(b.doc_date).localeCompare(String(a.doc_date))
  );
}

export function prepareGstr1(businessId: string, fy: string, period?: string | null) {
  const db = getDb();
  const bounds = getTaxPeriodBounds(fy, period);
  const config = getGstConfig(businessId);

  const invoices = db
    .prepare(
      `SELECT id, invoice_no as invoice_number, invoice_date, customer_name, customer_gstin,
              document_type, place_of_supply, is_interstate, reverse_charge,
              (subtotal - return_amount) as taxable_value,
              cgst_amount, sgst_amount, igst_amount, cess_amount, tax_amount, total_amount
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
       ORDER BY invoice_date ASC`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;

  const b2b: Array<Record<string, unknown>> = [];
  const b2c: Array<Record<string, unknown>> = [];
  const exportsList: Array<Record<string, unknown>> = [];
  const cdnr: Array<Record<string, unknown>> = [];
  const warnings: string[] = [];
  const seenInvNos = new Set<string>();

  for (const inv of invoices) {
    const invNo = String(inv.invoice_number);
    if (seenInvNos.has(invNo)) {
      warnings.push(`Duplicate invoice number detected: ${invNo}`);
    }
    seenInvNos.add(invNo);

    const docType = String(inv.document_type ?? "tax_invoice");
    const gstin = inv.customer_gstin ? String(inv.customer_gstin).trim() : "";

    if (docType === "credit_note" || docType === "debit_note") {
      cdnr.push(inv);
    } else if (docType === "export_invoice") {
      exportsList.push(inv);
    } else if (gstin) {
      const v = validateGstinFormat(gstin);
      if (!v.validFormat) {
        warnings.push(`Invoice ${invNo} has invalid customer GSTIN "${gstin}".`);
      }
      b2b.push(inv);
    } else {
      b2c.push(inv);
    }
  }

  const hsnRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(si.hsn_code), ''), 'MISSING') as hsn_code,
              si.unit,
              SUM(si.quantity - si.returned_qty) as total_qty,
              COALESCE(SUM(si.line_total - si.tax_amount), 0) as taxable_value,
              COALESCE(SUM(si.tax_amount), 0) as total_tax
       FROM sales_items si
       JOIN sales_invoices inv ON inv.id = si.invoice_id
       WHERE inv.business_id = ? AND inv.status = 'confirmed' AND inv.invoice_date BETWEEN ? AND ?
       GROUP BY hsn_code, si.unit`
    )
    .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;

  for (const h of hsnRows) {
    if (h.hsn_code === "MISSING") {
      warnings.push("One or more sold items are missing HSN/SAC codes.");
    }
  }

  const gstnJson = {
    gstin: config.gstin || "",
    fp: period && period !== "full_year" ? period.replace("-", "") : fy,
    isDraftPreparation: true,
    filed: false,
    b2b: b2b.map((r) => ({
      ctin: r.customer_gstin,
      inv: [
        {
          inum: r.invoice_number,
          idt: r.invoice_date,
          val: r.total_amount,
          pos: r.place_of_supply || config.state_code || "",
          rchrg: r.reverse_charge ? "Y" : "N",
          txval: r.taxable_value,
          iamt: r.igst_amount,
          camt: r.cgst_amount,
          samt: r.sgst_amount,
          csamt: r.cess_amount ?? 0,
        },
      ],
    })),
    b2cs: b2c.map((r) => ({
      inum: r.invoice_number,
      idt: r.invoice_date,
      txval: r.taxable_value,
      iamt: r.igst_amount,
      camt: r.cgst_amount,
      samt: r.sgst_amount,
    })),
    exp: exportsList,
    cdnr,
    hsn: { data: hsnRows.map((r) => ({ ...r })) },
  };

  return {
    periodLabel: bounds.label,
    isDraftPreparation: true,
    filed: false,
    disclaimer:
      "GSTR-1 preparation data only. Generating JSON or reports does not file returns with the GST portal.",
    counts: {
      b2b: b2b.length,
      b2c: b2c.length,
      exports: exportsList.length,
      cdnr: cdnr.length,
      hsnGroups: hsnRows.length,
    },
    warnings,
    hsnSummary: hsnRows.map((r) => ({ ...r })),
    gstnJson,
  };
}

export function prepareGstr3b(businessId: string, fy: string, period?: string | null) {
  const overview = getGstOverview(businessId, fy, period);
  return {
    periodLabel: overview.periodLabel,
    isDraftPreparation: true,
    filed: false,
    disclaimer:
      "GSTR-3B preparation summary for review. Actual filing requires authorized GST portal or GSP submission.",
    table3_1: {
      outwardTaxableSupplies: overview.taxableTurnover,
      exemptAndNilRated: overview.exemptTurnover,
      igstPayable: overview.breakdown.outIgst,
      cgstPayable: overview.breakdown.outCgst,
      sgstPayable: overview.breakdown.outSgst,
      cessPayable: overview.breakdown.outCess,
    },
    table4_itc: {
      eligibleItc: overview.eligibleItc,
      ineligibleItc: overview.ineligibleItc,
      pendingReviewItc: overview.pendingItc,
      reversedItc: overview.reversedItc,
    },
    netTaxLiability: overview.netEstimatedLiability,
  };
}

export function importAndReconcileGstData(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    reconType: "gstr1" | "gstr2b" | "gstr3b";
    returnPeriod: string;
    rows: Array<{
      invoiceNo: string;
      gstin?: string;
      invoiceDate?: string;
      taxableValue: number;
      taxAmount: number;
    }>;
  }
) {
  const db = getDb();
  const isPurchaseRecon = input.reconType === "gstr2b";

  const internalRows = isPurchaseRecon
    ? (db
        .prepare(
          `SELECT id, COALESCE(NULLIF(TRIM(supplier_invoice_no), ''), bill_no) as ref_no,
                  supplier_gstin as gstin, bill_date as doc_date,
                  (subtotal - return_amount) as taxable_value, tax_amount
           FROM purchase_invoices WHERE business_id = ? AND status = 'confirmed'`
        )
        .all(businessId) as Array<{
        id: string;
        ref_no: string;
        gstin: string | null;
        doc_date: string;
        taxable_value: number;
        tax_amount: number;
      }>)
    : (db
        .prepare(
          `SELECT id, invoice_no as ref_no,
                  customer_gstin as gstin, invoice_date as doc_date,
                  (subtotal - return_amount) as taxable_value, tax_amount
           FROM sales_invoices WHERE business_id = ? AND status = 'confirmed'`
        )
        .all(businessId) as Array<{
        id: string;
        ref_no: string;
        gstin: string | null;
        doc_date: string;
        taxable_value: number;
        tax_amount: number;
      }>);

  const byRef = new Map(internalRows.map((r) => [r.ref_no.trim().toUpperCase(), r]));
  const matchedIds = new Set<string>();

  const insertStmt = db.prepare(
    `INSERT INTO gst_reconciliation_records (
       id, business_id, recon_type, return_period, external_ref, external_gstin,
       external_date, external_taxable, external_tax, internal_invoice_id,
       internal_taxable, internal_tax, match_status, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  // Clear previous snapshot for same period/type so re-imports are clean
  db.prepare(
    "DELETE FROM gst_reconciliation_records WHERE business_id = ? AND recon_type = ? AND return_period = ?"
  ).run(businessId, input.reconType, input.returnPeriod);

  let matched = 0;
  let mismatched = 0;
  let missingInternal = 0;

  for (const ext of input.rows) {
    const key = ext.invoiceNo.trim().toUpperCase();
    const internal = byRef.get(key);
    if (!internal) {
      missingInternal++;
      insertStmt.run(
        `rec_${crypto.randomUUID()}`,
        businessId,
        input.reconType,
        input.returnPeriod,
        ext.invoiceNo,
        ext.gstin ?? null,
        ext.invoiceDate ?? null,
        roundMoney(ext.taxableValue),
        roundMoney(ext.taxAmount),
        null,
        0,
        0,
        "missing_internal",
        "Present in imported GST statement, missing in Mera Vyapar register."
      );
      continue;
    }

    matchedIds.add(internal.id);
    const gstinMismatch =
      ext.gstin &&
      internal.gstin &&
      ext.gstin.trim().toUpperCase() !== internal.gstin.trim().toUpperCase();
    const taxMismatch =
      Math.abs(roundMoney(ext.taxAmount) - roundMoney(internal.tax_amount)) > 1;

    let status = "matched";
    let note = "Matched cleanly";
    if (gstinMismatch) {
      status = "gstin_mismatch";
      note = `GSTIN mismatch (${ext.gstin} vs ${internal.gstin})`;
      mismatched++;
    } else if (taxMismatch) {
      status = "tax_mismatch";
      note = `Tax difference (Imported ₹${ext.taxAmount} vs Internal ₹${internal.tax_amount})`;
      mismatched++;
    } else {
      matched++;
    }

    insertStmt.run(
      `rec_${crypto.randomUUID()}`,
      businessId,
      input.reconType,
      input.returnPeriod,
      ext.invoiceNo,
      ext.gstin ?? null,
      ext.invoiceDate ?? null,
      roundMoney(ext.taxableValue),
      roundMoney(ext.taxAmount),
      internal.id,
      roundMoney(internal.taxable_value),
      roundMoney(internal.tax_amount),
      status,
      note
    );

    if (isPurchaseRecon) {
      db.prepare(
        `UPDATE gst_itc_records
         SET reconciliation_status = ?
         WHERE business_id = ? AND purchase_invoice_id = ?`
      ).run(status === "matched" ? "matched" : "mismatched", businessId, internal.id);
    }
  }

  recordAuditEvent(db, {
    businessId,
    userId,
    userName,
    userRole,
    module: "settings",
    actionType: "GST Reconciliation Run",
    entityType: "gst_reconciliation",
    entityId: `${input.reconType}:${input.returnPeriod}`,
    description: `Reconciled ${input.rows.length} ${input.reconType.toUpperCase()} rows (${matched} matched, ${mismatched} mismatched, ${missingInternal} missing internally)`,
  });

  return {
    totalImported: input.rows.length,
    matched,
    mismatched,
    missingInternal,
  };
}

export function listReconciliationRecords(
  businessId: string,
  reconType?: string,
  returnPeriod?: string
) {
  const db = getDb();
  const where = ["business_id = ?"];
  const params: Array<string> = [businessId];
  if (reconType && reconType !== "all") {
    where.push("recon_type = ?");
    params.push(reconType);
  }
  if (returnPeriod) {
    where.push("return_period = ?");
    params.push(returnPeriod);
  }
  const rows = db
    .prepare(
      `SELECT * FROM gst_reconciliation_records
       WHERE ${where.join(" AND ")}
       ORDER BY created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export function listEinvoices(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT e.*, s.invoice_date, s.customer_name, s.customer_gstin, s.total_amount
       FROM gst_einvoices e
       JOIN sales_invoices s ON s.id = e.sales_invoice_id
       WHERE e.business_id = ?
       ORDER BY e.created_at DESC`
    )
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export async function generateEinvoice(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  salesInvoiceId: string,
  idempotencyKey?: string
) {
  const db = getDb();
  if (idempotencyKey) {
    const dup = db
      .prepare("SELECT * FROM gst_einvoices WHERE business_id = ? AND idempotency_key = ?")
      .get(businessId, idempotencyKey) as Record<string, unknown> | undefined;
    if (dup) return { ...dup, duplicate: true };
  }

  const config = getGstConfig(businessId);
  if (!config.einvoice_enabled) {
    throw new Error("E-Invoicing is disabled in GST Settings for this business.");
  }

  const inv = db
    .prepare("SELECT *, invoice_no as invoice_number FROM sales_invoices WHERE id = ? AND business_id = ?")
    .get(salesInvoiceId, businessId) as Record<string, unknown> | undefined;
  if (!inv) throw new Error("Sales invoice not found.");
  if (!inv.customer_gstin) {
    throw new Error("B2B recipient GSTIN is required to generate an E-Invoice.");
  }

  const items = db
    .prepare("SELECT * FROM sales_items WHERE invoice_id = ?")
    .all(salesInvoiceId) as Array<Record<string, unknown>>;

  const payload = {
    Version: "1.1",
    TranDtls: { TaxSch: "GST", SupTyp: "B2B" },
    DocDtls: { Typ: "INV", No: inv.invoice_number, Dt: inv.invoice_date },
    SellerDtls: { Gstin: config.gstin, LglNm: config.legal_name, Stcd: config.state_code },
    BuyerDtls: { Gstin: inv.customer_gstin, LglNm: inv.customer_name },
    ItemList: items.map((it, idx) => ({
      SlNo: String(idx + 1),
      PrdDesc: it.product_name,
      HsnCd: it.hsn_code || "",
      Qty: it.quantity,
      UnitPrice: it.unit_price,
      GstRt: it.gst_rate,
    })),
    ValDtls: {
      AssVal: inv.subtotal,
      CgstVal: inv.cgst_amount,
      SgstVal: inv.sgst_amount,
      IgstVal: inv.igst_amount,
      TotInvVal: inv.total_amount,
    },
  };

  const irpUrl = process.env.GST_IRP_API_URL;
  const irpKey = process.env.GST_IRP_API_KEY;
  const id = `einv_${crypto.randomUUID()}`;

  if (!irpUrl || !irpKey) {
    db.prepare(
      `INSERT OR REPLACE INTO gst_einvoices (
         id, business_id, sales_invoice_id, invoice_number, status,
         error_message, payload_json, idempotency_key, updated_at
       ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      salesInvoiceId,
      String(inv.invoice_number),
      "IRP gateway not configured (GST_IRP_API_URL / GST_IRP_API_KEY missing). Prepared IRP JSON payload saved; IRN cannot be generated without an authorized IRP integration.",
      JSON.stringify(payload),
      idempotencyKey ?? null
    );

    return {
      id,
      status: "pending",
      irpConfigured: false,
      payload,
      message:
        "Prepared IRP JSON payload saved. Live IRN & QR code require authorized IRP integration.",
    };
  }

  try {
    const res = await fetch(irpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${irpKey}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`IRP HTTP ${res.status}`);
    const irpResp = (await res.json()) as {
      Irn?: string;
      AckNo?: string;
      AckDt?: string;
      SignedQRCode?: string;
    };

    db.prepare(
      `INSERT OR REPLACE INTO gst_einvoices (
         id, business_id, sales_invoice_id, invoice_number, irn, ack_no,
         ack_date, signed_qr_data, status, payload_json, response_json,
         idempotency_key, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'generated', ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      salesInvoiceId,
      String(inv.invoice_number),
      irpResp.Irn ?? null,
      irpResp.AckNo ?? null,
      irpResp.AckDt ?? null,
      irpResp.SignedQRCode ?? null,
      JSON.stringify(payload),
      JSON.stringify(irpResp),
      idempotencyKey ?? null
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "sales",
      actionType: "E-Invoice Generated",
      entityType: "gst_einvoice",
      entityId: id,
      transactionRef: String(inv.invoice_number),
      description: `Generated E-Invoice IRN for ${String(inv.invoice_number)}`,
    });

    return { id, status: "generated", irpConfigured: true, ...irpResp };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "IRP request failed";
    db.prepare(
      `INSERT OR REPLACE INTO gst_einvoices (
         id, business_id, sales_invoice_id, invoice_number, status,
         error_message, payload_json, idempotency_key, updated_at
       ) VALUES (?, ?, ?, ?, 'failed', ?, ?, ?, datetime('now'))`
    ).run(
      id,
      businessId,
      salesInvoiceId,
      String(inv.invoice_number),
      msg,
      JSON.stringify(payload),
      idempotencyKey ?? null
    );
    return { id, status: "failed", irpConfigured: true, error: msg };
  }
}

export function listEwayBills(businessId: string) {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM gst_eway_bills WHERE business_id = ? ORDER BY created_at DESC")
    .all(businessId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...r }));
}

export async function generateEwayBill(
  businessId: string,
  userId: string,
  userName: string,
  userRole: string,
  input: {
    documentType: string;
    documentId: string;
    documentNumber: string;
    consignmentValue: number;
    transporterName?: string;
    transporterId?: string;
    vehicleNumber?: string;
    transportMode: string;
    distanceKm: number;
    dispatchFrom: string;
    shipTo: string;
    idempotencyKey?: string;
  }
) {
  const db = getDb();
  if (input.idempotencyKey) {
    const dup = db
      .prepare("SELECT * FROM gst_eway_bills WHERE business_id = ? AND idempotency_key = ?")
      .get(businessId, input.idempotencyKey) as Record<string, unknown> | undefined;
    if (dup) return { ...dup, duplicate: true };
  }

  if (!input.dispatchFrom?.trim() || !input.shipTo?.trim()) {
    throw new Error("Dispatch From and Ship To addresses/PINs are required.");
  }

  const payload = { ...input };
  const ewbUrl = process.env.GST_EWB_API_URL;
  const ewbKey = process.env.GST_EWB_API_KEY;
  const id = `ewb_${crypto.randomUUID()}`;

  if (!ewbUrl || !ewbKey) {
    db.prepare(
      `INSERT INTO gst_eway_bills (
         id, business_id, document_type, document_id, document_number,
         transporter_name, transporter_id, vehicle_number, transport_mode,
         distance_km, dispatch_from, ship_to, consignment_value, status,
         error_message, payload_json, idempotency_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    ).run(
      id,
      businessId,
      input.documentType,
      input.documentId,
      input.documentNumber,
      input.transporterName ?? null,
      input.transporterId ?? null,
      input.vehicleNumber ?? null,
      input.transportMode,
      Number(input.distanceKm || 0),
      input.dispatchFrom,
      input.shipTo,
      roundMoney(input.consignmentValue),
      "E-Way Bill gateway not configured (GST_EWB_API_URL / GST_EWB_API_KEY missing). Consignment payload saved; EWB number cannot be issued without authorized NIC/GSP integration.",
      JSON.stringify(payload),
      input.idempotencyKey ?? null
    );
    return {
      id,
      status: "pending",
      gatewayConfigured: false,
      message:
        "E-Way Bill consignment payload saved. Live EWB number requires authorized NIC/GSP API.",
    };
  }

  try {
    const res = await fetch(ewbUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ewbKey}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`EWB API HTTP ${res.status}`);
    const ewbResp = (await res.json()) as {
      ewayBillNo?: string;
      ewayBillDate?: string;
      validUpto?: string;
    };

    db.prepare(
      `INSERT INTO gst_eway_bills (
         id, business_id, document_type, document_id, document_number,
         ewb_no, valid_from, valid_until, transporter_name, transporter_id,
         vehicle_number, transport_mode, distance_km, dispatch_from, ship_to,
         consignment_value, status, payload_json, response_json, idempotency_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generated', ?, ?, ?)`
    ).run(
      id,
      businessId,
      input.documentType,
      input.documentId,
      input.documentNumber,
      ewbResp.ewayBillNo ?? null,
      ewbResp.ewayBillDate ?? null,
      ewbResp.validUpto ?? null,
      input.transporterName ?? null,
      input.transporterId ?? null,
      input.vehicleNumber ?? null,
      input.transportMode,
      Number(input.distanceKm || 0),
      input.dispatchFrom,
      input.shipTo,
      roundMoney(input.consignmentValue),
      JSON.stringify(payload),
      JSON.stringify(ewbResp),
      input.idempotencyKey ?? null
    );

    recordAuditEvent(db, {
      businessId,
      userId,
      userName,
      userRole,
      module: "sales",
      actionType: "E-Way Bill Generated",
      entityType: "gst_eway_bill",
      entityId: id,
      transactionRef: input.documentNumber,
      description: `Generated E-Way Bill for ${input.documentNumber}`,
    });

    return { id, status: "generated", gatewayConfigured: true, ...ewbResp };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "E-Way Bill API failed";
    db.prepare(
      `INSERT INTO gst_eway_bills (
         id, business_id, document_type, document_id, document_number,
         transporter_name, transporter_id, vehicle_number, transport_mode,
         distance_km, dispatch_from, ship_to, consignment_value, status,
         error_message, payload_json, idempotency_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'failed', ?, ?, ?)`
    ).run(
      id,
      businessId,
      input.documentType,
      input.documentId,
      input.documentNumber,
      input.transporterName ?? null,
      input.transporterId ?? null,
      input.vehicleNumber ?? null,
      input.transportMode,
      Number(input.distanceKm || 0),
      input.dispatchFrom,
      input.shipTo,
      roundMoney(input.consignmentValue),
      msg,
      JSON.stringify(payload),
      input.idempotencyKey ?? null
    );
    return { id, status: "failed", gatewayConfigured: true, error: msg };
  }
}

export function getGstReport(
  businessId: string,
  reportKey: GstReportKey,
  fy: string,
  period?: string | null,
  page = 1,
  pageSize = 20
) {
  const db = getDb();
  const bounds = getTaxPeriodBounds(fy, period);
  let title = "GST Report";
  let columns: string[] = [];
  let allRows: Array<Array<string | number>> = [];

  switch (reportKey) {
    case "gst_sales_register":
    case "output_tax_report": {
      title = reportKey === "gst_sales_register" ? "GST Sales Register" : "Output Tax Report";
      columns = ["Invoice No", "Date", "Customer", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "Cess", "Total"];
      const rows = db
        .prepare(
          `SELECT invoice_no as invoice_number, invoice_date, customer_name, customer_gstin,
                  (subtotal - return_amount) as taxable, cgst_amount, sgst_amount, igst_amount, cess_amount, total_amount
           FROM sales_invoices
           WHERE business_id = ? AND status = 'confirmed' AND invoice_date BETWEEN ? AND ?
           ORDER BY invoice_date DESC`
        )
        .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;
      allRows = rows.map((r) => [
        String(r.invoice_number),
        String(r.invoice_date),
        String(r.customer_name || "Walk-in"),
        String(r.customer_gstin || "Unregistered"),
        Number(r.taxable),
        Number(r.cgst_amount),
        Number(r.sgst_amount),
        Number(r.igst_amount),
        Number(r.cess_amount ?? 0),
        Number(r.total_amount),
      ]);
      break;
    }
    case "gst_purchase_register": {
      title = "GST Purchase Register";
      columns = ["Bill No", "Date", "Supplier", "GSTIN", "Taxable", "CGST", "SGST", "IGST", "Total"];
      const rows = db
        .prepare(
          `SELECT bill_no, bill_date, supplier_name, supplier_gstin,
                  (subtotal - return_amount) as taxable, cgst_amount, sgst_amount, igst_amount, total_amount
           FROM purchase_invoices
           WHERE business_id = ? AND status = 'confirmed' AND bill_date BETWEEN ? AND ?
           ORDER BY bill_date DESC`
        )
        .all(businessId, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;
      allRows = rows.map((r) => [
        String(r.bill_no),
        String(r.bill_date),
        String(r.supplier_name || "Supplier"),
        String(r.supplier_gstin || "Unregistered"),
        Number(r.taxable),
        Number(r.cgst_amount),
        Number(r.sgst_amount),
        Number(r.igst_amount),
        Number(r.total_amount),
      ]);
      break;
    }
    case "cgst_summary":
    case "sgst_summary":
    case "igst_summary":
    case "cess_summary":
    case "gst_liability": {
      const ov = getGstOverview(businessId, fy, period);
      title =
        reportKey === "cgst_summary"
          ? "CGST Summary"
          : reportKey === "sgst_summary"
          ? "SGST Summary"
          : reportKey === "igst_summary"
          ? "IGST Summary"
          : reportKey === "cess_summary"
          ? "Cess Summary"
          : "GST Liability Report";
      columns = ["Tax Component", "Output Tax", "Input Tax", "Net Estimated"];
      allRows = [
        ["CGST", ov.breakdown.outCgst, ov.breakdown.inCgst, roundMoney(Math.max(0, ov.breakdown.outCgst - ov.breakdown.inCgst))],
        ["SGST / UTGST", ov.breakdown.outSgst, ov.breakdown.inSgst, roundMoney(Math.max(0, ov.breakdown.outSgst - ov.breakdown.inSgst))],
        ["IGST", ov.breakdown.outIgst, ov.breakdown.inIgst, roundMoney(Math.max(0, ov.breakdown.outIgst - ov.breakdown.inIgst))],
        ["Cess", ov.breakdown.outCess, ov.breakdown.inCess, roundMoney(Math.max(0, ov.breakdown.outCess - ov.breakdown.inCess))],
      ];
      break;
    }
    case "hsn_summary": {
      title = "HSN-wise Summary";
      columns = ["HSN/SAC", "Unit", "Quantity", "Taxable Value", "Total Tax"];
      const g1 = prepareGstr1(businessId, fy, period);
      allRows = g1.hsnSummary.map((r) => [
        String(r.hsn_code),
        String(r.unit),
        Number(r.total_qty),
        roundMoney(Number(r.taxable_value)),
        roundMoney(Number(r.total_tax)),
      ]);
      break;
    }
    case "rate_summary": {
      title = "Tax Rate-wise Summary";
      columns = ["GST Rate (%)", "Taxable Value", "Total Tax"];
      const ov = getGstOverview(businessId, fy, period);
      allRows = ov.rateDistribution.map((r) => [
        `${r.rate}%`,
        roundMoney(r.taxable_value),
        roundMoney(r.tax_amount),
      ]);
      break;
    }
    case "itc_report": {
      title = "Input Tax Credit (ITC) Report";
      columns = ["Bill No", "Supplier GSTIN", "Date", "Taxable", "CGST", "SGST", "IGST", "Eligibility", "Recon"];
      const itc = syncAndListItcRecords(businessId, fy, period);
      allRows = itc.map((r) => [
        String(r.bill_no),
        String(r.supplier_gstin || "—"),
        String(r.invoice_date),
        Number(r.taxable_value),
        Number(r.cgst),
        Number(r.sgst),
        Number(r.igst),
        String(r.eligibility),
        String(r.reconciliation_status),
      ]);
      break;
    }
    case "itc_reconciliation": {
      title = "ITC Reconciliation Report";
      columns = ["Type", "Period", "External Ref", "Ext Tax", "Internal Tax", "Status", "Notes"];
      const recs = listReconciliationRecords(businessId);
      allRows = recs.map((r) => [
        String(r.recon_type).toUpperCase(),
        String(r.return_period),
        String(r.external_ref || "—"),
        Number(r.external_tax),
        Number(r.internal_tax),
        String(r.match_status),
        String(r.notes || ""),
      ]);
      break;
    }
    case "einvoice_register": {
      title = "E-Invoice Register";
      columns = ["Invoice No", "Date", "Customer", "GSTIN", "IRN", "Status"];
      const einvs = listEinvoices(businessId);
      allRows = einvs.map((r) => [
        String(r.invoice_number),
        String(r.invoice_date),
        String(r.customer_name || "—"),
        String(r.customer_gstin || "—"),
        String(r.irn || "Pending IRP"),
        String(r.status),
      ]);
      break;
    }
    case "eway_bill_register": {
      title = "E-Way Bill Register";
      columns = ["Document No", "Type", "EWB No", "Mode", "Value", "Status"];
      const ewbs = listEwayBills(businessId);
      allRows = ewbs.map((r) => [
        String(r.document_number),
        String(r.document_type),
        String(r.ewb_no || "Pending NIC"),
        String(r.transport_mode),
        Number(r.consignment_value),
        String(r.status),
      ]);
      break;
    }
    case "credit_note_register":
    case "debit_note_register": {
      const isCredit = reportKey === "credit_note_register";
      title = isCredit ? "Credit Note Register" : "Debit Note Register";
      columns = ["Doc No", "Date", "Party", "Taxable", "Total Tax", "Total"];
      const table = isCredit ? "sales_invoices" : "purchase_invoices";
      const dateCol = isCredit ? "invoice_date" : "bill_date";
      const numCol = isCredit ? "invoice_no" : "bill_no";
      const partyCol = isCredit ? "customer_name" : "supplier_name";
      const docType = isCredit ? "credit_note" : "debit_note";
      const rows = db
        .prepare(
          `SELECT ${numCol} as doc_no, ${dateCol} as doc_date, ${partyCol} as party,
                  subtotal as taxable, tax_amount, total_amount
           FROM ${table}
           WHERE business_id = ? AND document_type = ? AND ${dateCol} BETWEEN ? AND ?`
        )
        .all(businessId, docType, bounds.startDate, bounds.endDate) as Array<Record<string, unknown>>;
      allRows = rows.map((r) => [
        String(r.doc_no),
        String(r.doc_date),
        String(r.party || "—"),
        Number(r.taxable),
        Number(r.tax_amount),
        Number(r.total_amount),
      ]);
      break;
    }
    case "gstr1_prep": {
      title = "GSTR-1 Preparation Report (Draft)";
      columns = ["Section", "Count", "Status"];
      const g1 = prepareGstr1(businessId, fy, period);
      allRows = [
        ["B2B Supplies", g1.counts.b2b, "Prepared (Not Filed)"],
        ["B2C Supplies", g1.counts.b2c, "Prepared (Not Filed)"],
        ["Exports", g1.counts.exports, "Prepared (Not Filed)"],
        ["Credit/Debit Notes", g1.counts.cdnr, "Prepared (Not Filed)"],
        ["HSN Groups", g1.counts.hsnGroups, "Prepared (Not Filed)"],
      ];
      break;
    }
    case "gstr3b_prep": {
      title = "GSTR-3B Preparation Report (Draft)";
      columns = ["Table", "Amount", "Status"];
      const g3 = prepareGstr3b(businessId, fy, period);
      allRows = [
        ["3.1 Outward Taxable Turnover", g3.table3_1.outwardTaxableSupplies, "Prepared"],
        ["3.1 Exempt & Nil-Rated", g3.table3_1.exemptAndNilRated, "Prepared"],
        ["4. Eligible ITC", g3.table4_itc.eligibleItc, "Review Required"],
        ["Net Estimated Tax Liability", g3.netTaxLiability, "Not Filed"],
      ];
      break;
    }
  }

  const totalCount = allRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(totalPages, Math.max(1, page));
  const pagedRows = allRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return {
    key: reportKey,
    title,
    periodLabel: bounds.label,
    columns,
    rows: pagedRows,
    totalCount,
    page: safePage,
    pageSize,
  };
}
