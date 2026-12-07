"use client";

import { useEffect, useState } from "react";
import { Package } from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/primitives";
import type { ProductRecord } from "@/lib/inventory-service";

interface MovementItem {
  id: string;
  movement_type: string;
  quantity: number;
  unit: string;
  reference_no: string | null;
  previous_qty: number;
  resulting_qty: number;
  user_name: string | null;
  reason: string | null;
  created_at: string;
}

interface ProductBillRow {
  purchase_id?: string;
  invoice_id?: string;
  bill_no?: string;
  invoice_no?: string;
  bill_date?: string;
  invoice_date?: string;
  supplier_name?: string;
  customer_name?: string;
  quantity: number;
  unit: string;
  unit_rate?: number;
  unit_price?: number;
  line_total: number;
}

interface ProductDetailResponse {
  product: ProductRecord;
  movements: MovementItem[];
  purchaseBills?: ProductBillRow[];
  salesBills?: ProductBillRow[];
  financialSummary?: {
    openingStockQty: number;
    totalPurchasedQty: number;
    totalSoldQty: number;
    totalPurchaseReturnQty: number;
    totalSalesReturnQty: number;
    totalAdjustmentQty: number;
    currentAvailableQty: number;
    averagePurchaseCost: number | null;
    sellingPrice: number;
    currentStockInvestment: number | null;
    expectedSalesValue: number;
    expectedProfit: number | null;
  };
  salesPerformance: {
    totalQtySold: number;
    salesRevenue: number;
    lastSoldDate: string | null;
  };
  purchaseHistory: {
    totalQtyPurchased: number;
    purchaseValue: number | null;
    lastPurchasedDate: string | null;
  };
  stockValuation: number | null;
}

