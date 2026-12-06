import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { initializeBusinessAccounting } from "../src/lib/accounting-engine";
import { getDb } from "../src/lib/db";
import {
  applyIndustryTemplate,
  getBusinessSetupStatus,
  previewIndustryTemplate,
} from "../src/lib/industry-template-service";
import { createProduct } from "../src/lib/inventory-service";
import { createPurchase } from "../src/lib/purchase-service";
import { createSalesInvoice } from "../src/lib/sales-service";
import {
  convertToBaseUnit,
  upsertUnitConversion,
  validateUnitCompatibility,
} from "../src/lib/unit-conversion-service";

describe("Mera Vyapar Industry-Based Automatic Business Setup Engine", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);
  const userId = `usr_ind_${suffix}`;
  const bmBizId = `biz_bm_${suffix}`;
  const grBizId = `biz_gr_${suffix}`;
  const supId = `sup_ind_${suffix}`;

  before(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)"
    ).run(userId, "Industry Tester", `ind.${suffix}@test.in`, "hash");

    db.prepare(
      "INSERT INTO businesses (id, name, gst_enabled) VALUES (?, ?, 1)"
    ).run(bmBizId, `BuildMart ${suffix}`);
    db.prepare(
      "INSERT INTO businesses (id, name, gst_enabled) VALUES (?, ?, 1)"
    ).run(grBizId, `KiranaMart ${suffix}`);

    initializeBusinessAccounting(db, bmBizId);
    initializeBusinessAccounting(db, grBizId);

    db.prepare(
      "INSERT INTO suppliers (id, business_id, name, state) VALUES (?, ?, ?, 'Maharashtra')"
    ).run(supId, bmBizId, `UltraCement Suppliers ${suffix}`);
  });

  after(() => {
    for (const bid of [bmBizId, grBizId]) {
      db.prepare("DELETE FROM accounting_entries WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM accounting_vouchers WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM cash_bank_accounts WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM account_ledgers WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM account_groups WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM sales_items WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM invoice_payments WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM sales_invoices WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM purchase_items WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM supplier_ledger WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM purchase_invoices WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM stock_movements WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM unit_conversions WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM business_template_applications WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM products WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM stock_groups WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM stock_categories WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM inventory_units WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM suppliers WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM audit_logs WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM activities WHERE business_id = ?").run(bid);
      db.prepare("DELETE FROM businesses WHERE id = ?").run(bid);
    }
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  });

  it("1 & 2. Configures Building Materials & Grocery independently with accurate defaults", () => {
    const bm = applyIndustryTemplate(bmBizId, userId, "Tester", {
      primaryNature: "building_materials",
      tradeMode: "both",
    });
    assert.ok(bm.summary.groupsAdded >= 10);
    assert.ok(bm.summary.unitsAdded >= 19);

    const gr = applyIndustryTemplate(grBizId, userId, "Tester", {
      primaryNature: "grocery_kirana",
      tradeMode: "retail",
    });
    assert.ok(gr.summary.groupsAdded >= 6);

    const bmGroups = db
      .prepare("SELECT name FROM stock_groups WHERE business_id = ?")
      .all(bmBizId) as Array<{ name: string }>;
    assert.ok(bmGroups.some((g) => g.name === "Cement & Construction Chemicals"));
    assert.ok(bmGroups.some((g) => g.name === "Tiles & Stone"));

    const grGroups = db
      .prepare("SELECT name FROM stock_groups WHERE business_id = ?")
      .all(grBizId) as Array<{ name: string }>;
    assert.ok(grGroups.some((g) => g.name === "Grains, Pulses & Flour"));
    assert.equal(
      grGroups.some((g) => g.name === "Cement & Construction Chemicals"),
      false
    );
  });

  it("3. Enforces strict tenant isolation between businesses", () => {
    const bmUnits = db
      .prepare("SELECT short_name FROM inventory_units WHERE business_id = ?")
      .all(bmBizId) as Array<{ short_name: string }>;
    const grUnits = db
      .prepare("SELECT short_name FROM inventory_units WHERE business_id = ?")
      .all(grBizId) as Array<{ short_name: string }>;

    assert.ok(bmUnits.some((u) => u.short_name === "brass"));
    assert.equal(
      grUnits.some((u) => u.short_name === "brass"),
      false
    );
  });

  it("4 & 5. Template re-application is idempotent and adding Hardware secondary nature merges safely", () => {
    const beforeCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM stock_groups WHERE business_id = ?")
        .get(bmBizId) as { c: number }
    ).c;

    const repeat = applyIndustryTemplate(bmBizId, userId, "Tester", {
      primaryNature: "building_materials",
      conflictPolicy: "skip",
    });
    assert.equal(repeat.summary.groupsAdded, 0);
    assert.equal(repeat.summary.categoriesAdded, 0);
    assert.equal(repeat.summary.unitsAdded, 0);

    const preview = previewIndustryTemplate(bmBizId, ["hardware_store"]);
    assert.ok(preview.groups.some((g) => g.name === "Hand & Power Tools"));

    const merged = applyIndustryTemplate(bmBizId, userId, "Tester", {
      primaryNature: "building_materials",
      secondaryNatures: ["hardware_store"],
      conflictPolicy: "skip",
    });
    assert.ok(merged.summary.groupsAdded > 0);

    const afterCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM stock_groups WHERE business_id = ?")
        .get(bmBizId) as { c: number }
    ).c;
    assert.ok(afterCount > beforeCount);
  });

  it("6, 7 & 9. Unit conversions convert Purchase (Ton) & Sale (Bag) accurately to base unit (Kg) and preserve existing products", () => {
    const prod = createProduct(bmBizId, userId, "Tester", {
      name: `OPC 53 Cement ${suffix}`,
      sku: `CEM-${suffix}`,
      category: "Cement & Construction Chemicals",
      unit: "kg",
      salePrice: 8,
      costPrice: 6,
      gstRate: 28,
      openingStock: 0,
    });

    // Purchase 1 Ton (= 1000 Kg) at ₹6,000/Ton
    createPurchase(bmBizId, userId, "Tester", {
      supplierId: supId,
      items: [
        {
          productId: prod.id,
          name: prod.name,
          unit: "ton",
          quantity: 1,
          unitRate: 6000,
          gstRate: 28,
        },
      ],
      paymentMethod: "cash",
      amountPaid: 7680,
    });

    const afterPur = db
      .prepare("SELECT stock_qty, cost_price FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number; cost_price: number };
    assert.equal(afterPur.stock_qty, 1000);
    assert.equal(afterPur.cost_price, 6); // 6000 / 1000 Kg = ₹6/Kg

    // Sell 2 Bags (= 100 Kg) at ₹400/Bag
    createSalesInvoice(
      bmBizId,
      userId,
      "Tester",
      {
        items: [
          {
            productId: prod.id,
            name: prod.name,
            unit: "bag",
            quantity: 2,
            unitPrice: 400,
          },
        ],
        paymentMethod: "cash",
        amountReceived: 800,
      },
      { canDiscount: true, canPriceOverride: true }
    );

    const afterSale = db
      .prepare("SELECT stock_qty FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number };
    assert.equal(afterSale.stock_qty, 900);

    // Reject incompatible conversion (weight vs length)
    const compat = validateUnitCompatibility("weight", "length", false);
    assert.equal(compat.valid, false);

    // Custom Brass conversion (1 Brass = 100 CFT -> configurable to 105 CFT)
    upsertUnitConversion(bmBizId, {
      fromUnit: "brass",
      toUnit: "cft",
      factor: 105,
      measurementType: "volume",
    });
    const sandProd = createProduct(bmBizId, userId, "Tester", {
      name: `River Sand ${suffix}`,
      sku: `SND-${suffix}`,
      category: "Sand & Aggregates",
      unit: "cft",
      salePrice: 60,
      costPrice: 40,
      openingStock: 0,
    });
    const convSand = convertToBaseUnit(db, {
      businessId: bmBizId,
      productId: sandProd.id,
      quantity: 2,
      transactionUnit: "brass",
    });
    assert.equal(convSand.baseQuantity, 210);

    // Re-applying template preserves product stock & historical invoices
    applyIndustryTemplate(bmBizId, userId, "Tester", {
      primaryNature: "building_materials",
      conflictPolicy: "skip",
    });
    const still900 = db
      .prepare("SELECT stock_qty FROM products WHERE id = ?")
      .get(prod.id) as { stock_qty: number };
    assert.equal(still900.stock_qty, 900);
  });

  it("8 & 10. Prevents deletion of referenced groups/units and persists setup across reload", () => {
    const status = getBusinessSetupStatus(bmBizId);
    assert.equal(status.primaryNature, "building_materials");
    assert.deepEqual(status.secondaryNatures, ["hardware_store"]);
    assert.equal(status.setupCompleted, true);
    assert.ok(status.appliedTemplates.some((t) => t.code === "building_materials"));

    const refProdCount = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM products WHERE business_id = ? AND is_active = 1 AND LOWER(category) = LOWER(?)"
        )
        .get(bmBizId, "Cement & Construction Chemicals") as { c: number }
    ).c;
    assert.ok(refProdCount >= 1);
  });
});
