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

interface ProductDetailResponse {
  product: ProductRecord;
  movements: MovementItem[];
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
  const [tab, setTab] = useState<"overview" | "history">(initialTab);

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
              Overview &amp; Pricing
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
              Stock History ({data.movements.length})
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

              {/* B. Pricing & C. Stock Overview */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Selling Price</p>
                  <p className="mt-0.5 text-lg font-bold text-[#172033]">
                    ₹{prod.sale_price.toLocaleString("en-IN")}
                  </p>
                  {prod.cost_price > 0 && (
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

                <div className="rounded-2xl border border-[#EAECF0] p-3.5 text-[12px]">
                  <p className="text-[#667085]">Current Stock</p>
                  <p className="mt-0.5 text-lg font-bold text-[#172033]">
                    {prod.stock_qty} {prod.unit}
                  </p>
                  <p className="mt-1 text-[11px] text-[#667085]">
                    Alert at ≤ {prod.low_stock_threshold}
                    {data.stockValuation !== null &&
                      ` • Val: ₹${data.stockValuation.toLocaleString("en-IN")}`}
                  </p>
                </div>
              </div>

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
