import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { getDb } from "../src/lib/db";
import { createSession } from "../src/lib/auth";
import { hasPermission, type BusinessRole } from "../src/lib/permissions";
import {
  approveAndDispatchTransfer,
  createCompanyBranch,
  createStockTransfer,
  listCompanyBranches,
  receiveStockTransfer,
  registerCompany,
  toggleBranchAccess,
  adjustWarehouseStock,
} from "../src/lib/company-service";
import {
  createProduct,
  getProductById,
  getProducts,
  updateProduct,
  archiveOrDeleteProduct,
} from "../src/lib/inventory-service";
import {
  createCustomer,
  getCustomerDetail,
  updateCustomer,
} from "../src/lib/customer-service";
import {
  createSupplier,
  getSupplierDetail,
  updateSupplier,
} from "../src/lib/supplier-service";
import {
  cancelSalesInvoice,
  createSalesInvoice,
  getInvoiceDetails,
} from "../src/lib/sales-service";
import {
  createPurchase,
  deleteOrReversePurchase,
  getPurchaseDetails,
} from "../src/lib/purchase-service";
import { getDashboardSummary, globalSearch } from "../src/lib/dashboard-service";
import { getReportData } from "../src/lib/reports-service";
import { inviteOrUpdateStaff, toggleStaffStatus } from "../src/lib/settings-service";

