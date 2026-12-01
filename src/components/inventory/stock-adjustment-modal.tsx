"use client";

import { useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { ConfirmDialog, CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import type { ProductRecord } from "@/lib/inventory-service";

const ADJUSTMENT_TYPES = [
  { value: "increase", label: "Increase Stock" },
  { value: "decrease", label: "Decrease Stock" },
  { value: "set_physical", label: "Set Physical Count" },
] as const;

export function StockAdjustmentModal({
  open,
  product,
  onClose,
  onSuccess,
}: {
  open: boolean;
  product: ProductRecord | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [adjType, setAdjType] = useState<"increase" | "decrease" | "set_physical">(
    "increase"
  );
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("Physical stock count");
  const [notes, setNotes] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!product) return null;

  const currentStock = product.stock_qty;
  const qtyNum = Math.max(0, Math.floor(Number(quantity || 0)));
  const delta =
    adjType === "increase"
      ? qtyNum
      : adjType === "decrease"
        ? -qtyNum
        : qtyNum - currentStock;
  const finalStock = currentStock + delta;

  async function executeAdjustment() {
    if (!product || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          adjustmentType: adjType,
          quantity: qtyNum,
          reason,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Stock adjustment failed.");
        setConfirmOpen(false);
        return;
      }
      showToast("Stock adjusted and logged to ledger.", "success");
      setConfirmOpen(false);
      onSuccess();
      onClose();
    } catch {
      setError("Network error. Please try again.");
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <CustomModal
        open={open}
        onClose={onClose}
        title="Adjust Stock"
        subtitle={product.name}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmOpen(true);
          }}
          className="space-y-4"
        >
          {error && (
            <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 text-center">
            <div>
              <p className="text-[11px] text-[#667085]">Previous</p>
              <p className="text-[15px] font-bold text-[#172033]">
                {currentStock} {product.unit}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#667085]">Adjustment</p>
              <p
                className={`text-[15px] font-bold ${
                  delta >= 0 ? "text-[#10B981]" : "text-[#EF4444]"
                }`}
              >
                {delta >= 0 ? `+${delta}` : delta}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#667085]">Final Stock</p>
              <p className="text-[15px] font-bold text-[#172033]">
                {finalStock} {product.unit}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Adjustment Type
            </label>
            <CustomDropdown
              align="left"
              value={adjType}
              onChange={setAdjType}
              options={ADJUSTMENT_TYPES}
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              {adjType === "set_physical"
                ? `Physical Count (${product.unit}) *`
                : `Adjustment Quantity (${product.unit}) *`}
            </label>
            <input
              type="number"
              min={adjType === "set_physical" ? 0 : 1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Reason *
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged goods, Physical audit"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-[#EAECF0] p-3 text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <CustomButton type="button" variant="secondary" onClick={onClose}>
              Cancel
            </CustomButton>
            <CustomButton type="submit">Review &amp; Apply</CustomButton>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={executeAdjustment}
        loading={submitting}
        title="Confirm Stock Adjustment"
        message={`Adjust "${product.name}" from ${currentStock} to ${finalStock} ${product.unit} (${delta >= 0 ? `+${delta}` : delta})?`}
        confirmLabel="Confirm Adjustment"
      />
    </>
  );
}
