import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import { getDashboardSummary, globalSearch } from "../src/lib/dashboard-service";
import { buildReportXlsxBuffer } from "../src/lib/excel-export";
import { createProduct } from "../src/lib/inventory-service";
import {
  ensureInvoiceVerificationToken,
  getAuthorizedInvoiceDetails,
  getPublicInvoiceVerification,
  manualLookupPublicInvoice,
  requestInvoiceOtp,
  revokeInvoiceVerificationToken,
  verifyInvoiceOtp,
} from "../src/lib/invoice-verification-service";
import { getPartyProfile, updatePartyCreditConfig } from "../src/lib/party-profile-service";
import { createPurchase } from "../src/lib/purchase-service";
import {
  convertQuotationToInvoice,
  createQuotation,
  updateQuotationStatus,
} from "../src/lib/quotation-service";
import {
  deleteSavedCustomReport,
  duplicateSavedCustomReport,
  executeCustomReport,
  listSavedCustomReports,
  runUniversalLibraryReport,
  saveCustomReport,
} from "../src/lib/reports-library";
import { cancelSalesInvoice, createSalesInvoice } from "../src/lib/sales-service";

describe("Mera Vyapar Advanced ERP, Reporting, CRM & QR Verification Upgrade", () => {
  const db = getDb();
  const bizA = `biz_erp_a_${crypto.randomUUID()}`;
  const bizB = `biz_erp_b_${crypto.randomUUID()}`;
  const userId = `usr_erp_${crypto.randomUUID()}`;
  const gstinA = "27AABCU9603R1ZM";

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "ERP Tester", `${userId}@example.in`, "hash");
    db.prepare(
      "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, 'free')"
    ).run(bizA, "Radhe Enterprises", gstinA);
    db.prepare(
      "INSERT INTO businesses (id, name, gstin, plan) VALUES (?, ?, ?, 'free')"
    ).run(bizB, "Isolated Tenant Co", "29AABCI1234F1Z2");
    initializeBusinessAccounting(db, bizA);
    initializeBusinessAccounting(db, bizB);
  });

  after(() => {
    db.prepare("DELETE FROM businesses WHERE id IN (?, ?)").run(bizA, bizB);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("1. Reports Library, Custom Report Builder, Real XLSX Export & KPI Reconciliation", async () => {
    const prod = createProduct(bizA, userId, "ERP Tester", {
      name: "ACC Cement 50kg",
      sku: `ACC-${Date.now()}`,
      category: "Cement",
      unit: "bag",
      costPrice: 300,
      salePrice: 400,
      openingStock: 0,
      lowStockThreshold: 5,
      gstRate: 0,
    });

    const supId = `sup_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO suppliers (id, business_id, name, phone, gstin, balance) VALUES (?, ?, ?, ?, ?, 0)"
    ).run(supId, bizA, "Radhe Cement Agency", "9811111111", "27AAACR1111A1Z5");

    const custId = `cust_${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO customers (id, business_id, name, phone, gstin, balance) VALUES (?, ?, ?, ?, ?, 0)"
    ).run(custId, bizA, "Radhe Traders", "9822222222", "27AAACT2222B1Z9");

    const today = new Date().toISOString().slice(0, 10);

    createPurchase(bizA, userId, "ERP Tester", {
      supplierId: supId,
      billDate: today,
      amountPaid: 0,
      paymentMethod: "credit",
      items: [{ productId: prod.id, name: prod.name, unit: "bag", quantity: 20, unitRate: 300, gstRate: 0 }],
    });

    createSalesInvoice(
      bizA,
      userId,
      "ERP Tester",
      {
        customerId: custId,
        customerName: "Radhe Traders",
        customerPhone: "9822222222",
        invoiceDate: today,
        paymentMethod: "cash",
        amountReceived: 1000,
        items: [{ productId: prod.id, name: prod.name, quantity: 10, unitPrice: 400, gstRate: 0 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const dash = getDashboardSummary(bizA, "thisMonth");
    const salesReg = runUniversalLibraryReport(bizA, "sales_register", "thisMonth");
    const custOut = runUniversalLibraryReport(bizA, "customer_outstanding", "thisMonth");
    const supOut = runUniversalLibraryReport(bizA, "supplier_outstanding", "thisMonth");
    const stockVal = runUniversalLibraryReport(bizA, "stock_valuation_lib", "thisMonth");

    assert.equal(salesReg.rows.length, 1);
    assert.equal(Number(salesReg.rows[0].total), dash.totalSales);
    assert.equal(Number(custOut.rows[0].balance), dash.accountsReceivable);
    assert.equal(Number(supOut.rows[0].balance), dash.accountsPayable);
    assert.equal(Number(stockVal.rows[0].val), dash.inventoryValuation);

    // Custom Report Builder + Save + Duplicate + Delete + Real XLSX
    const customRes = executeCustomReport(bizA, {
      name: "Sales Custom",
      module: "sales",
      columns: ["date", "number", "party", "total", "pending"],
      filters: { startDate: today, endDate: today },
    });
    assert.equal(customRes.rows.length, 1);

    const saved = saveCustomReport(bizA, userId, "ERP Tester", {
      name: "Saved Sales Check",
      module: "sales",
      columns: ["date", "number", "party", "total"],
      filters: { startDate: today, endDate: today },
    }) as { id: string };
    assert.ok(saved.id);
    assert.equal(listSavedCustomReports(bizB).length, 0); // Tenant isolation

    const dup = duplicateSavedCustomReport(bizA, saved.id, userId, "ERP Tester") as { id: string };
    assert.equal(listSavedCustomReports(bizA).length, 2);
    assert.equal(deleteSavedCustomReport(bizA, dup.id), true);

    const xlsxBuf = await buildReportXlsxBuffer("Radhe Enterprises", salesReg);
    assert.ok(xlsxBuf.length > 500);
    // Real XLSX files are ZIP archives starting with "PK"
    assert.equal(xlsxBuf[0], 0x50);
    assert.equal(xlsxBuf[1], 0x4b);
  });

  it("2. Global Search (Name & GSTIN) + Complete Party Profile CRM & Credit Utilization", () => {
    const searchName = globalSearch(bizA, "Radhe");
    const custGroup = searchName.find((g) => g.category === "Customers");
    const supGroup = searchName.find((g) => g.category === "Suppliers");
    assert.ok(custGroup && custGroup.items.length >= 1);
    assert.ok(supGroup && supGroup.items.length >= 1);
    assert.ok(custGroup.items[0].href.includes("/customers?partyId="));

    const searchGstin = globalSearch(bizA, "27AAACR1111A1Z5");
    assert.ok(searchGstin.some((g) => g.category === "Suppliers"));

    const custId = custGroup.items[0].id;
    updatePartyCreditConfig(bizA, userId, "ERP Tester", "owner", {
      partyType: "customer",
      partyId: custId,
      creditLimit: 5000,
      maxCreditDays: 30,
      warningThresholdPct: 50,
      blockCreditSales: false,
      paymentTerms: "Net 30",
    });

    const profile = getPartyProfile(bizA, "customer", custId);
    assert.ok(profile);
    assert.equal(profile.kpis.totalOutstanding, 3000);
    assert.equal(profile.creditProfile.creditUtilizationPct, 60);
    assert.equal(profile.creditProfile.warningStatus, "Near Credit Limit");

    // Tenant isolation
    assert.equal(getPartyProfile(bizB, "customer", custId), null);
  });

  it("3. Quotations Lifecycle, Zero Premature Stock Impact & Single-Use Invoice Conversion", () => {
    const prod = createProduct(bizA, userId, "ERP Tester", {
      name: "Birla White Putty",
      sku: `PUT-${Date.now()}`,
      category: "Paints",
      unit: "bag",
      costPrice: 500,
      salePrice: 700,
      openingStock: 10,
      lowStockThreshold: 2,
      gstRate: 0,
    });

    const qtn = createQuotation(bizA, userId, "ERP Tester", {
      customerName: "Site Contractor",
      customerPhone: "9833333333",
      items: [{ productId: prod.id, productName: prod.name, unit: "bag", quantity: 4, unitPrice: 700, gstRate: 0 }],
    });
    assert.ok(qtn);
    const qId = String(qtn.quotation.id);

    // Stock MUST remain 10 before conversion
    const stockBefore = (db.prepare("SELECT stock_qty FROM products WHERE id = ?").get(prod.id) as { stock_qty: number }).stock_qty;
    assert.equal(stockBefore, 10);

    updateQuotationStatus(bizA, userId, "ERP Tester", qId, "accepted");
    const conv = convertQuotationToInvoice(bizA, userId, "ERP Tester", qId, "cash", 2800);
    assert.ok(conv.invoice.invoiceId);

    const stockAfter = (db.prepare("SELECT stock_qty FROM products WHERE id = ?").get(prod.id) as { stock_qty: number }).stock_qty;
    assert.equal(stockAfter, 6);

    // Duplicate conversion must be blocked
    assert.throws(() => convertQuotationToInvoice(bizA, userId, "ERP Tester", qId, "cash", 2800));
  });

  it("4. Public Invoice QR Verification, Manual GSTIN Lookup, Anti-Enumeration OTP & Privacy", () => {
    const prod = createProduct(bizA, userId, "ERP Tester", {
      name: "QR Verified Item",
      sku: `QR-${Date.now()}`,
      category: "General",
      unit: "pcs",
      costPrice: 150,
      salePrice: 250,
      openingStock: 10,
      lowStockThreshold: 2,
      gstRate: 18,
    });

    const sale = createSalesInvoice(
      bizA,
      userId,
      "ERP Tester",
      {
        customerName: "OTP Customer",
        customerPhone: "9844444444",
        paymentMethod: "cash",
        amountReceived: 590,
        items: [{ productId: prod.id, name: prod.name, quantity: 2, unitPrice: 250, gstRate: 18 }],
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const token = ensureInvoiceVerificationToken(bizA, sale.invoiceId);
    const pub = getPublicInvoiceVerification(token);
    assert.equal(pub.valid, true);
    assert.equal(pub.verificationStatus, "VERIFIED");

    // Manual lookup requires matching GSTIN
    const manualOk = manualLookupPublicInvoice(sale.invoiceNo, gstinA);
    assert.equal(manualOk.valid, true);
    const manualWrongBiz = manualLookupPublicInvoice(sale.invoiceNo, "29AABCI1234F1Z2");
    assert.equal(manualWrongBiz.valid, false);

    // Wrong phone -> anti-enumeration returns generic ok WITHOUT testOtp
    const wrongPhoneRes = requestInvoiceOtp(token, "9999999999");
    assert.equal(wrongPhoneRes.sent, true);
    assert.equal(wrongPhoneRes.testOtp, undefined);

    // Right phone -> issues testOtp
    const okPhoneRes = requestInvoiceOtp(token, "9844444444");
    assert.ok(okPhoneRes.testOtp);

    // Wrong OTP fails
    assert.throws(() => verifyInvoiceOtp(token, "9844444444", "000000"));

    // Correct OTP grants accessToken -> authorized details hide cost_price
    const verified = verifyInvoiceOtp(token, "9844444444", okPhoneRes.testOtp!);
    const details = getAuthorizedInvoiceDetails(token, verified.accessToken);
    assert.equal(details.items.length, 1);
    assert.equal("cost_price" in details.items[0], false);

    // Cancel invoice -> public status immediately shows CANCELLED
    cancelSalesInvoice(bizA, userId, "ERP Tester", sale.invoiceId, "Customer cancelled");
    const cancelledPub = getPublicInvoiceVerification(token);
    assert.equal(cancelledPub.verificationStatus, "CANCELLED");

    // Revoke token -> blocks access
    revokeInvoiceVerificationToken(bizA, userId, "ERP Tester", sale.invoiceId, "Security test");
    const revokedPub = getPublicInvoiceVerification(token);
    assert.equal(revokedPub.verificationStatus, "REVOKED");
    assert.throws(() => getAuthorizedInvoiceDetails(token, verified.accessToken));
  });
});