describe("Phase 10 — Multi-Tenant & Shop Isolation Security Suite", () => {
  const db = getDb();
  const suffix = crypto.randomUUID().slice(0, 8);

  let compAId = "";
  let compAUserId = "";
  let whAId = "";
  let shopA1BranchId = "";
  let shopA1BizId = "";
  let shopA2BranchId = "";
  let shopA2BizId = "";
  let staffA1UserId = "";

  let compBId = "";
  let compBUserId = "";
  let whBId = "";
  let shopB1BranchId = "";
  let shopB1BizId = "";
  let staffB1UserId = "";

  let prodAId = "";
  let prodBId = "";
  let custAId = "";
  let custBId = "";
  let supAId = "";
  let supBId = "";
  let saleAId = "";
  let saleBId = "";
  let purAId = "";
  let purBId = "";

  before(() => {
    // Business A + Warehouse + Shop A1 + Shop A2 + Staff A1
    const regA = registerCompany({
      companyName: `Alpha Corp ${suffix}`,
      ownerName: "Merchant A",
      email: `merch_a_${suffix}@test.in`,
      adminName: "Merchant A",
      adminEmail: `merch_a_${suffix}@test.in`,
      password: "Password@123",
      primaryWarehouseName: "Alpha Central WH",
    });
    compAId = regA.companyId;
    compAUserId = regA.userId;
    whAId = regA.warehouseId;

    const brA1 = createCompanyBranch(compAId, compAUserId, "Merchant A", "owner", {
      shopName: `Shop A1 ${suffix}`,
      shopCode: `SA1-${suffix.slice(0, 4)}`,
      branchManager: "Shop A1 Admin",
      assignedWarehouseId: whAId,
      password: "Password@123",
    });
    shopA1BranchId = brA1.branchId;
    shopA1BizId = brA1.shopBusinessId;

    const brA2 = createCompanyBranch(compAId, compAUserId, "Merchant A", "owner", {
      shopName: `Shop A2 ${suffix}`,
      shopCode: `SA2-${suffix.slice(0, 4)}`,
      branchManager: "Shop A2 Admin",
      assignedWarehouseId: whAId,
      password: "Password@123",
    });
    shopA2BranchId = brA2.branchId;
    shopA2BizId = brA2.shopBusinessId;

    // Staff A1 in Shop A1
    const staffListA1 = inviteOrUpdateStaff(shopA1BizId, compAUserId, "Merchant A", "owner", {
      name: "Staff A1",
      email: `staff_a1_${suffix}@test.in`,
      role: "staff",
      tempPassword: "Password@123",
    });
    staffA1UserId = String(
      staffListA1.find((s) => s.email === `staff_a1_${suffix}@test.in`)!.user_id
    );

    // Business B + Warehouse + Shop B1 + Staff B1
    const regB = registerCompany({
      companyName: `Beta Corp ${suffix}`,
      ownerName: "Merchant B",
      email: `merch_b_${suffix}@test.in`,
      adminName: "Merchant B",
      adminEmail: `merch_b_${suffix}@test.in`,
      password: "Password@123",
      primaryWarehouseName: "Beta Central WH",
    });
    compBId = regB.companyId;
    compBUserId = regB.userId;
    whBId = regB.warehouseId;

    const brB1 = createCompanyBranch(compBId, compBUserId, "Merchant B", "owner", {
      shopName: `Shop B1 ${suffix}`,
      shopCode: `SB1-${suffix.slice(0, 4)}`,
      branchManager: "Shop B1 Admin",
      assignedWarehouseId: whBId,
      password: "Password@123",
    });
    shopB1BranchId = brB1.branchId;
    shopB1BizId = brB1.shopBusinessId;

    const staffListB1 = inviteOrUpdateStaff(shopB1BizId, compBUserId, "Merchant B", "owner", {
      name: "Staff B1",
      email: `staff_b1_${suffix}@test.in`,
      role: "staff",
      tempPassword: "Password@123",
    });
    staffB1UserId = String(
      staffListB1.find((s) => s.email === `staff_b1_${suffix}@test.in`)!.user_id
    );

    // Seed tenant records for Business A and Business B
    const pA = createProduct(compAId, compAUserId, "Merchant A", {
      name: `Alpha Widget ${suffix}`,
      sku: `AW-${suffix}`,
      salePrice: 500,
      costPrice: 300,
      openingStock: 50,
    });
    prodAId = pA.id;

    const pB = createProduct(compBId, compBUserId, "Merchant B", {
      name: `Beta Gadget ${suffix}`,
      sku: `BG-${suffix}`,
      salePrice: 1200,
      costPrice: 800,
      openingStock: 30,
    });
    prodBId = pB.id;

    const cA = createCustomer(compAId, compAUserId, "Merchant A", {
      name: `Customer Alpha ${suffix}`,
      phone: `90001${suffix.slice(0, 5)}`,
    });
    custAId = cA.id;

    const cB = createCustomer(compBId, compBUserId, "Merchant B", {
      name: `Customer Beta ${suffix}`,
      phone: `90002${suffix.slice(0, 5)}`,
    });
    custBId = cB.id;

    const sA = createSupplier(compAId, compAUserId, "Merchant A", {
      name: `Supplier Alpha ${suffix}`,
      phone: `80001${suffix.slice(0, 5)}`,
    });
    supAId = sA.id;

    const sB = createSupplier(compBId, compBUserId, "Merchant B", {
      name: `Supplier Beta ${suffix}`,
      phone: `80002${suffix.slice(0, 5)}`,
    });
    supBId = sB.id;

    const saleA = createSalesInvoice(
      compAId,
      compAUserId,
      "Merchant A",
      {
        customerId: custAId,
        customerName: `Customer Alpha ${suffix}`,
        items: [{ productId: prodAId, name: `Alpha Widget ${suffix}`, quantity: 2, unitPrice: 500 }],
        paymentMethod: "cash",
        amountReceived: 1000,
        idempotencyKey: `idem_sale_a_${suffix}`,
      },
      { canDiscount: true, canPriceOverride: true }
    );
    saleAId = saleA.invoiceId;

    const saleB = createSalesInvoice(
      compBId,
      compBUserId,
      "Merchant B",
      {
        customerId: custBId,
        customerName: `Customer Beta ${suffix}`,
        items: [{ productId: prodBId, name: `Beta Gadget ${suffix}`, quantity: 3, unitPrice: 1200 }],
        paymentMethod: "cash",
        amountReceived: 3600,
        idempotencyKey: `idem_sale_b_${suffix}`,
      },
      { canDiscount: true, canPriceOverride: true }
    );
    saleBId = saleB.invoiceId;

    const purA = createPurchase(compAId, compAUserId, "Merchant A", {
      supplierId: supAId,
      items: [{ productId: prodAId, name: `Alpha Widget ${suffix}`, quantity: 5, unitRate: 300 }],
      paymentMethod: "cash",
      amountPaid: 1500,
      idempotencyKey: `idem_pur_a_${suffix}`,
    });
    purAId = purA.purchaseId;

    const purB = createPurchase(compBId, compBUserId, "Merchant B", {
      supplierId: supBId,
      items: [{ productId: prodBId, name: `Beta Gadget ${suffix}`, quantity: 4, unitRate: 800 }],
      paymentMethod: "cash",
      amountPaid: 3200,
      idempotencyKey: `idem_pur_b_${suffix}`,
    });
    purBId = purB.purchaseId;
  });

  after(() => {
    const bizIds = [shopA1BizId, shopA2BizId, compAId, shopB1BizId, compBId].filter(Boolean);
    for (const id of bizIds) {
      db.prepare("DELETE FROM businesses WHERE id = ?").run(id);
    }
    const userIds = [compAUserId, compBUserId, staffA1UserId, staffB1UserId].filter(Boolean);
    for (const uid of userIds) {
      db.prepare("DELETE FROM users WHERE id = ?").run(uid);
    }
  });

  it("1. Merchant A cannot read Business B records", () => {
    assert.equal(getProductById(compAId, prodBId, true), null);
    assert.equal(getCustomerDetail(compAId, custBId), null);
    assert.equal(getSupplierDetail(compAId, supBId, true), null);
    assert.equal(getInvoiceDetails(compAId, saleBId), null);
    assert.equal(getPurchaseDetails(compAId, purBId), null);
    const branchesA = listCompanyBranches(compAId);
    assert.ok(!branchesA.some((b) => b.id === shopB1BranchId));
  });

  it("2. Merchant A cannot update Business B records", () => {
    assert.throws(() =>
      updateProduct(compAId, prodBId, { name: "Hacked Gadget" })
    );
    assert.throws(() =>
      updateCustomer(compAId, custBId, { name: "Hacked Customer" })
    );
    assert.throws(() =>
      updateSupplier(compAId, supBId, { name: "Hacked Supplier" })
    );
  });

  it("3. Merchant A cannot delete or cancel Business B records", () => {
    assert.throws(() =>
      archiveOrDeleteProduct(compAId, compAUserId, "Merchant A", prodBId)
    );
    assert.throws(() =>
      cancelSalesInvoice(compAId, compAUserId, "Merchant A", saleBId, "Cross-tenant")
    );
    assert.throws(() =>
      deleteOrReversePurchase(compAId, compAUserId, "Merchant A", purBId)
    );
  });

  it("4 & 5. Shop A1 cannot read Shop A2 or Shop B1 data", () => {
    const prodA1 = createProduct(shopA1BizId, compAUserId, "Shop A1", {
      name: `A1 Item ${suffix}`,
      sku: `A1-${suffix}`,
      salePrice: 100,
      costPrice: 50,
      openingStock: 10,
    });
    const prodA2 = createProduct(shopA2BizId, compAUserId, "Shop A2", {
      name: `A2 Item ${suffix}`,
      sku: `A2-${suffix}`,
      salePrice: 200,
      costPrice: 100,
      openingStock: 20,
    });

    assert.equal(getProductById(shopA1BizId, prodA2.id, true), null);
    assert.equal(getProductById(shopA1BizId, prodBId, true), null);
    assert.equal(getProductById(shopB1BizId, prodA1.id, true), null);
    assert.ok(getProductById(shopA1BizId, prodA1.id, true) !== null);
  });

  it("6. Staff role cannot perform admin-only operations", () => {
    const staffRole: BusinessRole = "staff";
    assert.equal(hasPermission(staffRole, "inventory:create"), false);
    assert.equal(hasPermission(staffRole, "inventory:delete"), false);
    assert.equal(hasPermission(staffRole, "sales:cancel"), false);
    assert.equal(hasPermission(staffRole, "settings:manage_staff"), false);
    assert.equal(hasPermission(staffRole, "settings:manage_billing"), false);
    assert.equal(hasPermission(staffRole, "company:manage_branches"), false);
    assert.equal(hasPermission(staffRole, "reports:financial"), false);
    assert.equal(hasPermission(staffRole, "inventory:view_cost"), false);

    // Positive check for staff
    assert.equal(hasPermission(staffRole, "dashboard:view"), true);
    assert.equal(hasPermission(staffRole, "inventory:view"), true);
    assert.equal(hasPermission(staffRole, "sales:view"), true);
  });

  it("7 & 8. Forged businessId/shopId in stock transfers is rejected", () => {
    assert.throws(() =>
      createStockTransfer(compAId, compAUserId, "Merchant A", "owner", {
        sourceType: "warehouse",
        sourceId: whBId, // belongs to Business B!
        destinationType: "shop",
        destinationId: shopA1BranchId,
        items: [{ productId: prodAId, quantity: 1 }],
      })
    );
    assert.throws(() =>
      createStockTransfer(compAId, compAUserId, "Merchant A", "owner", {
        sourceType: "warehouse",
        sourceId: whAId,
        destinationType: "shop",
        destinationId: shopB1BranchId, // belongs to Business B!
        items: [{ productId: prodAId, quantity: 1 }],
      })
    );
  });

  it("9. Stock transfer updates warehouse and authorized shop consistently", () => {
    adjustWarehouseStock(compAId, compAUserId, "Merchant A", "owner", {
      warehouseId: whAId,
      productId: prodAId,
      quantityChange: 20,
      reason: "Initial stock",
    });

    const trf = createStockTransfer(compAId, compAUserId, "Merchant A", "owner", {
      sourceType: "warehouse",
      sourceId: whAId,
      destinationType: "shop",
      destinationId: shopA1BranchId,
      items: [{ productId: prodAId, quantity: 8 }],
      idempotencyKey: `idem_trf_${suffix}`,
    });
    assert.equal(trf.idempotentHit, false);

    // Duplicate idempotency key does not create a second transfer
    const trfDup = createStockTransfer(compAId, compAUserId, "Merchant A", "owner", {
      sourceType: "warehouse",
      sourceId: whAId,
      destinationType: "shop",
      destinationId: shopA1BranchId,
      items: [{ productId: prodAId, quantity: 8 }],
      idempotencyKey: `idem_trf_${suffix}`,
    });
    assert.equal(trfDup.idempotentHit, true);
    assert.equal(trfDup.id, trf.id);

    approveAndDispatchTransfer(compAId, compAUserId, "Merchant A", "owner", trf.id);
    const trfItems = db
      .prepare("SELECT id FROM stock_transfer_items WHERE transfer_id = ?")
      .all(trf.id) as Array<{ id: string }>;

    receiveStockTransfer(compAId, compAUserId, "Merchant A", "owner", trf.id, [
      { transferItemId: trfItems[0].id, acceptedQty: 8 },
    ]);

    const shopProd = db
      .prepare("SELECT stock_qty FROM products WHERE business_id = ? AND sku = ?")
      .get(shopA1BizId, `AW-${suffix}`) as { stock_qty: number } | undefined;
    assert.equal(shopProd?.stock_qty, 8);
  });

  it("10. Dashboard totals, reports, pagination, and search remain tenant-scoped", () => {
    const dashA = getDashboardSummary(compAId, "thisMonth");
    const dashB = getDashboardSummary(compBId, "thisMonth");

    assert.notEqual(dashA.totalSales, dashB.totalSales);
    assert.ok(dashA.totalSales > 0);
    assert.ok(dashB.totalSales > 0);

    const searchA = globalSearch(compAId, `Beta Gadget ${suffix}`);
    assert.equal(searchA.reduce((s, g) => s + g.items.length, 0), 0);

    const repA = getReportData(compAId, "sales_summary", "thisMonth", undefined, undefined, 1, 10);
    assert.ok(repA.rows.every((r) => r.every((cell) => !String(cell).includes(`Beta ${suffix}`))));

    const listA = getProducts(compAId, { page: 1, pageSize: 10 });
    assert.ok(listA.items.every((p) => !p.name.includes(`Beta Gadget ${suffix}`)));
  });

  it("11. Financial operations idempotency prevents duplicate sales & purchases", () => {
    const dupSale = createSalesInvoice(
      compAId,
      compAUserId,
      "Merchant A",
      {
        customerId: custAId,
        customerName: `Customer Alpha ${suffix}`,
        items: [{ productId: prodAId, name: `Alpha Widget ${suffix}`, quantity: 2, unitPrice: 500 }],
        paymentMethod: "cash",
        amountReceived: 1000,
        idempotencyKey: `idem_sale_a_${suffix}`,
      },
      { canDiscount: true, canPriceOverride: true }
    );
    assert.equal(dupSale.invoiceId, saleAId);

    const dupPur = createPurchase(compAId, compAUserId, "Merchant A", {
      supplierId: supAId,
      items: [{ productId: prodAId, name: `Alpha Widget ${suffix}`, quantity: 5, unitRate: 300 }],
      paymentMethod: "cash",
      amountPaid: 1500,
      idempotencyKey: `idem_pur_a_${suffix}`,
    });
    assert.equal(dupPur.purchaseId, purAId);
  });

  it("12. Deactivated members and revoked branches lose access and active sessions", () => {
    const staffMember = db
      .prepare("SELECT id FROM business_members WHERE business_id = ? AND user_id = ?")
      .get(shopA1BizId, staffA1UserId) as { id: string };
    const staffSid = createSession(staffA1UserId, shopA1BizId);

    toggleStaffStatus(shopA1BizId, compAUserId, "Merchant A", "owner", staffMember.id, false);
    const staffSessionAfter = db
      .prepare("SELECT id FROM sessions WHERE id = ?")
      .get(staffSid);
    assert.equal(staffSessionAfter, undefined);

    // Revoke Shop A2 branch access and verify its sessions & memberships are invalidated
    const shopA2Member = db
      .prepare("SELECT user_id FROM business_members WHERE business_id = ? LIMIT 1")
      .get(shopA2BizId) as { user_id: string };
    const shopA2Sid = createSession(shopA2Member.user_id, shopA2BizId);

    toggleBranchAccess(compAId, compAUserId, "Merchant A", "owner", shopA2BranchId, false);
    const shopA2SessionAfter = db
      .prepare("SELECT id FROM sessions WHERE id = ?")
      .get(shopA2Sid);
    assert.equal(shopA2SessionAfter, undefined);

    const activeMemCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM business_members WHERE business_id = ? AND is_active = 1")
        .get(shopA2BizId) as { c: number }
    ).c;
    assert.equal(activeMemCount, 0);
  });
});
