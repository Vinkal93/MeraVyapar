"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import { notifyDataChanged, useLiveSync } from "@/components/app/live-sync-provider";
import type { DateRangePreset } from "@/lib/dashboard-service";
import { hasPermission } from "@/lib/permissions";
import type {
  PurchaseBillRow,
  PurchaseSummary,
  PurchaseTab,
} from "@/lib/purchase-service";
import { calculateInvoiceTotals, roundMoney } from "@/lib/sales-calc";
import type { PaymentMethod, SaleProductOption } from "@/lib/sales-service";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { ConfirmDialog, useToast } from "@/components/ui/custom-modal";
import { Pagination } from "@/components/ui/pagination";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import {
  AddSupplierQuickModal,
  PurchaseInvoiceModal,
  PurchasePaymentModal,
  PurchaseReturnModal,
} from "./purchase-modals";

interface SupplierOption {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  address: string | null;
  state: string | null;
  balance: number;
}

export interface PurchaseInitialPayload {
  summary: PurchaseSummary;
  items: PurchaseBillRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    paid: number;
    unpaid: number;
    partially_paid: number;
    draft: number;
    returns: number;
  };
  products: SaleProductOption[];
  categories: Array<{ name: string; count: number }>;
  suppliers: SupplierOption[];
  cashBankAccounts?: Array<{
    id: string;
    account_name: string;
    account_kind: "cash" | "bank";
    current_balance: number;
  }>;
}

interface PurchaseCartLine {
  key: string;
  productId: string | null;
  name: string;
  sku: string | null;
  hsnCode: string | null;
  unit: string;
  quantity: number;
  unitRate: number;
  discountAmount: number;
  gstRate: number;
}

