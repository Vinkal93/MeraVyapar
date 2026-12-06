"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Copy,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import { calculateInvoiceTotals, numberToIndianWords, roundMoney } from "@/lib/sales-calc";
import { downloadQuotationPdf, printQuotationIsolated, type QuotationPdfPayload } from "@/lib/pdf-quotation";
import { CustomBadge, CustomButton, EmptyState } from "@/components/ui/primitives";
import { ConfirmDialog, CustomModal, useToast } from "@/components/ui/custom-modal";
import { notifyDataChanged } from "@/components/app/live-sync-provider";
import { QuotationWhatsAppModal } from "./quotation-whatsapp-modal";

interface QuotationLineDraft {
  key: string;
  productId: string | null;
  productName: string;
  sku: string;
  hsnCode: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discountType: "fixed" | "percent";
  discountValue: number;
  gstRate: number;
  taxInclusive: boolean;
}

interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  address: string | null;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  hsn_code: string | null;
  unit: string;
  sale_price: number;
  gst_rate: number;
  tax_inclusive: number;
  stock_qty: number;
}

export function QuotationsPanel({
  businessName = "Mera Vyapar",
  onConverted,
}: {
  businessName?: string;
  onConverted?: (invoiceId: string) => void;
}) {
  const { showToast } = useToast();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [customerFilter, setCustomerFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<QuotationPdfPayload | null>(null);
  const [whatsappTarget, setWhatsappTarget] = useState<Record<string, unknown> | null>(null);
  const [convertTarget, setConvertTarget] = useState<Record<string, unknown> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);

  // Catalog & Customer Search State
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState("");
  const [quickCustPhone, setQuickCustPhone] = useState("");
  const [quickCustGstin, setQuickCustGstin] = useState("");

  const [productSearch, setProductSearch] = useState("");
  const [productResults, setProductResults] = useState<ProductOption[]>([]);

  // Form Fields
  const [quotationDate, setQuotationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  );
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [walkinName, setWalkinName] = useState("");
  const [walkinPhone, setWalkinPhone] = useState("");
  const [walkinGstin, setWalkinGstin] = useState("");
  const [walkinAddress, setWalkinAddress] = useState("");

  const [isInterstate, setIsInterstate] = useState(false);
  const [discountType, setDiscountType] = useState<"fixed" | "percent">("fixed");
  const [discountValue, setDiscountValue] = useState("0");
  const [shippingCharges, setShippingCharges] = useState("0");
  const [roundOffEnabled, setRoundOffEnabled] = useState(true);
  const [terms, setTerms] = useState("1. Prices are valid until the expiry date.\n2. Goods once sold will follow business return policy.");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<QuotationLineDraft[]>([]);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter, search, customerId: customerFilter });
      if (startDate && endDate) {
        params.set("startDate", startDate);
        params.set("endDate", endDate);
      }
      const res = await fetch(`/api/quotations?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, customerFilter, startDate, endDate]);

  useEffect(() => {
    void loadQuotations();
  }, [loadQuotations]);

  // Load customers for selector & filter
  useEffect(() => {
    fetch(`/api/customers?pageSize=100&q=${encodeURIComponent(customerSearch)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) setCustomers(d.items);
      })
      .catch(() => {});
  }, [customerSearch]);

  // Search products when typing
  useEffect(() => {
    if (!formOpen) return;
    fetch(`/api/inventory?pageSize=15&q=${encodeURIComponent(productSearch)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) setProductResults(d.items);
      })
      .catch(() => {});
  }, [productSearch, formOpen]);

  // Centralized live calculation preview (server always recomputes authoritatively on save)
  const calc = useMemo(() => {
    return calculateInvoiceTotals({
      items: lines.map((l) => {
        const gross = roundMoney(Math.max(0, l.quantity) * Math.max(0, l.unitPrice));
        const discAmt =
          l.discountType === "percent"
            ? roundMoney((gross * Math.min(100, Math.max(0, l.discountValue))) / 100)
            : roundMoney(Math.min(gross, Math.max(0, l.discountValue)));
        return {
          quantity: Math.max(0, l.quantity),
          unitPrice: Math.max(0, l.unitPrice),
          discountAmount: discAmt,
          gstRate: Math.max(0, l.gstRate),
          taxInclusive: l.taxInclusive,
        };
      }),
      discountType,
      discountValue: Math.max(0, Number(discountValue || 0)),
      shippingCharges: Math.max(0, Number(shippingCharges || 0)),
      isInterstate,
      roundOffEnabled,
    });
  }, [lines, discountType, discountValue, shippingCharges, isInterstate, roundOffEnabled]);

  const resetForm = () => {
    setEditingId(null);
    setQuotationDate(new Date().toISOString().slice(0, 10));
    setValidUntil(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
    setSelectedCustomer(null);
    setWalkinName("");
    setWalkinPhone("");
    setWalkinGstin("");
    setWalkinAddress("");
    setIsInterstate(false);
    setDiscountType("fixed");
    setDiscountValue("0");
    setShippingCharges("0");
    setRoundOffEnabled(true);
    setNotes("");
    setLines([]);
  };

  const addCatalogProduct = (p: ProductOption) => {
    setLines((prev) => [
      ...prev,
      {
        key: `${p.id}_${Date.now()}_${Math.random()}`,
        productId: p.id,
        productName: p.name,
        sku: p.sku || "",
        hsnCode: p.hsn_code || "",
        unit: p.unit || "pcs",
        quantity: 1,
        unitPrice: Number(p.sale_price || 0),
        discountType: "fixed",
        discountValue: 0,
        gstRate: Number(p.gst_rate || 0),
        taxInclusive: Boolean(p.tax_inclusive),
      },
    ]);
  };

  const addCustomLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: `custom_${Date.now()}_${Math.random()}`,
        productId: null,
        productName: "",
        sku: "",
        hsnCode: "",
        unit: "pcs",
        quantity: 1,
        unitPrice: 0,
        discountType: "fixed",
        discountValue: 0,
        gstRate: 18,
        taxInclusive: false,
      },
    ]);
  };

  const moveLine = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= lines.length) return;
    setLines((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const openEditModal = async (qId: string) => {
    const res = await fetch(`/api/quotations?id=${encodeURIComponent(qId)}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok || !json.detail) {
      showToast("Failed to load quotation.", "error");
      return;
    }
    const q = json.detail.quotation as Record<string, unknown>;
    const qItems = json.detail.items as Array<Record<string, unknown>>;
    setEditingId(qId);
    setQuotationDate(String(q.quotation_date || ""));
    setValidUntil(String(q.valid_until || ""));
    setSelectedCustomer(
      q.customer_id
        ? {
            id: String(q.customer_id),
            name: String(q.customer_name),
            phone: (q.customer_phone as string | null) ?? null,
            gstin: (q.customer_gstin as string | null) ?? null,
            address: (q.customer_address as string | null) ?? null,
          }
        : null
    );
    setWalkinName(String(q.customer_name || ""));
    setWalkinPhone(String(q.customer_phone || ""));
    setWalkinGstin(String(q.customer_gstin || ""));
    setWalkinAddress(String(q.customer_address || ""));
    setIsInterstate(Boolean(q.is_interstate));
    setDiscountType((q.discount_type as "fixed" | "percent") || "fixed");
    setDiscountValue(String(q.discount_value || 0));
    setShippingCharges(String(q.shipping_charges || 0));
    setRoundOffEnabled(Boolean(q.round_off_enabled ?? 1));
    setTerms(String(q.terms || ""));
    setNotes(String(q.notes || ""));
    setLines(
      qItems.map((it, i) => ({
        key: `${String(it.id || i)}`,
        productId: (it.product_id as string | null) ?? null,
        productName: String(it.product_name),
        sku: String(it.sku || ""),
        hsnCode: String(it.hsn_code || ""),
        unit: String(it.unit || "pcs"),
        quantity: Number(it.quantity || 1),
        unitPrice: Number(it.unit_price || 0),
        discountType: (it.discount_type as "fixed" | "percent") || "fixed",
        discountValue: Number(it.discount_value ?? it.discount_amount ?? 0),
        gstRate: Number(it.gst_rate || 0),
        taxInclusive: Boolean(it.tax_inclusive),
      }))
    );
    setFormOpen(true);
  };

  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const custName = selectedCustomer ? selectedCustomer.name : walkinName.trim();
    if (!custName) {
      showToast("Please select or enter a customer name.", "error");
      return;
    }
    if (lines.length === 0) {
      showToast("Add at least one item to the quotation.", "error");
      return;
    }

    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: editingId ? "update" : "create",
        quotationId: editingId || undefined,
        quotationDate,
        validUntil,
        customerId: selectedCustomer?.id || null,
        customerName: custName,
        customerPhone: selectedCustomer ? selectedCustomer.phone : walkinPhone,
        customerGstin: selectedCustomer ? selectedCustomer.gstin : walkinGstin,
        customerAddress: selectedCustomer ? selectedCustomer.address : walkinAddress,
        isInterstate,
        discountType,
        discountValue: Number(discountValue || 0),
        shippingCharges: Number(shippingCharges || 0),
        roundOffEnabled,
        terms,
        notes,
        items: lines.map((l) => ({
          productId: l.productId,
          productName: l.productName,
          sku: l.sku,
          hsnCode: l.hsnCode,
          unit: l.unit,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountType: l.discountType,
          discountValue: l.discountValue,
          gstRate: l.gstRate,
          taxInclusive: l.taxInclusive,
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to save quotation", "error");
      return;
    }
    showToast(editingId ? "Quotation updated." : "Quotation created (zero stock/ledger impact).", "success");
    setFormOpen(false);
    resetForm();
    void loadQuotations();
  };

  const handleQuickCreateCustomer = async () => {
    if (!quickCustName.trim()) return;
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: quickCustName.trim(),
        phone: quickCustPhone.trim() || undefined,
        gstin: quickCustGstin.trim() || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to create customer", "error");
      return;
    }
    const created = json.customer as CustomerOption;
    setCustomers((prev) => [created, ...prev]);
    setSelectedCustomer(created);
    setQuickCustOpen(false);
    setQuickCustName("");
    setQuickCustPhone("");
    setQuickCustGstin("");
    showToast("Customer created & selected.", "success");
  };

  const fetchDetailAndRun = async (qId: string, cb: (d: QuotationPdfPayload) => void) => {
    const res = await fetch(`/api/quotations?id=${encodeURIComponent(qId)}`, { cache: "no-store" });
    const json = await res.json();
    if (res.ok && json.detail) {
      cb(json.detail as QuotationPdfPayload);
    } else {
      showToast("Failed to load quotation details.", "error");
    }
  };

  const updateStatus = async (quotationId: string, status: string) => {
    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status", quotationId, status }),
    });
    if (res.ok) {
      showToast(`Quotation marked as ${status}.`, "success");
      void loadQuotations();
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error || "Failed to update status", "error");
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search QTN #, customer, phone..."
              className="h-9 rounded-xl border border-[#EAECF0] pl-8 pr-3 text-xs w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="expired">Expired</option>
            <option value="converted">Converted</option>
          </select>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs bg-white max-w-[180px]"
          >
            <option value="all">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] px-2.5 text-xs"
            aria-label="Filter start date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] px-2.5 text-xs"
            aria-label="Filter end date"
          />
        </div>
        <CustomButton
          size="sm"
          onClick={() => {
            resetForm();
            setFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" /> New Quotation
        </CustomButton>
      </div>

      {/* Listing Table */}
      <div className="overflow-hidden rounded-2xl border border-[#EAECF0] bg-white">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#667085]">Loading quotations...</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No quotations found"
            description="Create a quotation to share price estimates with GST & WhatsApp without deducting stock."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#EAECF0]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Quotation #</th>
                  <th className="px-4 py-3 text-left font-semibold">Date / Expiry</th>
                  <th className="px-4 py-3 text-left font-semibold">Customer</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {items.map((q) => {
                  const st = String(q.status || "draft");
                  const qId = String(q.id);
                  return (
                    <tr key={qId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-[#172033]">
                        {String(q.quotation_no)}
                      </td>
                      <td className="px-4 py-3 text-[#475467]">
                        <div>{String(q.quotation_date)}</div>
                        <div className="text-[11px] text-[#667085]">Exp: {String(q.valid_until || "—")}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#172033]">{String(q.customer_name)}</div>
                        {q.customer_phone ? (
                          <div className="text-[11px] text-[#667085]">{String(q.customer_phone)}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#172033]">
                        ₹{Number(q.total_amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3">
                        <CustomBadge
                          tone={
                            st === "converted" || st === "accepted"
                              ? "green"
                              : st === "cancelled" || st === "rejected" || st === "expired"
                              ? "red"
                              : "blue"
                          }
                        >
                          {st.toUpperCase()}
                        </CustomBadge>
                        {q.converted_invoice_no ? (
                          <div className="text-[10px] text-emerald-700 mt-0.5">
                            → {String(q.converted_invoice_no)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            title="View"
                            onClick={() => void fetchDetailAndRun(qId, setPreviewData)}
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {st !== "converted" && (
                            <button
                              type="button"
                              title="Edit"
                              onClick={() => void openEditModal(qId)}
                              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Duplicate"
                            onClick={async () => {
                              const r = await fetch("/api/quotations", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "duplicate", quotationId: qId }),
                              });
                              if (r.ok) {
                                showToast("Quotation duplicated.", "success");
                                void loadQuotations();
                              }
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Download PDF"
                            onClick={() => void fetchDetailAndRun(qId, downloadQuotationPdf)}
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Print"
                            onClick={() => void fetchDetailAndRun(qId, printQuotationIsolated)}
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Send via WhatsApp"
                            onClick={() => setWhatsappTarget(q)}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                          {st === "draft" && (
                            <button
                              type="button"
                              onClick={() => void updateStatus(qId, "sent")}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                            >
                              <Send className="h-3 w-3 inline mr-1" />Sent
                            </button>
                          )}
                          {(st === "draft" || st === "sent" || st === "viewed") && (
                            <button
                              type="button"
                              onClick={() => void updateStatus(qId, "accepted")}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"
                            >
                              <FileCheck2 className="h-3 w-3 inline mr-1" />Accept
                            </button>
                          )}
                          {st !== "converted" && st !== "cancelled" && st !== "rejected" && st !== "expired" && (
                            <button
                              type="button"
                              onClick={() => setConvertTarget(q)}
                              className="rounded-lg bg-[#172033] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              <ArrowRightLeft className="h-3 w-3 inline mr-1" />Convert
                            </button>
                          )}
                          {st !== "converted" && (
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => setDeleteTarget(q)}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Quotation Modal */}
      <CustomModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? "Edit Quotation" : "Create New Quotation"}
        subtitle="Centralized GST calculation engine • Zero stock or ledger impact until converted"
        maxWidthClass="max-w-5xl"
      >
        <form onSubmit={handleSaveQuotation} className="space-y-4 text-xs">
          {/* Customer & Dates */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3">
            <div className="md:col-span-5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-[#172033]">Customer Search / Select *</label>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(!quickCustOpen)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  <UserPlus className="h-3 w-3" /> New Customer
                </button>
              </div>
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer by name, phone, ID..."
                className="h-8 w-full rounded-lg border border-[#EAECF0] bg-white px-2.5"
              />
              <select
                value={selectedCustomer?.id || "walkin"}
                onChange={(e) => {
                  const found = customers.find((c) => c.id === e.target.value) || null;
                  setSelectedCustomer(found);
                  if (found) {
                    setWalkinName(found.name);
                    setWalkinPhone(found.phone || "");
                    setWalkinGstin(found.gstin || "");
                    setWalkinAddress(found.address || "");
                  }
                }}
                className="h-8 w-full rounded-lg border border-[#EAECF0] bg-white px-2.5"
              >
                <option value="walkin">-- Walk-in / Prospect Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>
              {!selectedCustomer && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={walkinName}
                    onChange={(e) => setWalkinName(e.target.value)}
                    placeholder="Customer Name *"
                    className="h-8 rounded-lg border border-[#EAECF0] bg-white px-2.5"
                  />
                  <input
                    type="text"
                    value={walkinPhone}
                    onChange={(e) => setWalkinPhone(e.target.value)}
                    placeholder="Mobile Number"
                    className="h-8 rounded-lg border border-[#EAECF0] bg-white px-2.5"
                  />
                </div>
              )}
              {selectedCustomer && (
                <div className="text-[11px] text-[#475467]">
                  Ph: {selectedCustomer.phone || "—"} • GSTIN: {selectedCustomer.gstin || "Unregistered"}
                </div>
              )}
            </div>

            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-[#667085] mb-1">Quotation Date</label>
                <input type="date" value={quotationDate} onChange={(e) => setQuotationDate(e.target.value)} className="h-8 w-full rounded-lg border border-[#EAECF0] bg-white px-2.5" />
              </div>
              <div>
                <label className="block font-semibold text-[#667085] mb-1">Valid Until</label>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="h-8 w-full rounded-lg border border-[#EAECF0] bg-white px-2.5" />
              </div>
              <div>
                <label className="block font-semibold text-[#667085] mb-1">Tax Supply Type</label>
                <select
                  value={isInterstate ? "inter" : "intra"}
                  onChange={(e) => setIsInterstate(e.target.value === "inter")}
                  className="h-8 w-full rounded-lg border border-[#EAECF0] bg-white px-2.5"
                >
                  <option value="intra">Intra-State (CGST + SGST)</option>
                  <option value="inter">Inter-State (IGST)</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-3 flex items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 font-medium text-[#172033]">
                  <input type="checkbox" checked={roundOffEnabled} onChange={(e) => setRoundOffEnabled(e.target.checked)} />
                  Auto Round-off Grand Total
                </label>
              </div>
            </div>
          </div>

          {quickCustOpen && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 flex flex-wrap items-end gap-2">
              <input type="text" value={quickCustName} onChange={(e) => setQuickCustName(e.target.value)} placeholder="New Customer Name *" className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 w-48" />
              <input type="text" value={quickCustPhone} onChange={(e) => setQuickCustPhone(e.target.value)} placeholder="Mobile" className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 w-36" />
              <input type="text" value={quickCustGstin} onChange={(e) => setQuickCustGstin(e.target.value)} placeholder="GSTIN (optional)" className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 w-40 uppercase" />
              <CustomButton type="button" size="sm" onClick={() => void handleQuickCreateCustomer()}>Save &amp; Select</CustomButton>
            </div>
          )}

          {/* Product Search Picker */}
          <div className="rounded-xl border border-[#EAECF0] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search product by name, SKU, barcode..."
                  className="h-8 w-full rounded-lg border border-[#EAECF0] pl-8 pr-3"
                />
              </div>
              <button
                type="button"
                onClick={addCustomLine}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Plus className="h-3.5 w-3.5" /> Add Custom Item
              </button>
            </div>

            {productResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
                {productResults.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addCatalogProduct(p)}
                    className="rounded-lg border border-[#EAECF0] bg-[#F7F8FA] px-2.5 py-1 text-[11px] hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer text-left"
                  >
                    <span className="font-semibold text-[#172033]">{p.name}</span>{" "}
                    <span className="text-[#667085]">
                      • ₹{p.sale_price}/{p.unit} • Stock: {p.stock_qty} • GST {p.gst_rate}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Dynamic Items Table */}
          <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
            <table className="w-full text-[11px]">
              <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#EAECF0]">
                <tr>
                  <th className="px-2 py-2 text-left">Item</th>
                  <th className="px-2 py-2 text-right w-20">Qty</th>
                  <th className="px-2 py-2 text-left w-16">Unit</th>
                  <th className="px-2 py-2 text-right w-24">Rate (₹)</th>
                  <th className="px-2 py-2 text-right w-28">Discount</th>
                  <th className="px-2 py-2 text-right w-20">GST %</th>
                  <th className="px-2 py-2 text-center w-14">Incl?</th>
                  <th className="px-2 py-2 text-right w-24">Line Total</th>
                  <th className="px-2 py-2 text-right w-20">Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {lines.map((l, idx) => (
                  <tr key={l.key}>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        required
                        value={l.productName}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, productName: e.target.value } : x))
                          )
                        }
                        placeholder="Item name"
                        className="h-7 w-full rounded border border-[#EAECF0] px-2"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={l.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x))
                          )
                        }
                        className="h-7 w-full rounded border border-[#EAECF0] px-1.5 text-right"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={l.unit}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x))
                          )
                        }
                        className="h-7 w-full rounded border border-[#EAECF0] px-1.5"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={l.unitPrice}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x))
                          )
                        }
                        className="h-7 w-full rounded border border-[#EAECF0] px-1.5 text-right"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex gap-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={l.discountValue}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, discountValue: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="h-7 w-16 rounded border border-[#EAECF0] px-1 text-right"
                        />
                        <select
                          value={l.discountType}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, discountType: e.target.value as "fixed" | "percent" }
                                  : x
                              )
                            )
                          }
                          className="h-7 rounded border border-[#EAECF0] bg-white px-1"
                        >
                          <option value="fixed">₹</option>
                          <option value="percent">%</option>
                        </select>
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min="0"
                        max="28"
                        value={l.gstRate}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, gstRate: Number(e.target.value) } : x))
                          )
                        }
                        className="h-7 w-full rounded border border-[#EAECF0] px-1.5 text-right"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={l.taxInclusive}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, taxInclusive: e.target.checked } : x
                            )
                          )
                        }
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold">
                      ₹{(calc.lines[idx]?.lineTotal ?? 0).toFixed(2)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <div className="inline-flex gap-0.5">
                        <button type="button" onClick={() => moveLine(idx, -1)} className="p-1 text-slate-400 hover:text-slate-700"><ArrowUp className="h-3 w-3" /></button>
                        <button type="button" onClick={() => moveLine(idx, 1)} className="p-1 text-slate-400 hover:text-slate-700"><ArrowDown className="h-3 w-3" /></button>
                        <button type="button" onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))} className="p-1 text-rose-500 hover:text-rose-700"><XCircle className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals, Amount in Words & Terms */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-7 space-y-2">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5 text-[11px]">
                <strong className="text-indigo-900">Amount in Words:</strong>{" "}
                <span className="text-slate-700">{numberToIndianWords(calc.totalAmount)}</span>
              </div>
              <div>
                <label className="block font-semibold text-[#667085] mb-1">Terms &amp; Conditions</label>
                <textarea rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} className="w-full rounded-xl border border-[#EAECF0] p-2" />
              </div>
              <div>
                <label className="block font-semibold text-[#667085] mb-1">Internal / Customer Notes</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="h-8 w-full rounded-xl border border-[#EAECF0] px-2.5" />
              </div>
            </div>
            <div className="md:col-span-5 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span>Invoice Discount</span>
                <div className="flex gap-1">
                  <input type="number" min="0" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="h-7 w-20 rounded border border-[#EAECF0] bg-white px-2 text-right" />
                  <select value={discountType} onChange={(e) => setDiscountType(e.target.value as "fixed" | "percent")} className="h-7 rounded border border-[#EAECF0] bg-white px-1">
                    <option value="fixed">₹</option>
                    <option value="percent">%</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span>Shipping / Freight</span>
                <input type="number" min="0" value={shippingCharges} onChange={(e) => setShippingCharges(e.target.value)} className="h-7 w-24 rounded border border-[#EAECF0] bg-white px-2 text-right" />
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200"><span>Subtotal</span><span>₹{calc.subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Taxable</span><span>₹{calc.taxableTotal.toFixed(2)}</span></div>
              {!isInterstate ? (
                <>
                  <div className="flex justify-between"><span>CGST</span><span>₹{calc.cgstAmount.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>SGST</span><span>₹{calc.sgstAmount.toFixed(2)}</span></div>
                </>
              ) : (
                <div className="flex justify-between"><span>IGST</span><span>₹{calc.igstAmount.toFixed(2)}</span></div>
              )}
              <div className="flex justify-between"><span>Round Off</span><span>₹{calc.roundOff.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-[#172033]">
                <span>Grand Total</span>
                <span>₹{calc.totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <CustomButton type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</CustomButton>
            <CustomButton type="submit">{editingId ? "Update Quotation" : "Save Quotation"}</CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* Preview Modal */}
      <CustomModal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData ? `Quotation ${previewData.quotation.quotation_no}` : "Quotation Preview"}
        maxWidthClass="max-w-3xl"
      >
        {previewData && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAECF0] pb-3">
              <div>
                <div className="font-bold text-sm text-[#172033]">{previewData.quotation.customer_name}</div>
                <div className="text-[#667085]">
                  Date: {previewData.quotation.quotation_date} • Valid Until: {previewData.quotation.valid_until || "—"}
                </div>
              </div>
              <div className="flex gap-2">
                <CustomButton size="sm" variant="secondary" onClick={() => printQuotationIsolated(previewData)}>
                  <Printer className="h-3.5 w-3.5" /> Print
                </CustomButton>
                <CustomButton size="sm" onClick={() => downloadQuotationPdf(previewData)}>
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </CustomButton>
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
              <table className="w-full">
                <thead className="bg-[#F7F8FA]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Disc</th>
                    <th className="px-3 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {previewData.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium">{it.product_name}</td>
                      <td className="px-3 py-2 text-right">{it.quantity} {it.unit}</td>
                      <td className="px-3 py-2 text-right">₹{Number(it.unit_price).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">₹{Number(it.discount_amount).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">{it.gst_rate}%</td>
                      <td className="px-3 py-2 text-right font-bold">₹{Number(it.line_total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center rounded-xl bg-[#F7F8FA] p-3">
              <span className="text-[#475467]">{previewData.quotation.amount_in_words}</span>
              <span className="text-base font-bold text-[#172033]">
                ₹{Number(previewData.quotation.total_amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        )}
      </CustomModal>

      <QuotationWhatsAppModal
        open={Boolean(whatsappTarget)}
        onClose={() => setWhatsappTarget(null)}
        businessName={businessName}
        quotation={whatsappTarget}
      />

      <ConfirmDialog
        open={Boolean(convertTarget)}
        title="Convert Quotation to Sales Invoice?"
        message={`This will revalidate stock & post a confirmed sales invoice for ${String(convertTarget?.quotation_no || "")}, updating inventory & double-entry ledgers.`}
        confirmLabel="Convert & Post Invoice"
        onClose={() => setConvertTarget(null)}
        onConfirm={async () => {
          if (!convertTarget) return;
          const res = await fetch("/api/quotations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "convert", quotationId: convertTarget.id, paymentMethod: "credit" }),
          });
          const json = await res.json();
          if (!res.ok) {
            showToast(json.error || "Conversion failed", "error");
            setConvertTarget(null);
            return;
          }
          showToast(`Converted to Invoice ${json.invoice?.invoiceNo || ""}!`, "success");
          setConvertTarget(null);
          notifyDataChanged("quotation_converted");
          void loadQuotations();
          if (json.invoice?.invoiceId) onConverted?.(json.invoice.invoiceId);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Quotation?"
        message={`Delete ${String(deleteTarget?.quotation_no || "")}? This cannot be undone.`}
        confirmLabel="Delete Quotation"
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const res = await fetch("/api/quotations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", quotationId: deleteTarget.id }),
          });
          if (res.ok) {
            showToast("Quotation deleted.", "success");
            void loadQuotations();
          } else {
            const json = await res.json().catch(() => ({}));
            showToast(json.error || "Failed to delete", "error");
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
