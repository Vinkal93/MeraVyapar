"use client";

import { useEffect, useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

export type QuickActionType =
  | "sale"
  | "purchase"
  | "product"
  | "customer"
  | "supplier"
  | null;

interface ProductOption {
  id: string;
  name: string;
  sale_price: number;
  stock_qty: number;
}

interface PartyOption {
  id: string;
  name: string;
}

export function QuickActionModals({
  activeModal,
  onClose,
  onSuccess,
}: {
  activeModal: QuickActionType;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared options for sale/purchase
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<PartyOption[]>([]);
  const [suppliers, setSuppliers] = useState<PartyOption[]>([]);

  // Form fields
  const [prodName, setProdName] = useState("");
  const [prodSku, setProdSku] = useState("");
  const [prodSalePrice, setProdSalePrice] = useState("");
  const [prodCostPrice, setProdCostPrice] = useState("");
  const [prodStock, setProdStock] = useState("10");

  const [partyName, setPartyName] = useState("");
  const [partyPhone, setPartyPhone] = useState("");
  const [partyEmail, setPartyEmail] = useState("");

  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [txQty, setTxQty] = useState("1");
  const [txUnitCost, setTxUnitCost] = useState("");

  useEffect(() => {
    if (activeModal !== "sale" && activeModal !== "purchase") return;
    let active = true;
    Promise.all([
      fetch("/api/products").then((r) => (r.ok ? r.json() : { products: [] })),
      activeModal === "sale"
        ? fetch("/api/customers").then((r) => (r.ok ? r.json() : { customers: [] }))
        : fetch("/api/suppliers").then((r) => (r.ok ? r.json() : { suppliers: [] })),
    ]).then(([pData, partyData]) => {
      if (!active) return;
      setError(null);
      const pList = (pData.products ?? []) as ProductOption[];
      setProducts(pList);
      if (pList[0]) setSelectedProductId(pList[0].id);

      if (activeModal === "sale") {
        const cList = (partyData.customers ?? []) as PartyOption[];
        setCustomers(cList);
        setSelectedCustomerId(cList[0]?.id ?? "");
      } else {
        const sList = (partyData.suppliers ?? []) as PartyOption[];
        setSuppliers(sList);
        setSelectedSupplierId(sList[0]?.id ?? "");
      }
    });
    return () => {
      active = false;
    };
  }, [activeModal]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      let res: Response;
      if (activeModal === "product") {
        res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: prodName,
            sku: prodSku,
            salePrice: Number(prodSalePrice),
            costPrice: Number(prodCostPrice || 0),
            stockQty: Number(prodStock || 0),
          }),
        });
      } else if (activeModal === "customer") {
        res = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: partyName,
            phone: partyPhone,
            email: partyEmail,
          }),
        });
      } else if (activeModal === "supplier") {
        res = await fetch("/api/suppliers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: partyName,
            phone: partyPhone,
            email: partyEmail,
          }),
        });
      } else if (activeModal === "sale") {
        const cust = customers.find((c) => c.id === selectedCustomerId);
        res = await fetch("/api/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: selectedProductId,
            customerId: selectedCustomerId || undefined,
            customerName: cust?.name ?? "Walk-in Customer",
            quantity: Number(txQty),
          }),
        });
      } else if (activeModal === "purchase") {
        const sup = suppliers.find((s) => s.id === selectedSupplierId);
        res = await fetch("/api/purchases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: selectedProductId || undefined,
            supplierId: selectedSupplierId || undefined,
            supplierName: sup?.name ?? "Direct Supplier",
            quantity: Number(txQty),
            unitCost: Number(txUnitCost),
          }),
        });
      } else {
        return;
      }

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Operation failed.");
        return;
      }

      showToast("Saved successfully!", "success");
      setProdName("");
      setProdSku("");
      setProdSalePrice("");
      setProdCostPrice("");
      setPartyName("");
      setPartyPhone("");
      setPartyEmail("");
      setTxQty("1");
      setTxUnitCost("");
      onSuccess();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const titleMap: Record<Exclude<QuickActionType, null>, string> = {
    sale: "Create New Sale Invoice",
    purchase: "Record New Purchase Bill",
    product: "Add New Product",
    customer: "Add New Customer",
    supplier: "Add New Supplier",
  };

  return (
    <CustomModal
      open={activeModal !== null}
      onClose={onClose}
      title={activeModal ? titleMap[activeModal] : ""}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]">
            {error}
          </div>
        )}

        {activeModal === "product" && (
          <>
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Product Name *
              </label>
              <input
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="e.g. Wireless Mouse"
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  SKU
                </label>
                <input
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="Optional"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Opening Stock
                </label>
                <input
                  type="number"
                  min={0}
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Sale Price (₹) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={prodSalePrice}
                  onChange={(e) => setProdSalePrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Cost Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={prodCostPrice}
                  onChange={(e) => setProdCostPrice(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </div>
          </>
        )}

        {(activeModal === "customer" || activeModal === "supplier") && (
          <>
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Name *
              </label>
              <input
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={activeModal === "customer" ? "Customer name" : "Supplier name"}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Phone
              </label>
              <input
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                placeholder="+91 98..."
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Email
              </label>
              <input
                type="email"
                value={partyEmail}
                onChange={(e) => setPartyEmail(e.target.value)}
                placeholder="email@example.in"
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
          </>
        )}

        {activeModal === "sale" && (
          <>
            {products.length === 0 ? (
              <p className="text-[13px] text-[#667085]">
                No active products found. Add a product first before creating a sale.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                    Product *
                  </label>
                  <CustomDropdown
                    align="left"
                    value={selectedProductId}
                    onChange={setSelectedProductId}
                    options={products.map((p) => ({
                      value: p.id,
                      label: `${p.name} (₹${p.sale_price} • Stock: ${p.stock_qty})`,
                    }))}
                  />
                </div>
                {customers.length > 0 && (
                  <div>
                    <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                      Customer
                    </label>
                    <CustomDropdown
                      align="left"
                      value={selectedCustomerId}
                      onChange={setSelectedCustomerId}
                      options={customers.map((c) => ({ value: c.id, label: c.name }))}
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={txQty}
                    onChange={(e) => setTxQty(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                  />
                </div>
              </>
            )}
          </>
        )}

        {activeModal === "purchase" && (
          <>
            {suppliers.length > 0 && (
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Supplier
                </label>
                <CustomDropdown
                  align="left"
                  value={selectedSupplierId}
                  onChange={setSelectedSupplierId}
                  options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
                />
              </div>
            )}
            {products.length > 0 && (
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Product (updates stock)
                </label>
                <CustomDropdown
                  align="left"
                  value={selectedProductId}
                  onChange={setSelectedProductId}
                  options={products.map((p) => ({ value: p.id, label: p.name }))}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Quantity *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={txQty}
                  onChange={(e) => setTxQty(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Unit Cost (₹) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={txUnitCost}
                  onChange={(e) => setTxUnitCost(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton
            type="submit"
            disabled={submitting || (activeModal === "sale" && products.length === 0)}
          >
            {submitting ? "Saving..." : "Save"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