export function ProductDetailDrawer({
  open,
  productId,
  initialTab = "overview",
  onClose,
}: {
  open: boolean;
  productId: string | null;
  initialTab?: "overview" | "history";
  onClose: () => void;
}) {
  const [data, setData] = useState<ProductDetailResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(open && productId));
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "history" | "bills">(initialTab);

  useEffect(() => {
    if (!open || !productId) return;
    let active = true;
    fetch(`/api/inventory/${productId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load product details.");
        return (await res.json()) as ProductDetailResponse;
      })
      .then((json) => {
        if (active) {
          setData(json);
          setError(null);
        }
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Failed to load.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, productId]);

  const prod = data?.product;

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      variant="drawer"
      title={prod?.name ?? "Product Details"}
      subtitle={prod ? `SKU: ${prod.sku}` : undefined}
    >
      {loading ? (
        <div className="space-y-3">
          <LoadingSkeleton className="h-24 w-full" />
          <LoadingSkeleton className="h-32 w-full" />
          <LoadingSkeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || !prod ? (
        <EmptyState
          title="Product not found"
          description="This product may have been archived or removed."
        />
      ) : (
        <div className="space-y-5">
          {/* Tabs */}
          <div className="flex gap-1.5 rounded-xl bg-[#F7F8FA] p-1 border border-[#EAECF0]">
            <button
              type="button"
              onClick={() => setTab("overview")}
              className={`flex-1 rounded-lg py-1.5 text-[12px] font-semibold cursor-pointer ${
                tab === "overview"
                  ? "bg-white text-[#172033] shadow-2xs"
                  : "text-[#667085]"
              }`}
            >
              Financials
            </button>
            <button
              type="button"
              onClick={() => setTab("bills")}
              className={`flex-1 rounded-lg py-1.5 text-[12px] font-semibold cursor-pointer ${
                tab === "bills"
                  ? "bg-white text-[#172033] shadow-2xs"
                  : "text-[#667085]"
              }`}
            >
              Bills ({(data.purchaseBills?.length ?? 0) + (data.salesBills?.length ?? 0)})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`flex-1 rounded-lg py-1.5 text-[12px] font-semibold cursor-pointer ${
                tab === "history"
                  ? "bg-white text-[#172033] shadow-2xs"
                  : "text-[#667085]"
              }`}
            >
              Ledger ({data.movements.length})
            </button>
          </div>

          {tab === "overview" ? (
            <>
              {/* A. Product Information */}
              <div className="rounded-2xl border border-[#EAECF0] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  {prod.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={prod.image_url}
                      alt={prod.name}
                      className="h-12 w-12 rounded-xl object-cover border border-[#EAECF0]"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#3478F6]">
                      <Package className="h-6 w-6" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold text-[#172033]">
                      {prod.name}
                    </p>
                    <p className="text-[12px] text-[#667085]">
                      {prod.description || "No description"}
                    </p>
                  </div>
                  <CustomBadge
                    tone={
                      prod.stock_status === "in_stock"
                        ? "green"
                        : prod.stock_status === "low_stock"
                          ? "red"
                          : "purple"
                    }
                  >
                    {prod.stock_status === "in_stock"
                      ? "In Stock"
                      : prod.stock_status === "low_stock"
                        ? "Low Stock"
                        : "Out of Stock"}
                  </CustomBadge>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#EAECF0] text-[12px]">
                  <div>
                    <p className="text-[#667085]">Category</p>
                    <p className="font-semibold text-[#172033]">{prod.category}</p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Brand</p>
                    <p className="font-semibold text-[#172033]">
                      {prod.brand || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Barcode</p>
                    <p className="font-semibold text-[#172033]">
                      {prod.barcode || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">HSN / GST</p>
                    <p className="font-semibold text-[#172033]">
                      {prod.hsn_code || "—"} • {prod.gst_rate}%
                    </p>
                  </div>
                </div>
              </div>

              {/* B. Pricing & Financial Valuation */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Avg Purchase Cost</p>
                  <p className="mt-0.5 text-lg font-bold text-[#172033]">
                    {data.financialSummary?.averagePurchaseCost !== null &&
                    data.financialSummary?.averagePurchaseCost !== undefined
                      ? `₹${data.financialSummary.averagePurchaseCost.toLocaleString("en-IN")}`
                      : "Restricted"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Selling Price: ₹{prod.sale_price.toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Current Stock</p>
                  <p className="mt-0.5 text-lg font-bold text-[#172033]">
                    {prod.stock_qty} {prod.unit}
                  </p>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Alert at ≤ {prod.low_stock_threshold}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Stock Investment</p>
                  <p className="mt-0.5 text-base font-bold text-[#172033]">
                    {data.financialSummary?.currentStockInvestment !== null &&
                    data.financialSummary?.currentStockInvestment !== undefined
                      ? `₹${data.financialSummary.currentStockInvestment.toLocaleString("en-IN")}`
                      : "Restricted"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Exp. Sales: ₹{(data.financialSummary?.expectedSalesValue ?? 0).toLocaleString("en-IN")}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Expected Profit</p>
                  <p className="mt-0.5 text-base font-bold text-[#10B981]">
                    {data.financialSummary?.expectedProfit !== null &&
                    data.financialSummary?.expectedProfit !== undefined
                      ? `₹${data.financialSummary.expectedProfit.toLocaleString("en-IN")}`
                      : "Restricted"}
                  </p>
                  {prod.cost_price > 0 && prod.sale_price > 0 && (
                    <p className="mt-1 text-[11px] text-[#10B981]">
                      Margin:{" "}
                      {Math.round(
                        ((prod.sale_price - prod.cost_price) / prod.sale_price) *
                          100
                      )}
                      %
                    </p>
                  )}
                </div>
              </div>

              {/* Stock Movement Breakdown */}
              {data.financialSummary && (
                <div className="rounded-2xl border border-[#EAECF0] p-4 space-y-2.5 text-[12px]">
                  <p className="text-[13px] font-bold text-[#172033]">
                    Stock Flow Breakdown
                  </p>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4">
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Opening Stock</span>
                      <span className="font-semibold text-[#172033]">
                        {data.financialSummary.openingStockQty} {prod.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Total Purchased</span>
                      <span className="font-semibold text-[#10B981]">
                        +{data.financialSummary.totalPurchasedQty} {prod.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Total Sold</span>
                      <span className="font-semibold text-[#EF4444]">
                        -{data.financialSummary.totalSoldQty} {prod.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Sales Returns</span>
                      <span className="font-semibold text-[#10B981]">
                        +{data.financialSummary.totalSalesReturnQty} {prod.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Purchase Returns</span>
                      <span className="font-semibold text-[#EF4444]">
                        -{data.financialSummary.totalPurchaseReturnQty} {prod.unit}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#667085]">Adjustments</span>
                      <span className="font-semibold text-[#172033]">
                        {data.financialSummary.totalAdjustmentQty >= 0
                          ? `+${data.financialSummary.totalAdjustmentQty}`
                          : data.financialSummary.totalAdjustmentQty}{" "}
                        {prod.unit}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* E. Sales & F. Purchase Performance */}
              <div className="rounded-2xl border border-[#EAECF0] p-4 space-y-3 text-[12px]">
                <p className="text-[13px] font-bold text-[#172033]">
                  Sales &amp; Purchase Summary
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[#667085]">Total Sold</p>
                    <p className="font-bold text-[#172033]">
                      {data.salesPerformance.totalQtySold} {prod.unit}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Rev: ₹{data.salesPerformance.salesRevenue.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#667085]">Total Purchased</p>
                    <p className="font-bold text-[#172033]">
                      {data.purchaseHistory.totalQtyPurchased} {prod.unit}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      {data.purchaseHistory.purchaseValue !== null
                        ? `Val: ₹${data.purchaseHistory.purchaseValue.toLocaleString("en-IN")}`
                        : "Cost hidden"}
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : tab === "bills" ? (
            <div className="space-y-4 text-[12px]">
              <div>
                <p className="mb-2 text-[13px] font-bold text-[#172033]">
                  Purchase History ({data.purchaseBills?.length ?? 0})
                </p>
                {!data.purchaseBills || data.purchaseBills.length === 0 ? (
                  <p className="rounded-xl border border-[#EAECF0] p-3 text-[#667085]">
                    No confirmed purchases for this item yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data.purchaseBills.map((b, idx) => (
                      <li
                        key={`${b.purchase_id}-${idx}`}
                        className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3"
                      >
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {b.bill_no} • {b.supplier_name}
                          </p>
                          <p className="text-[11px] text-[#667085]">
                            {b.bill_date} • {b.quantity} {b.unit} @ ₹
                            {(b.unit_rate ?? 0).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <span className="font-bold text-[#172033]">
                          ₹{b.line_total.toLocaleString("en-IN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 text-[13px] font-bold text-[#172033]">
                  Sales History ({data.salesBills?.length ?? 0})
                </p>
                {!data.salesBills || data.salesBills.length === 0 ? (
                  <p className="rounded-xl border border-[#EAECF0] p-3 text-[#667085]">
                    No confirmed sales for this item yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data.salesBills.map((s, idx) => (
                      <li
                        key={`${s.invoice_id}-${idx}`}
                        className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3"
                      >
                        <div>
                          <p className="font-semibold text-[#172033]">
                            {s.invoice_no} • {s.customer_name}
                          </p>
                          <p className="text-[11px] text-[#667085]">
                            {s.invoice_date} • {s.quantity} {s.unit} @ ₹
                            {(s.unit_price ?? 0).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <span className="font-bold text-[#10B981]">
                          ₹{s.line_total.toLocaleString("en-IN")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : data.movements.length === 0 ? (
            <EmptyState
              title="No stock movements"
              description="Stock ledger entries will appear here as purchases, sales, and adjustments happen."
            />
          ) : (
            <ul className="space-y-2.5">
              {data.movements.map((m) => (
                <li
                  key={m.id}
                  className="rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172033] capitalize">
                      {m.movement_type.replace(/_/g, " ")}
                    </span>
                    <span
                      className={`font-bold ${
                        m.quantity >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                      }`}
                    >
                      {m.quantity >= 0 ? `+${m.quantity}` : m.quantity} {m.unit}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Balance: {m.previous_qty} → {m.resulting_qty} {m.unit}
                    {m.reference_no ? ` • Ref: ${m.reference_no}` : ""}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#98A2B3]">
                    {m.reason || "Ledger movement"}
                    {m.user_name ? ` • ${m.user_name}` : ""} • {m.created_at}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </CustomModal>
  );
}
