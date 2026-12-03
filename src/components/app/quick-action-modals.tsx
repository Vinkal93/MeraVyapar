"use client";

import { useEffect, useMemo, useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import { notifyDataChanged } from "./live-sync-provider";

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
  cost_price: number;
  stock_qty: number;
  gst_rate?: number;
}

interface PartyOption {
  id: string;
  name: string;
  phone?: string | null;
}

const GST_OPTIONS = [
  { value: "0", label: "0% (No GST)" },
  { value: "5", label: "5% GST" },
  { value: "12", label: "12% GST" },
  { value: "18", label: "18% GST" },
  { value: "28", label: "28% GST" },
];

const PAYMENT_MODE_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "card", label: "Card" },
  { value: "credit", label: "Credit (Udhar)" },
];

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

  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customers, setCustomers] = useState<PartyOption[]>([]);
  const [suppliers, setSuppliers] = useState<PartyOption[]>([]);

  // Product fields
  const [prodName, setProdName] = useState("");
  const [prodSku, setProdSku] = useState("");
  const [prodSalePrice, setProdSalePrice] = useState("");
  const [prodCostPrice, setProdCostPrice] = useState("");
  const [prodStock, setProdStock] = useState("10");
  const [prodGst, setProdGst] = useState("0");

  // Party fields (Customer / Supplier)
  const [partyName, setPartyName] = useState("");
  const [partyPhone, setPartyPhone] = useState("");
  const [partyEmail, setPartyEmail] = useState("");
  const [partyGstin, setPartyGstin] = useState("");
  const [partyOpeningBal, setPartyOpeningBal] = useState("0");
  const [partyOpeningType, setPartyOpeningType] = useState<"receivable" | "advance">("receivable");

  // Sale / Purchase fields
  const [selectedProductId, setSelectedProductId] = useState("__new__");
  const [customItemName, setCustomItemName] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState("__walkin__");
  const [customCustomerName, setCustomCustomerName] = useState("");
  const [customCustomerPhone, setCustomCustomerPhone] = useState("");

  const [selectedSupplierId, setSelectedSupplierId] = useState("__new__");
  const [customSupplierName, setCustomSupplierName] = useState("");
  const [customSupplierPhone, setCustomSupplierPhone] = useState("");

  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txDueDate, setTxDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [txRefNo, setTxRefNo] = useState("");
  const [txQty, setTxQty] = useState("1");
  const [txUnitPrice, setTxUnitPrice] = useState("");
  const [txSalePrice, setTxSalePrice] = useState("");
  const [txGstRate, setTxGstRate] = useState("0");
  const [txDiscount, setTxDiscount] = useState("0");
  const [txPaymentMethod, setTxPaymentMethod] = useState("cash");
  const [txPaidAmount, setTxPaidAmount] = useState("");
  const [txPaidTouched, setTxPaidTouched] = useState(false);

  useEffect(() => {
    if (activeModal !== "sale" && activeModal !== "purchase") return;
    let active = true;
    Promise.all([
      fetch("/api/products", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : { products: [] }
      ),
      activeModal === "sale"
        ? fetch("/api/customers", { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : { customers: [], items: [] }
          )
        : fetch("/api/suppliers", { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : { suppliers: [], items: [] }
          ),
    ]).then(([pData, partyData]) => {
      if (!active) return;
      setError(null);
      setTxPaidTouched(false);
      setTxDate(new Date().toISOString().slice(0, 10));
      setTxRefNo("");
      setTxDiscount("0");
      setTxPaymentMethod("cash");

      const pList = (pData.products ?? []) as ProductOption[];
      setProducts(pList);
      if (pList[0]) {
        setSelectedProductId(pList[0].id);
        setTxUnitPrice(
          String(
            activeModal === "sale"
              ? pList[0].sale_price || 0
              : pList[0].cost_price || pList[0].sale_price || 0
          )
        );
        setTxGstRate(String(pList[0].gst_rate ?? 0));
      } else {
        setSelectedProductId("__new__");
        setTxUnitPrice("");
        setTxGstRate("0");
      }

      if (activeModal === "sale") {
        const cList = (partyData.customers ?? partyData.items ?? []) as PartyOption[];
        setCustomers(cList);
        setSelectedCustomerId(cList[0]?.id ?? "__walkin__");
      } else {
        const sList = (partyData.suppliers ?? partyData.items ?? []) as PartyOption[];
        setSuppliers(sList);
        setSelectedSupplierId(sList[0]?.id ?? "__new__");
      }
    });
    return () => {
      active = false;
    };
  }, [activeModal]);

  // Update unit price when product changes
  function handleProductSelect(prodId: string) {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setTxUnitPrice(
        String(
          activeModal === "sale"
            ? prod.sale_price || 0
            : prod.cost_price || prod.sale_price || 0
        )
      );
      setTxGstRate(String(prod.gst_rate ?? 0));
    }
  }

  const summary = useMemo(() => {
    const qty = Math.max(0, Number(txQty || 0));
    const rate = Math.max(0, Number(txUnitPrice || 0));
    const gst = Math.max(0, Number(txGstRate || 0));
    const disc = Math.max(0, Number(txDiscount || 0));
    const subtotal = qty * rate;
    const taxable = Math.max(0, subtotal - disc);
    const taxAmount = Math.round((taxable * gst) / 100 * 100) / 100;
    const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;
    const paid = txPaidTouched
      ? Math.max(0, Number(txPaidAmount || 0))
      : txPaymentMethod === "credit"
        ? 0
        : grandTotal;
    const due = Math.max(0, Math.round((grandTotal - paid) * 100) / 100);
    return { subtotal, taxAmount, disc, grandTotal, paid, due };
  }, [txQty, txUnitPrice, txGstRate, txDiscount, txPaidAmount, txPaidTouched, txPaymentMethod]);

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
            gstRate: Number(prodGst || 0),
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
            gstin: partyGstin,
            openingBalance: Number(partyOpeningBal || 0),
            openingBalanceType: partyOpeningType,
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
            gstin: partyGstin,
            openingBalance: Number(partyOpeningBal || 0),
          }),
        });
      } else if (activeModal === "sale") {
        const cust = customers.find((c) => c.id === selectedCustomerId);
        const isNewProd = selectedProductId === "__new__";
        if (isNewProd && !customItemName.trim()) {
          setError("Please enter an item name or select a product.");
          setSubmitting(false);
          return;
        }
        const effectivePayMethod = txPaymentMethod === "credit" ? "cash" : txPaymentMethod;
        res = await fetch("/api/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: isNewProd ? undefined : selectedProductId,
            itemName: isNewProd ? customItemName.trim() : undefined,
            customerId:
              selectedCustomerId !== "__walkin__" && selectedCustomerId !== "__new_cust__"
                ? selectedCustomerId
                : undefined,
            customerName:
              selectedCustomerId === "__new_cust__"
                ? customCustomerName.trim() || "Walk-in Customer"
                : cust?.name ?? "Walk-in Customer",
            customerPhone:
              selectedCustomerId === "__new_cust__"
                ? customCustomerPhone.trim() || undefined
                : cust?.phone ?? undefined,
            quantity: Number(txQty),
            unitPrice: Number(txUnitPrice || 0),
            gstRate: Number(txGstRate || 0),
            discountType: "fixed",
            discountValue: Number(txDiscount || 0),
            paymentMethod: effectivePayMethod,
            amountReceived: summary.paid,
            invoiceDate: txDate,
            dueDate: summary.due > 0 ? txDueDate : undefined,
          }),
        });
      } else if (activeModal === "purchase") {
        const sup = suppliers.find((s) => s.id === selectedSupplierId);
        const isNewProd = selectedProductId === "__new__";
        const isNewSup = selectedSupplierId === "__new__";
        if (isNewProd && !customItemName.trim()) {
          setError("Please enter an item/product name.");
          setSubmitting(false);
          return;
        }
        const effectivePayMethod = txPaymentMethod === "credit" ? "cash" : txPaymentMethod;
        res = await fetch("/api/purchases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: isNewProd ? undefined : selectedProductId,
            itemName: isNewProd ? customItemName.trim() : undefined,
            supplierId: isNewSup ? undefined : selectedSupplierId,
            supplierName: isNewSup
              ? customSupplierName.trim() || "Direct Supplier"
              : sup?.name ?? "Direct Supplier",
            supplierPhone: isNewSup ? customSupplierPhone.trim() || undefined : undefined,
            supplierInvoiceNo: txRefNo.trim() || undefined,
            billDate: txDate,
            quantity: Number(txQty),
            unitCost: Number(txUnitPrice || 0),
            salePrice: Number(txSalePrice || txUnitPrice || 0),
            gstRate: Number(txGstRate || 0),
            discountType: "fixed",
            discountValue: Number(txDiscount || 0),
            paymentMethod: effectivePayMethod,
            amountPaid: summary.paid,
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

      showToast("Saved & synced in realtime!", "success");
      setProdName("");
      setProdSku("");
      setProdSalePrice("");
      setProdCostPrice("");
      setPartyName("");
      setPartyPhone("");
      setPartyEmail("");
      setPartyGstin("");
      setPartyOpeningBal("0");
      setCustomItemName("");
      setCustomCustomerName("");
      setCustomCustomerPhone("");
      setCustomSupplierName("");
      setCustomSupplierPhone("");
      setTxQty("1");
      setTxUnitPrice("");
      setTxSalePrice("");
      setTxPaidAmount("");
      setTxPaidTouched(false);
      notifyDataChanged("quick_action");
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
      <form onSubmit={handleSubmit} className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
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
            <div className="grid grid-cols-3 gap-3">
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
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  GST %
                </label>
                <CustomDropdown
                  align="left"
                  value={prodGst}
                  onChange={setProdGst}
                  options={GST_OPTIONS}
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
                placeholder={activeModal === "customer" ? "Customer full name" : "Supplier / vendor name"}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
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
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  value={partyGstin}
                  onChange={(e) => setPartyGstin(e.target.value.toUpperCase())}
                  placeholder="22AAAAA0000A1Z5"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Opening Balance (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={partyOpeningBal}
                  onChange={(e) => setPartyOpeningBal(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </div>
            {activeModal === "customer" && Number(partyOpeningBal) > 0 && (
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Opening Balance Type
                </label>
                <CustomDropdown
                  align="left"
                  value={partyOpeningType}
                  onChange={(v) => setPartyOpeningType(v as "receivable" | "advance")}
                  options={[
                    { value: "receivable", label: "Receivable / Debt (Customer owes you)" },
                    { value: "advance", label: "Advance (Customer paid in advance)" },
                  ]}
                />
              </div>
            )}
          </>
        )}

        {(activeModal === "sale" || activeModal === "purchase") && (
          <>
            {/* Party Selection */}
            {activeModal === "sale" ? (
              <div className="space-y-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Customer
                </label>
                <CustomDropdown
                  align="left"
                  value={selectedCustomerId}
                  onChange={setSelectedCustomerId}
                  options={[
                    ...customers.map((c) => ({ value: c.id, label: c.name })),
                    { value: "__walkin__", label: "Walk-in Customer" },
                    { value: "__new_cust__", label: "+ Enter Customer Name" },
                  ]}
                />
                {selectedCustomerId === "__new_cust__" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={customCustomerName}
                      onChange={(e) => setCustomCustomerName(e.target.value)}
                      placeholder="Customer name *"
                      className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                    />
                    <input
                      value={customCustomerPhone}
                      onChange={(e) => setCustomCustomerPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Supplier *
                </label>
                <CustomDropdown
                  align="left"
                  value={selectedSupplierId}
                  onChange={setSelectedSupplierId}
                  options={[
                    ...suppliers.map((s) => ({ value: s.id, label: s.name })),
                    { value: "__new__", label: "+ New / Direct Supplier" },
                  ]}
                />
                {selectedSupplierId === "__new__" && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={customSupplierName}
                      onChange={(e) => setCustomSupplierName(e.target.value)}
                      placeholder="Supplier name (e.g. Sharma Traders) *"
                      className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                    />
                    <input
                      value={customSupplierPhone}
                      onChange={(e) => setCustomSupplierPhone(e.target.value)}
                      placeholder="Supplier phone"
                      className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Product / Item Selection */}
            <div className="space-y-2">
              <label className="block text-[12px] font-semibold text-[#172033]">
                Product / Item *
              </label>
              <CustomDropdown
                align="left"
                value={selectedProductId}
                onChange={handleProductSelect}
                options={[
                  ...products.map((p) => ({
                    value: p.id,
                    label: `${p.name} (₹${activeModal === "sale" ? p.sale_price : p.cost_price || p.sale_price} • Stock: ${p.stock_qty})`,
                  })),
                  { value: "__new__", label: "+ New / Custom Item (auto-saves to stock)" },
                ]}
              />
              {selectedProductId === "__new__" && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="Item name (e.g. Rice 25kg Bag) *"
                    className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                  />
                  {activeModal === "purchase" && (
                    <input
                      type="number"
                      min={0}
                      value={txSalePrice}
                      onChange={(e) => setTxSalePrice(e.target.value)}
                      placeholder="Selling price ₹ (optional)"
                      className="h-9 rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Date & Reference */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  {activeModal === "sale" ? "Invoice Date" : "Bill Date"}
                </label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              {activeModal === "purchase" ? (
                <div>
                  <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                    Supplier Bill No.
                  </label>
                  <input
                    value={txRefNo}
                    onChange={(e) => setTxRefNo(e.target.value)}
                    placeholder="Auto if blank"
                    className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={txDiscount}
                    onChange={(e) => setTxDiscount(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                  />
                </div>
              )}
            </div>

            {/* Qty, Price, GST */}
            <div className="grid grid-cols-3 gap-2.5">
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
                  {activeModal === "sale" ? "Rate (₹) *" : "Unit Cost (₹) *"}
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={txUnitPrice}
                  onChange={(e) => setTxUnitPrice(e.target.value)}
                  placeholder="0.00"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  GST %
                </label>
                <CustomDropdown
                  align="left"
                  value={txGstRate}
                  onChange={setTxGstRate}
                  options={GST_OPTIONS}
                />
              </div>
            </div>

            {/* Payment Mode & Paid Amount */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Payment Mode
                </label>
                <CustomDropdown
                  align="left"
                  value={txPaymentMethod}
                  onChange={(v) => {
                    setTxPaymentMethod(v);
                    if (v === "credit") {
                      setTxPaidTouched(true);
                      setTxPaidAmount("0");
                    } else {
                      setTxPaidTouched(false);
                    }
                  }}
                  options={PAYMENT_MODE_OPTIONS}
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  {activeModal === "sale" ? "Amount Received (₹)" : "Amount Paid (₹)"}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={txPaidTouched ? txPaidAmount : String(summary.paid)}
                  onChange={(e) => {
                    setTxPaidTouched(true);
                    setTxPaidAmount(e.target.value);
                  }}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </div>

            {activeModal === "sale" && (summary.due > 0 || txPaymentMethod === "credit") && (
              <div>
                <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                  Payment Due Date * (for Credit / Udhar)
                </label>
                <input
                  type="date"
                  required
                  value={txDueDate}
                  onChange={(e) => setTxDueDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            )}

            {/* Live Bill Summary */}
            <div className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 text-[12px] space-y-1">
              <div className="flex justify-between text-[#667085]">
                <span>Subtotal</span>
                <span>₹{summary.subtotal.toLocaleString("en-IN")}</span>
              </div>
              {summary.taxAmount > 0 && (
                <div className="flex justify-between text-[#667085]">
                  <span>GST ({txGstRate}%)</span>
                  <span>₹{summary.taxAmount.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-[#172033] border-t border-[#EAECF0] pt-1">
                <span>Grand Total</span>
                <span>₹{summary.grandTotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#10B981]">Paid: ₹{summary.paid.toLocaleString("en-IN")}</span>
                <span className={summary.due > 0 ? "text-[#EF4444] font-semibold" : "text-[#667085]"}>
                  Balance Due: ₹{summary.due.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={submitting}>
            {submitting ? "Saving..." : "Save & Sync"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