const DATE_PRESETS: DropdownOption<DateRangePreset>[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" },
  { value: "last30days", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
];

export function PurchaseClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: PurchaseInitialPayload;
}) {
  const { showToast } = useToast();
  const role = session.activeBusiness.role;
  const canCreate = hasPermission(role, "purchase:create");
  const canEdit = hasPermission(role, "purchase:edit");
  const canDelete = hasPermission(role, "purchase:delete");
  const canReturn = hasPermission(role, "purchase:return");
  const canPay = hasPermission(role, "purchase:manage_payments");

  const [data, setData] = useState<PurchaseInitialPayload>(initialData);
  const [viewMode, setViewMode] = useState<"history" | "entry">("history");
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<PurchaseTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("thisMonth");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Entry form state
  const [entrySearch, setEntrySearch] = useState("");
  const [entryCategory, setEntryCategory] = useState("all");
  const [cart, setCart] = useState<PurchaseCartLine[]>([]);
  const [supplierId, setSupplierId] = useState<string>(
    initialData.suppliers[0]?.id ?? ""
  );
  const [supplierInvNo, setSupplierInvNo] = useState("");
  const [billDate, setBillDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [dueDate, setDueDate] = useState("");
  const [discountType, setDiscountType] = useState<"fixed" | "percent">("fixed");
  const [discountValue, setDiscountValue] = useState("0");
  const [shippingCharges, setShippingCharges] = useState("0");
  const [isInterstate, setIsInterstate] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentAccountId, setPaymentAccountId] = useState<string>("");
  const [amountPaidInput, setAmountPaidInput] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Modals
  const [addSupplierOpen, setAddSupplierOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [payBill, setPayBill] = useState<PurchaseBillRow | null>(null);
  const [returnBillId, setReturnBillId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseBillRow | null>(null);

  const idempotencyRef = useRef<string>("");

  const { syncData, mutateSyncData } = useLiveSync();

  const refreshPurchases = useCallback(async () => {
    const params = new URLSearchParams({
      tab: activeTab,
      q: searchQuery,
      range: datePreset,
      page: String(page),
      pageSize: String(pageSize),
    });
    const res = await fetch(`/api/purchases?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as PurchaseInitialPayload;
      setData(json);
      if (json.items && json.items.length > 0) {
        mutateSyncData((prev) => ({
          ...prev,
          products: json.products.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
            category: p.category,
            sale_price: p.sale_price,
            cost_price: Number((p as unknown as Record<string, unknown>).cost_price ?? p.sale_price ?? 0),
            stock_qty: p.stock_qty,
            gst_rate: p.gst_rate,
            unit: p.unit,
            is_active: 1,
          })),
        }));
      }
    }
  }, [activeTab, searchQuery, datePreset, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refreshPurchases();
    }, 180);
    return () => clearTimeout(t);
  }, [refreshPurchases]);

  useEffect(() => {
    if (syncData?.syncedAt) {
      void refreshPurchases();
    }
  }, [syncData?.syncedAt, refreshPurchases]);

  const billCalc = useMemo(
    () =>
      calculateInvoiceTotals({
        items: cart.map((c) => ({
          quantity: c.quantity,
          unitPrice: c.unitRate,
          discountAmount: c.discountAmount,
          gstRate: c.gstRate,
          taxInclusive: false,
        })),
        discountType,
        discountValue: Number(discountValue || 0),
        shippingCharges: Number(shippingCharges || 0),
        isInterstate,
        roundOffEnabled: true,
      }),
    [cart, discountType, discountValue, shippingCharges, isInterstate]
  );

  const amountPaidNum =
    amountPaidInput.trim() === ""
      ? billCalc.totalAmount
      : Math.max(0, Number(amountPaidInput) || 0);
  const remainingDue = roundMoney(Math.max(0, billCalc.totalAmount - amountPaidNum));

  const filteredEntryProducts = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return data.products.filter((p) => {
      if (entryCategory !== "all" && p.category !== entryCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [data.products, entrySearch, entryCategory]);

  function addProductToPurchase(p: SaleProductOption) {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          key: `pur_prd_${p.id}`,
          productId: p.id,
          name: p.name,
          sku: p.sku,
          hsnCode: p.hsn_code,
          unit: p.unit,
          quantity: 1,
          unitRate: Math.round(p.sale_price * 0.7 * 100) / 100,
          discountAmount: 0,
          gstRate: p.gst_rate,
        },
      ];
    });
  }

  function startNewPurchase() {
    setEditingPurchaseId(null);
    setCart([]);
    setSupplierInvNo("");
    setDiscountValue("0");
    setShippingCharges("0");
    setAmountPaidInput("");
    setPaymentRef("");
    idempotencyRef.current = `pur-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setViewMode("entry");
  }

  async function startEditPurchase(bill: PurchaseBillRow) {
    const res = await fetch(`/api/purchases/${bill.id}`);
    if (!res.ok) return;
    const detail = (await res.json()) as {
      purchase: {
        supplier_id: string | null;
        supplier_invoice_no: string | null;
        bill_date: string;
        paid_amount: number;
      };
      items: Array<{
        product_id: string | null;
        product_name: string;
        sku: string | null;
        hsn_code: string | null;
        unit: string;
        quantity: number;
        unit_rate: number;
        discount_amount: number;
        gst_rate: number;
      }>;
    };
    setEditingPurchaseId(bill.id);
    if (detail.purchase.supplier_id) setSupplierId(detail.purchase.supplier_id);
    setSupplierInvNo(detail.purchase.supplier_invoice_no ?? "");
    setBillDate(detail.purchase.bill_date);
    setAmountPaidInput(String(detail.purchase.paid_amount));
    setCart(
      detail.items.map((it, idx) => ({
        key: `edit_${idx}_${it.product_id ?? it.product_name}`,
        productId: it.product_id,
        name: it.product_name,
        sku: it.sku,
        hsnCode: it.hsn_code,
        unit: it.unit,
        quantity: it.quantity,
        unitRate: it.unit_rate,
        discountAmount: it.discount_amount,
        gstRate: it.gst_rate,
      }))
    );
    setViewMode("entry");
  }

  async function submitPurchase(status: "confirmed" | "draft", printAfter = false) {
    if (!supplierId) {
      showToast("Please select a supplier.", "error");
      return;
    }
    if (cart.length === 0) {
      showToast("Add at least one product.", "error");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    if (!idempotencyRef.current) {
      idempotencyRef.current = `pur-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    try {
      const url = editingPurchaseId
        ? `/api/purchases/${editingPurchaseId}`
        : "/api/purchases";
      const method = editingPurchaseId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          supplierInvoiceNo: supplierInvNo.trim() || undefined,
          billDate,
          dueDate: dueDate || undefined,
          items: cart.map((c) => ({
            productId: c.productId,
            name: c.name,
            sku: c.sku ?? undefined,
            hsnCode: c.hsnCode ?? undefined,
            unit: c.unit,
            quantity: c.quantity,
            unitRate: c.unitRate,
            discountAmount: c.discountAmount,
            gstRate: c.gstRate,
          })),
          discountType,
          discountValue: Number(discountValue || 0),
          shippingCharges: Number(shippingCharges || 0),
          isInterstate,
          paymentMethod,
          paymentAccountId: paymentAccountId || undefined,
          amountPaid: status === "draft" ? 0 : amountPaidNum,
          paymentReference: paymentRef.trim() || undefined,
          status,
          idempotencyKey: editingPurchaseId ? undefined : idempotencyRef.current,
        }),
      });

      const json = (await res.json()) as {
        purchaseId?: string;
        billNo?: string;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error ?? "Failed to save purchase.", "error");
        return;
      }

      showToast(
        status === "draft"
          ? `Draft ${json.billNo} saved.`
          : `Purchase ${json.billNo} saved & stock updated!`,
        "success"
      );
      setViewMode("history");
      setEditingPurchaseId(null);
      if (printAfter && json.purchaseId) {
        setPreviewId(json.purchaseId);
      }
      refreshPurchases();
      notifyDataChanged("purchase_saved");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/purchases/${deleteTarget.id}`, {
      method: "DELETE",
    });
    const json = (await res.json()) as { mode?: string; error?: string };
    if (!res.ok) {
      showToast(json.error ?? "Failed to delete purchase.", "error");
      return;
    }
    showToast(
      json.mode === "deleted"
        ? "Draft purchase deleted."
        : "Purchase cancelled and stock/ledger reversed.",
      "success"
    );
    setDeleteTarget(null);
    refreshPurchases();
  }

  return (
    <PageContainer>
      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#10B981] border border-[#D1FAE5]">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Purchase
            </h1>
            <p className="text-[13px] text-[#667085]">
              Manage purchases, suppliers, stock entries and purchase transactions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-[#667085]" aria-hidden="true" />
          <CustomDropdown
            options={DATE_PRESETS}
            value={datePreset}
            onChange={(p) => {
              setDatePreset(p);
              setPage(1);
            }}
            ariaLabel="Purchase date range"
          />
          <Link
            href="/reports"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3.5 text-[12px] font-semibold text-[#172033] hover:bg-[#F7F8FA]"
          >
            <span>View Reports</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {viewMode === "history" && canCreate && (
            <CustomButton onClick={startNewPurchase}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Purchase</span>
            </CustomButton>
          )}
          {viewMode === "entry" && (
            <CustomButton variant="secondary" onClick={() => setViewMode("history")}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Bills</span>
            </CustomButton>
          )}
        </div>
      </div>

      {/* 4 Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Purchases"
          value={`₹${data.summary.totalPurchases.toLocaleString("en-IN")}`}
          changePct={data.summary.purchasesChangePct}
          tone="blue"
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Total Purchase Bills"
          value={String(data.summary.totalBills)}
          changePct={data.summary.billsChangePct}
          tone="green"
          icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Pending Payments"
          value={`₹${data.summary.pendingPayments.toLocaleString("en-IN")}`}
          subtext="Supplier payable"
          tone="orange"
          icon={<Clock className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Total Suppliers"
          value={String(data.summary.totalSuppliers)}
          subtext="Active vendors"
          tone="purple"
          icon={<Truck className="h-5 w-5" aria-hidden="true" />}
        />
      </div>

      {viewMode === "history" ? (
        <div className="mt-5 space-y-4">
          {/* Tabs + Search */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Purchases", count: data.counts.all },
                  { id: "paid", label: "Paid", count: data.counts.paid },
                  { id: "unpaid", label: "Unpaid", count: data.counts.unpaid },
                  { id: "partially_paid", label: "Partially Paid", count: data.counts.partially_paid },
                  { id: "draft", label: "Draft", count: data.counts.draft },
                  { id: "returns", label: "Purchase Returns", count: data.counts.returns },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer ${
                    activeTab === t.id
                      ? "bg-[#172033] text-white"
                      : "border border-[#EAECF0] bg-white text-[#667085] hover:text-[#172033]"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      activeTab === t.id ? "bg-white/20 text-white" : "bg-[#F7F8FA]"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]"
                aria-hidden="true"
              />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search bill # or supplier..."
                className="h-9 w-full rounded-xl border border-[#EAECF0] bg-white pl-9 pr-3 text-[12px]"
              />
            </div>
          </div>

          {/* Purchase Bills Table */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
            {data.items.length === 0 ? (
              <EmptyState
                title="No purchase bills found"
                description="Click + New Purchase to record a supplier purchase and update stock."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase text-[#667085]">
                        <th className="py-3 pr-3">Bill #</th>
                        <th className="py-3 pr-3">Date</th>
                        <th className="py-3 pr-3">Supplier</th>
                        <th className="py-3 pr-3">Items</th>
                        <th className="py-3 pr-3">Grand Total</th>
                        <th className="py-3 pr-3">Paid</th>
                        <th className="py-3 pr-3">Due</th>
                        <th className="py-3 pr-3">Status</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F4F7]">
                      {data.items.map((bill) => (
                        <tr key={bill.id} className="hover:bg-[#F7F8FA]/70">
                          <td className="py-3 pr-3 font-semibold text-[#172033]">
                            {bill.bill_no}
                            {bill.supplier_invoice_no && (
                              <p className="text-[10px] font-normal text-[#667085]">
                                Sup: {bill.supplier_invoice_no}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-3 text-[#667085]">{bill.bill_date}</td>
                          <td className="py-3 pr-3 font-medium text-[#172033]">
                            {bill.supplier_name}
                          </td>
                          <td className="py-3 pr-3">{bill.item_count}</td>
                          <td className="py-3 pr-3 font-bold text-[#172033]">
                            ₹{bill.total_amount.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3 pr-3">
                            ₹{bill.paid_amount.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3 pr-3 font-semibold text-[#EF4444]">
                            {bill.balance_due > 0
                              ? `₹${bill.balance_due.toLocaleString("en-IN")}`
                              : "₹0"}
                          </td>
                          <td className="py-3 pr-3">
                            <CustomBadge
                              tone={
                                bill.status === "draft"
                                  ? "neutral"
                                  : bill.payment_status === "paid"
                                    ? "green"
                                    : bill.payment_status === "partially_paid"
                                      ? "orange"
                                      : "red"
                              }
                            >
                              {bill.status === "draft"
                                ? "Draft"
                                : bill.payment_status.replace("_", " ")}
                            </CustomBadge>
                          </td>
                          <td className="py-3 text-right">
                            <CustomDropdown
                              ariaLabel={`Actions for ${bill.bill_no}`}
                              value=""
                              options={[
                                { value: "", label: "•••" },
                                { value: "view", label: "View / Print" },
                                ...(canEdit ? [{ value: "edit", label: "Edit Purchase" }] : []),
                                ...(canPay && bill.status === "confirmed" && bill.balance_due > 0
                                  ? [{ value: "pay", label: "Record Payment" }]
                                  : []),
                                ...(canReturn && bill.status === "confirmed"
                                  ? [{ value: "return", label: "Purchase Return" }]
                                  : []),
                                ...(canDelete ? [{ value: "delete", label: "Delete / Reverse" }] : []),
                              ]}
                              onChange={(act) => {
                                if (act === "view") setPreviewId(bill.id);
                                else if (act === "edit") startEditPurchase(bill);
                                else if (act === "pay") setPayBill(bill);
                                else if (act === "return") setReturnBillId(bill.id);
                                else if (act === "delete") setDeleteTarget(bill);
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  page={data.page}
                  pageSize={data.pageSize}
                  total={data.total}
                  itemLabel="bills"
                  onPageChange={setPage}
                  onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                  }}
                />
              </>
            )}
          </div>
        </div>
      ) : (
        /* Two-Column New / Edit Purchase Entry Screen */
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Product Selection & Purchase Items */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]"
                  aria-hidden="true"
                />
                <input
                  value={entrySearch}
                  onChange={(e) => setEntrySearch(e.target.value)}
                  placeholder="Search product by name, SKU or barcode..."
                  className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-9 pr-3 text-[13px]"
                />
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setEntryCategory("all")}
                  className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold cursor-pointer ${
                    entryCategory === "all"
                      ? "bg-[#172033] text-white"
                      : "border border-[#EAECF0] text-[#667085]"
                  }`}
                >
                  All
                </button>
                {data.categories.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setEntryCategory(c.name)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold cursor-pointer ${
                      entryCategory === c.name
                        ? "bg-[#172033] text-white"
                        : "border border-[#EAECF0] text-[#667085]"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {filteredEntryProducts.slice(0, 8).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductToPurchase(p)}
                    className="shrink-0 rounded-xl border border-[#EAECF0] bg-[#FAFBFD] px-3 py-2 text-left hover:border-[#10B981] cursor-pointer"
                  >
                    <p className="text-[12px] font-semibold text-[#172033]">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Stock: {p.stock_qty} {p.unit}
                    </p>
                  </button>
                ))}
              </div>

              {cart.length === 0 ? (
                <EmptyState
                  title="No items in purchase bill"
                  description="Click any product above to add it to this purchase."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase text-[#667085]">
                        <th className="py-2 pr-2">Product</th>
                        <th className="py-2 pr-2">Qty</th>
                        <th className="py-2 pr-2">Rate (₹)</th>
                        <th className="py-2 pr-2">Tax %</th>
                        <th className="py-2 pr-2 text-right">Line Total</th>
                        <th className="py-2 w-8" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F4F7]">
                      {cart.map((item, idx) => (
                        <tr key={item.key}>
                          <td className="py-2.5 pr-2 font-semibold text-[#172033]">
                            {item.name}
                            <p className="text-[10px] font-normal text-[#667085]">
                              {item.sku} • {item.unit}
                            </p>
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => {
                                const q = Number(e.target.value);
                                if (q > 0) {
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      c.key === item.key ? { ...c, quantity: q } : c
                                    )
                                  );
                                }
                              }}
                              className="h-8 w-16 rounded-lg border border-[#EAECF0] px-2 text-center"
                            />
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.unitRate}
                              onChange={(e) => {
                                const r = Number(e.target.value);
                                if (r >= 0) {
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      c.key === item.key ? { ...c, unitRate: r } : c
                                    )
                                  );
                                }
                              }}
                              className="h-8 w-20 rounded-lg border border-[#EAECF0] px-2"
                            />
                          </td>
                          <td className="py-2.5 pr-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={item.gstRate}
                              onChange={(e) => {
                                const g = Number(e.target.value);
                                if (g >= 0) {
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      c.key === item.key ? { ...c, gstRate: g } : c
                                    )
                                  );
                                }
                              }}
                              className="h-8 w-14 rounded-lg border border-[#EAECF0] px-2"
                            />
                          </td>
                          <td className="py-2.5 pr-2 text-right font-bold">
                            ₹{(billCalc.lines[idx]?.lineTotal ?? 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => prev.filter((c) => c.key !== item.key))
                              }
                              className="text-[#98A2B3] hover:text-[#EF4444] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right: Supplier, Payment & Summary */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-4">
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#172033]">
                  Supplier Details
                </h2>
                <button
                  type="button"
                  onClick={() => setAddSupplierOpen(true)}
                  className="text-[12px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
                >
                  + Add New Supplier
                </button>
              </div>

              <CustomDropdown
                align="left"
                value={supplierId}
                onChange={setSupplierId}
                options={
                  data.suppliers.length > 0
                    ? data.suppliers.map((s) => ({
                        value: s.id,
                        label: `${s.name} (Payable: ₹${s.balance})`,
                      }))
                    : [{ value: "", label: "No suppliers — add one first" }]
                }
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Supplier Inv #
                  </label>
                  <input
                    value={supplierInvNo}
                    onChange={(e) => setSupplierInvNo(e.target.value)}
                    placeholder="Optional"
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Purchase Date
                  </label>
                  <input
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-2.5 text-[12px]"
                  />
                </div>
              </div>
            </div>

            {/* Payment & Summary */}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#172033]">
                Payment &amp; Bill Summary
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <CustomDropdown
                  align="left"
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  options={[
                    { value: "cash", label: "Cash" },
                    { value: "upi", label: "UPI" },
                    { value: "card", label: "Card" },
                    { value: "bank_transfer", label: "Bank Transfer" },
                  ]}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountPaidInput}
                  onChange={(e) => setAmountPaidInput(e.target.value)}
                  placeholder={`Paid (₹${billCalc.totalAmount})`}
                  className="h-9 rounded-xl border border-[#EAECF0] px-2.5 text-[12px]"
                />
              </div>

              {paymentMethod !== "cash" && (
                <input
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="UTR / Reference number"
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                />
              )}
              {(data.cashBankAccounts?.length ?? 0) > 0 && amountPaidNum > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#667085]">
                    Pay From Cash / Bank Account
                  </label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#EAECF0] bg-white px-3 text-[12px] font-medium text-[#172033]"
                  >
                    <option value="">
                      Auto ({paymentMethod === "cash" ? "Default Cash Account" : "Primary Bank / Cash"})
                    </option>
                    {data.cashBankAccounts?.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.account_name} ({acc.account_kind.toUpperCase()} • ₹
                        {Math.round(acc.current_balance).toLocaleString("en-IN")})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5 text-[12px] border-t border-[#EAECF0] pt-3">
                <div className="flex justify-between">
                  <span className="text-[#667085]">Subtotal</span>
                  <span>₹{billCalc.subtotal.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Discount</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="h-7 w-14 rounded-lg border border-[#EAECF0] px-1.5 text-right"
                    />
                    <CustomDropdown
                      value={discountType}
                      onChange={setDiscountType}
                      options={[
                        { value: "fixed", label: "₹" },
                        { value: "percent", label: "%" },
                      ]}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Shipping / Charges</span>
                  <input
                    type="number"
                    min="0"
                    value={shippingCharges}
                    onChange={(e) => setShippingCharges(e.target.value)}
                    className="h-7 w-20 rounded-lg border border-[#EAECF0] px-1.5 text-right"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[#667085] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInterstate}
                      onChange={(e) => setIsInterstate(e.target.checked)}
                    />
                    <span>Interstate (IGST)</span>
                  </label>
                  <span>
                    {isInterstate
                      ? `IGST ₹${billCalc.igstAmount}`
                      : `CGST ₹${billCalc.cgstAmount} + SGST ₹${billCalc.sgstAmount}`}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3 py-2 text-[15px] font-extrabold text-[#172033]">
                  <span>Grand Total</span>
                  <span>₹{billCalc.totalAmount.toLocaleString("en-IN")}</span>
                </div>
                {remainingDue > 0 && (
                  <div className="flex justify-between font-bold text-[#EF4444]">
                    <span>Remaining Due (Payable)</span>
                    <span>₹{remainingDue.toLocaleString("en-IN")}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <CustomButton
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => submitPurchase("draft", false)}
                >
                  Save as Draft
                </CustomButton>
                <CustomButton
                  disabled={submitting}
                  onClick={() => submitPurchase("confirmed", false)}
                >
                  {submitting ? "Saving..." : "Save Purchase"}
                </CustomButton>
                <CustomButton
                  className="col-span-2"
                  disabled={submitting}
                  onClick={() => submitPurchase("confirmed", true)}
                >
                  Save &amp; Print
                </CustomButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <AddSupplierQuickModal
        open={addSupplierOpen}
        onClose={() => setAddSupplierOpen(false)}
        onCreated={(s) => {
          setData((prev) => ({ ...prev, suppliers: [...prev.suppliers, s] }));
          setSupplierId(s.id);
        }}
      />

      <PurchaseInvoiceModal
        key={`pur-inv-${previewId ?? "none"}`}
        open={previewId !== null}
        purchaseId={previewId}
        onClose={() => setPreviewId(null)}
      />

      <PurchasePaymentModal
        key={`pur-pay-${payBill?.id ?? "none"}`}
        open={payBill !== null}
        bill={payBill}
        onClose={() => setPayBill(null)}
        onSaved={refreshPurchases}
      />

      <PurchaseReturnModal
        key={`pur-ret-${returnBillId ?? "none"}`}
        open={returnBillId !== null}
        purchaseId={returnBillId}
        onClose={() => setReturnBillId(null)}
        onSaved={refreshPurchases}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        danger
        title="Delete / Reverse Purchase"
        message={`Remove purchase ${deleteTarget?.bill_no ?? ""}? Confirmed bills will reverse stock and supplier ledger entries cleanly.`}
        confirmLabel="Confirm"
      />
    </PageContainer>
  );
}
