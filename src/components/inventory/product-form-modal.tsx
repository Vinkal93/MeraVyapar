"use client";

import { useEffect, useState } from "react";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import type { ProductRecord } from "@/lib/inventory-service";

const UNIT_OPTIONS = [
  { value: "pcs", label: "Pieces (pcs)" },
  { value: "kg", label: "Kilograms (kg)" },
  { value: "g", label: "Grams (g)" },
  { value: "ltr", label: "Litres (ltr)" },
  { value: "ml", label: "Millilitres (ml)" },
  { value: "box", label: "Boxes (box)" },
  { value: "dozen", label: "Dozens (dozen)" },
  { value: "m", label: "Metres (m)" },
  { value: "custom", label: "Custom Unit..." },
] as const;

const TYPE_OPTIONS = [
  { value: "goods", label: "Goods" },
  { value: "service", label: "Service" },
] as const;

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

export function ProductFormModal({
  open,
  mode,
  product,
  onClose,
  onSuccess,
}: {
  open: boolean;
  mode: "create" | "edit" | "duplicate";
  product?: ProductRecord | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPrefilled = Boolean(product && (mode === "edit" || mode === "duplicate"));
  const knownUnit = isPrefilled && product ? UNIT_OPTIONS.some((u) => u.value === product.unit) : true;

  const [name, setName] = useState(
    isPrefilled && product
      ? mode === "duplicate"
        ? `${product.name} (Copy)`
        : product.name
      : ""
  );
  const [description, setDescription] = useState(
    isPrefilled && product ? product.description ?? "" : ""
  );
  const [productType, setProductType] = useState(
    isPrefilled && product ? product.product_type || "goods" : "goods"
  );
  const [category, setCategory] = useState(
    isPrefilled && product ? product.category || "General" : "General"
  );
  const [brand, setBrand] = useState(
    isPrefilled && product ? product.brand ?? "" : ""
  );
  const [model, setModel] = useState(
    isPrefilled && product ? product.model ?? "" : ""
  );
  const [sku, setSku] = useState(
    isPrefilled && product
      ? mode === "duplicate"
        ? `${product.sku}-COPY`
        : product.sku
      : ""
  );
  const [barcode, setBarcode] = useState(
    isPrefilled && product && mode !== "duplicate" ? product.barcode ?? "" : ""
  );
  const [unit, setUnit] = useState(
    isPrefilled && product ? (knownUnit ? product.unit : "custom") : "pcs"
  );
  const [customUnit, setCustomUnit] = useState(
    isPrefilled && product && !knownUnit ? product.unit : ""
  );
  const [hsnCode, setHsnCode] = useState(
    isPrefilled && product ? product.hsn_code ?? "" : ""
  );
  const [gstRate, setGstRate] = useState(
    isPrefilled && product ? String(product.gst_rate ?? 18) : "18"
  );
  const [taxInclusive, setTaxInclusive] = useState(
    isPrefilled && product ? Boolean(product.tax_inclusive) : false
  );
  const [salePrice, setSalePrice] = useState(
    isPrefilled && product ? String(product.sale_price) : ""
  );
  const [costPrice, setCostPrice] = useState(
    isPrefilled && product ? String(product.cost_price ?? 0) : ""
  );
  const [openingStock, setOpeningStock] = useState(
    isPrefilled && product && mode !== "duplicate" ? String(product.stock_qty) : "0"
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    isPrefilled && product ? String(product.low_stock_threshold ?? 10) : "10"
  );
  const [imageUrl, setImageUrl] = useState(
    isPrefilled && product ? product.image_url ?? "" : ""
  );
  const [status, setStatus] = useState(
    isPrefilled && product ? product.status || "active" : "active"
  );

  const [groupOptions, setGroupOptions] = useState<DropdownOption[]>([
    { value: "General", label: "General" },
  ]);
  const [unitOptions, setUnitOptions] = useState<DropdownOption[]>([...UNIT_OPTIONS]);
  const [masterPopup, setMasterPopup] = useState<"group" | "unit" | null>(null);
  const [newMasterName, setNewMasterName] = useState("");
  const [newUnitSymbol, setNewUnitSymbol] = useState("");
  const [savingMaster, setSavingMaster] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/inventory/masters")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return;
        const groups = (json.groups || []) as Array<{ name: string }>;
        if (groups.length > 0) {
          const mapped = groups.map((g) => ({ value: g.name, label: g.name }));
          if (!mapped.some((g) => g.value === "General")) {
            mapped.unshift({ value: "General", label: "General" });
          }
          setGroupOptions(mapped);
        }
        const units = (json.units || []) as Array<{
          short_name?: string;
          symbol?: string;
          name: string;
        }>;
        if (units.length > 0) {
          const merged: DropdownOption[] = [...UNIT_OPTIONS];
          for (const u of units) {
            const sym = String(u.short_name || u.symbol || "").trim().toLowerCase();
            if (!sym) continue;
            if (!merged.some((m) => m.value.toLowerCase() === sym)) {
              merged.splice(merged.length - 1, 0, {
                value: sym,
                label: `${u.name} (${sym})`,
              });
            }
          }
          setUnitOptions(merged);
        }
      })
      .catch(() => {});
  }, [open]);

  async function handleCreateMaster(e: React.FormEvent) {
    e.preventDefault();
    if (!masterPopup || !newMasterName.trim()) return;
    setSavingMaster(true);
    try {
      const payload =
        masterPopup === "group"
          ? { kind: "group", name: newMasterName.trim() }
          : {
              kind: "unit",
              name: newMasterName.trim(),
              symbol: (newUnitSymbol.trim() || newMasterName.trim()).toLowerCase(),
            };
      const res = await fetch("/api/inventory/masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Failed to create.", "error");
        return;
      }
      if (masterPopup === "group") {
        const gName = newMasterName.trim();
        setGroupOptions((prev) =>
          prev.some((o) => o.value === gName) ? prev : [...prev, { value: gName, label: gName }]
        );
        setCategory(gName);
        showToast(`Stock Group "${gName}" created`, "success");
      } else {
        const sym = (newUnitSymbol.trim() || newMasterName.trim()).toLowerCase();
        const lbl = `${newMasterName.trim()} (${sym})`;
        setUnitOptions((prev) =>
          prev.some((o) => o.value === sym) ? prev : [{ value: sym, label: lbl }, ...prev]
        );
        setUnit(sym);
        showToast(`Unit "${lbl}" created`, "success");
      }
      setNewMasterName("");
      setNewUnitSymbol("");
      setMasterPopup(null);
    } finally {
      setSavingMaster(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const resolvedUnit =
      unit === "custom" ? customUnit.trim() || "pcs" : unit;

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      productType,
      category: category.trim() || "General",
      brand: brand.trim() || undefined,
      model: model.trim() || undefined,
      sku: sku.trim() || undefined,
      barcode: barcode.trim() || undefined,
      unit: resolvedUnit,
      hsnCode: hsnCode.trim() || undefined,
      gstRate: Number(gstRate),
      taxInclusive,
      salePrice: Number(salePrice),
      costPrice: Number(costPrice || 0),
      ...(mode !== "edit" ? { openingStock: Number(openingStock || 0) } : {}),
      lowStockThreshold: Number(lowStockThreshold || 10),
      imageUrl: imageUrl.trim() || undefined,
      status,
    };

    try {
      const url =
        mode === "edit" && product
          ? `/api/inventory/${product.id}`
          : "/api/inventory";
      const method = mode === "edit" ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save product.");
        return;
      }

      showToast(
        mode === "edit" ? "Product updated." : "Product created successfully.",
        "success"
      );
      onSuccess();
      onClose();
    } catch {
      setError("Network error while saving product.");
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === "edit"
      ? "Edit Product"
      : mode === "duplicate"
        ? "Duplicate Product"
        : "Add New Product";

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Enter product details, pricing, tax, and inventory thresholds."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Product Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Blue Gel Pen"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short variant or product description"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Product Type
            </label>
            <CustomDropdown
              align="left"
              value={productType as "goods" | "service"}
              onChange={setProductType}
              options={TYPE_OPTIONS}
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Category / Stock Group
            </label>
            <CustomDropdown
              align="left"
              value={category || "General"}
              onChange={setCategory}
              options={
                groupOptions.some((g) => g.value === (category || "General"))
                  ? groupOptions
                  : [...groupOptions, { value: category, label: category }]
              }
              onCreateNew={() => setMasterPopup("group")}
              createLabel="+ Create New Stock Group"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Brand
            </label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Optional"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Model (Optional)
            </label>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Optional"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              SKU
            </label>
            <input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Auto-generated if blank"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Barcode
            </label>
            <input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Scan or enter barcode"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Unit of Measurement
            </label>
            <CustomDropdown
              align="left"
              value={unit}
              onChange={setUnit}
              options={unitOptions}
              onCreateNew={() => setMasterPopup("unit")}
              createLabel="+ Create New Unit"
            />
            {unit === "custom" && (
              <input
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                placeholder="Enter custom unit (e.g. pack)"
                className="mt-2 h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
              />
            )}
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Status
            </label>
            <CustomDropdown
              align="left"
              value={status as "active" | "inactive"}
              onChange={setStatus}
              options={STATUS_OPTIONS}
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Selling Price (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Purchase / Cost Price (₹)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              HSN Code
            </label>
            <input
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g. 9608"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Tax Rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          {mode !== "edit" && (
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Opening Stock
              </label>
              <input
                type="number"
                min="0"
                value={openingStock}
                onChange={(e) => setOpeningStock(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
              {Number(openingStock || 0) > 0 && Number(costPrice || 0) > 0 && (
                <p className="mt-1 text-[11px] font-medium text-[#10B981]">
                  Total Opening Stock Cost: ₹
                  {Math.round(Number(openingStock) * Number(costPrice)).toLocaleString("en-IN")} (added to Inventory Asset)
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Low Stock Alert Threshold
            </label>
            <input
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Product Image URL (Optional)
            </label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <label className="sm:col-span-2 flex items-center gap-2 text-[12px] font-medium text-[#172033] cursor-pointer">
            <input
              type="checkbox"
              checked={taxInclusive}
              onChange={(e) => setTaxInclusive(e.target.checked)}
              className="h-4 w-4 rounded border-[#EAECF0]"
            />
            <span>Selling price is tax-inclusive</span>
          </label>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#EAECF0] pt-4">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : mode === "edit"
                ? "Save Changes"
                : "Create Product"}
          </CustomButton>
        </div>
      </form>

      <CustomModal
        open={Boolean(masterPopup)}
        onClose={() => setMasterPopup(null)}
        title={masterPopup === "group" ? "Create Stock Group" : "Create Unit of Measurement"}
      >
        <form onSubmit={handleCreateMaster} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#172033]">
              {masterPopup === "group" ? "Stock Group Name *" : "Unit Name * (e.g. Carton)"}
            </label>
            <input
              required
              autoFocus
              value={newMasterName}
              onChange={(e) => setNewMasterName(e.target.value)}
              placeholder={masterPopup === "group" ? "e.g. Electronics" : "e.g. Carton"}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-sm"
            />
          </div>
          {masterPopup === "unit" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#172033]">
                Short Symbol (e.g. ctn)
              </label>
              <input
                value={newUnitSymbol}
                onChange={(e) => setNewUnitSymbol(e.target.value)}
                placeholder="e.g. ctn"
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-sm"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton type="button" variant="secondary" onClick={() => setMasterPopup(null)}>
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={savingMaster}>
              {savingMaster ? "Saving..." : "Create & Select"}
            </CustomButton>
          </div>
        </form>
      </CustomModal>
    </CustomModal>
  );
}
