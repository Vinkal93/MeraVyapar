import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { hasPermission } from "../src/lib/permissions";
import { calculateInvoiceTotals } from "../src/lib/sales-calc";
import {
  determineSupplyTreatment,
  validateGstinFormat,
  validateHsnSacCode,
} from "../src/lib/gst-engine";
import {
  createTaxRule,
  generateEinvoice,
  generateEwayBill,
  getGstConfig,
  getGstOverview,
  getGstReport,
  getProductsMissingHsn,
  importAndReconcileGstData,
  prepareGstr1,
  prepareGstr3b,
  resolveEffectiveTaxRule,
  syncAndListItcRecords,
  updateItcClassification,
  upsertGstConfig,
  upsertHsnSac,
  verifyGstinWithProvider,
} from "../src/lib/gst-service";
import { createProduct } from "../src/lib/inventory-service";
import { createSalesInvoice } from "../src/lib/sales-service";
import { createPurchase } from "../src/lib/purchase-service";
import { createSupplier } from "../src/lib/supplier-service";

describe("Mera Vyapar GST & Tax Management Module", () => {
  const db = getDb();
  const bizA = `biz_gst_a_${crypto.randomUUID()}`;
  const bizB = `biz_gst_b_${crypto.randomUUID()}`;
  const userId = `usr_gst_${crypto.randomUUID()}`;
  let prodId = "";
  let supId = "";
  let saleId = "";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "GST Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, plan, round_off_enabled) VALUES (?, ?, 'free', 0)"
    ).run(bizA, "GST Test Enterprises");
    db.prepare(
      "INSERT INTO businesses (id, name, plan) VALUES (?, ?, 'free')"
    ).run(bizB, "Other Tenant GST");

    prodId = createProduct(bizA, userId, "GST Tester", {
      name: "GST Widget",
      sku: "GW-1",
      salePrice: 1000,
      costPrice: 700,
      gstRate: 18,
      openingStock: 50,
    }).id;

    supId = String(
      (
        createSupplier(bizA, userId, "GST Tester", {
          name: "GST Vendor",
          phone: "9898989898",
          gstin: "27AABCU9603R1ZM",
        }) as { id: string }
      ).id
    );
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("Validates GSTIN format & check-digit and never fakes live portal verification", async () => {
    const valid = validateGstinFormat("27aabcu9603r1zm");
    assert.equal(valid.validFormat, true);
    assert.equal(valid.stateCode, "27");
    assert.equal(valid.stateName, "Maharashtra");

    const bad = validateGstinFormat("27INVALID");
    assert.equal(bad.validFormat, false);

    const liveCheck = await verifyGstinWithProvider(
      bizA,
      userId,
      "GST Tester",
      "owner",
      "27AABCU9603R1ZM"
    );
    assert.equal(liveCheck.verified, false);
    assert.equal(liveCheck.status, "provider_not_configured");
  });

  it("Configures Regular and Composition GST settings with audit trail", () => {
    const reg = upsertGstConfig(bizA, userId, "GST Tester", "owner", {
      legal_name: "GST Test Enterprises Pvt Ltd",
      gstin: "27AABCU9603R1ZM",
      registration_type: "regular",
      einvoice_enabled: 1,
    });
    assert.equal(reg.state_code, "27");
    assert.equal(reg.composition_scheme, 0);

    const comp = upsertGstConfig(bizB, userId, "GST Tester", "owner", {
      registration_type: "composition",
      composition_rate: 1,
    });
    assert.equal(comp.composition_scheme, 1);
    assert.equal(comp.default_invoice_type, "bill_of_supply");
  });

  it("Calculates intra-state, inter-state, UTGST, inclusive, discounts, cess, exempt & composition", () => {
    // Intra-state 1000 @ 18% -> CGST 90, SGST 90, Total 1180
    const intra = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 1000, gstRate: 18 }],
      isInterstate: false,
    });
    assert.equal(intra.cgstAmount, 90);
    assert.equal(intra.sgstAmount, 90);
    assert.equal(intra.igstAmount, 0);
    assert.equal(intra.totalAmount, 1180);

    // Inter-state 1000 @ 18% -> IGST 180, Total 1180
    const inter = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 1000, gstRate: 18 }],
      isInterstate: true,
    });
    assert.equal(inter.cgstAmount, 0);
    assert.equal(inter.igstAmount, 180);
    assert.equal(inter.totalAmount, 1180);

    // UTGST (Chandigarh 04)
    const posUt = determineSupplyTreatment({
      supplierStateCode: "04",
      placeOfSupply: "04",
    });
    assert.equal(posUt.isInterstate, false);
    assert.equal(posUt.isUtgst, true);

    // Tax-inclusive 1180 @ 18% -> taxable 1000, total 1180
    const incl = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 1180, gstRate: 18, taxInclusive: true }],
    });
    assert.equal(incl.taxableTotal, 1000);
    assert.equal(incl.taxTotal, 180);

    // Item + bill discounts + cess + exempt line
    const mixed = calculateInvoiceTotals({
      items: [
        { quantity: 1, unitPrice: 1100, discountAmount: 100, gstRate: 18, cessRate: 5 },
        { quantity: 1, unitPrice: 500, gstRate: 18, supplyType: "exempt" },
      ],
      discountType: "percent",
      discountValue: 10,
    });
    assert.equal(mixed.billDiscountAmount, 150);
    assert.equal(mixed.cessAmount, 45); // 1000 * 5% * 0.9 = 45

    // Composition Bill of Supply charges 0 tax
    const compInv = calculateInvoiceTotals({
      items: [{ quantity: 1, unitPrice: 1000, gstRate: 18 }],
      isComposition: true,
    });
    assert.equal(compInv.taxTotal, 0);
    assert.equal(compInv.totalAmount, 1000);
  });

  it("Manages HSN/SAC codes, missing HSN warnings, and effective-dated tax rules", () => {
    assert.equal(validateHsnSacCode("8517", "HSN").valid, true);
    assert.equal(validateHsnSacCode("998314", "SAC").valid, true);
    assert.equal(validateHsnSacCode("12", "HSN").valid, false);

    upsertHsnSac(bizA, userId, "GST Tester", "owner", {
      code: "8517",
      codeType: "HSN",
      description: "Telecom Apparatus",
      gstRate: 18,
    });
    assert.ok(getProductsMissingHsn(bizA).length >= 1);

    createTaxRule(bizA, userId, "GST Tester", "owner", {
      taxCategory: "Electronics",
      rate: 18,
      effectiveFrom: "2026-01-01",
      hsnSacCode: "8517",
    });
    const rule = resolveEffectiveTaxRule(bizA, {
      hsnSacCode: "8517",
      date: "2026-06-01",
    });
    assert.equal(Number(rule?.rate), 18);
  });

  it("Tracks purchase ITC review workflow, GSTR-1/3B preparation, GSTR-2B reconciliation & E-Invoice/EWB honesty", async () => {
    const pur = createPurchase(bizA, userId, "GST Tester", {
      supplierId: supId,
      supplierInvoiceNo: "VEND-101",
      items: [
        {
          productId: prodId,
          name: "GST Widget",
          quantity: 10,
          unitRate: 700,
          gstRate: 18,
        },
      ],
      paymentMethod: "cash",
      amountPaid: 8260,
      idempotencyKey: "gst-pur-1",
    });

    const sale = createSalesInvoice(
      bizA,
      userId,
      "GST Tester",
      {
        customerName: "B2B Buyer",
        customerGstin: "27AABCU9603R1ZM",
        items: [{ productId: prodId, name: "GST Widget", quantity: 2, unitPrice: 1000 }],
        paymentMethod: "upi",
        paymentReference: "UTR-GST-1",
        amountReceived: 2360,
        idempotencyKey: "gst-sale-1",
      },
      { canDiscount: true, canPriceOverride: true }
    );
    saleId = sale.invoiceId;

    const itcBefore = syncAndListItcRecords(bizA, "2026-27", "full_year");
    assert.equal(itcBefore.length, 1);
    assert.equal(itcBefore[0].eligibility, "pending_review");

    // Pending ITC is not auto-claimed!
    const ovPending = getGstOverview(bizA, "2026-27", "full_year");
    assert.equal(ovPending.eligibleItc, 0);

    updateItcClassification(bizA, userId, "GST Tester", "owner", String(itcBefore[0].id), {
      eligibility: "eligible",
      reason: "Matched with GSTR-2B",
    });

    const ovEligible = getGstOverview(bizA, "2026-27", "full_year");
    assert.equal(ovEligible.eligibleItc, 1260);
    assert.equal(ovEligible.outputGst, 360);

    const g1 = prepareGstr1(bizA, "2026-27", "full_year");
    assert.equal(g1.filed, false);
    assert.equal(g1.isDraftPreparation, true);
    assert.equal(g1.counts.b2b, 1);

    const g3 = prepareGstr3b(bizA, "2026-27", "full_year");
    assert.equal(g3.filed, false);
    assert.equal(g3.table4_itc.eligibleItc, 1260);

    const recon = importAndReconcileGstData(bizA, userId, "GST Tester", "owner", {
      reconType: "gstr2b",
      returnPeriod: "2026-12",
      rows: [
        {
          invoiceNo: "VEND-101",
          gstin: "27AABCU9603R1ZM",
          taxableValue: 7000,
          taxAmount: 1260,
        },
        {
          invoiceNo: "MISSING-999",
          gstin: "27AABCU9603R1ZM",
          taxableValue: 1000,
          taxAmount: 180,
        },
      ],
    });
    assert.equal(recon.matched, 1);
    assert.equal(recon.missingInternal, 1);

    // E-Invoice & E-Way Bill without live gateway creds must never invent IRN/EWB
    const einv = await generateEinvoice(
      bizA,
      userId,
      "GST Tester",
      "owner",
      saleId,
      "einv-idem-1"
    );
    assert.equal(einv.status, "pending");
    assert.equal(einv.irpConfigured, false);

    const ewb = await generateEwayBill(bizA, userId, "GST Tester", "owner", {
      documentType: "tax_invoice",
      documentId: pur.purchaseId,
      documentNumber: pur.billNo,
      consignmentValue: 55000,
      transportMode: "road",
      distanceKm: 40,
      dispatchFrom: "400001",
      shipTo: "411001",
      idempotencyKey: "ewb-idem-1",
    });
    assert.equal(ewb.status, "pending");
    assert.equal(ewb.gatewayConfigured, false);

    // Reports & Tenant Isolation
    const rep = getGstReport(bizA, "gst_sales_register", "2026-27", "full_year");
    assert.equal(rep.rows.length, 1);
    const otherConfig = getGstConfig(bizB);
    assert.equal(otherConfig.business_id, bizB);
    assert.equal(getGstReport(bizB, "gst_sales_register", "2026-27", "full_year").rows.length, 0);
  });

  it("Enforces RBAC permissions for GST compliance", () => {
    assert.equal(hasPermission("owner", "gst:manage_rules"), true);
    assert.equal(hasPermission("manager", "gst:manage_itc"), true);
    assert.equal(hasPermission("manager", "gst:manage_rules"), false);
    assert.equal(hasPermission("cashier", "gst:view"), false);
  });
});
