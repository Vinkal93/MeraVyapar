"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Calendar,
  ChevronDown,
  Clock,
  CreditCard,
  IndianRupee,
  Landmark,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  ScanBarcode,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  User,
  Users,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import { notifyDataChanged, useLiveSync } from "@/components/app/live-sync-provider";
import type { DateRangePreset } from "@/lib/dashboard-service";
import { hasPermission } from "@/lib/permissions";
import { calculateInvoiceTotals, roundMoney } from "@/lib/sales-calc";
import type {
  PaymentMethod,
  SaleProductOption,
  SalesSummary,
} from "@/lib/sales-service";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { ConfirmDialog, CustomModal, useToast } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import { downloadInvoicePdf } from "@/lib/pdf-invoice";
import { QuotationsPanel } from "./quotations-panel";
import { CustomerDetailDrawer } from "@/components/customers/customer-detail-drawer";
import { InvoicePreviewModal } from "./invoice-preview-modal";
import {
  AddCustomerQuickModal,
  AddCustomItemModal,
  PaymentManageModal,
  RecordPaymentModal,
} from "./sales-modals";

interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
}

interface TransactionRow {
  id: string;
  invoice_no: string;
  customer_name: string;
  customer_phone: string | null;
  status: string;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_status: string;
  invoice_date: string;
}

export interface SalesInitialPayload {
  summary: SalesSummary;
  transactions: TransactionRow[];
  products: SaleProductOption[];
  categories: Array<{ name: string; count: number }>;
  customers: CustomerOption[];
  cashBankAccounts?: Array<{
    id: string;
    account_name: string;
    account_kind: "cash" | "bank";
    current_balance: number;
  }>;
  settings: {
    enabledPaymentMethods: string[];
    favoritePaymentMethods?: string[];
    roundOffEnabled: boolean;
    allowNegativeStock: boolean;
    gstEnabled?: boolean;
  };
}

interface CartLine {
  key: string;
  productId: string | null;
  name: string;
  description: string | null;
  sku: string | null;
  hsnCode: string | null;
  unit: string;
  quantity: number;
  unitPrice: number;
  gstRate: number;
  taxInclusive: boolean;
  maxStock: number | null;
  isCustom: boolean;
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

export function SalesClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: SalesInitialPayload;
}) {
  const { showToast } = useToast();
  const role = session.activeBusiness.role;
  const canDiscount = hasPermission(role, "sales:discount");
  const canPriceOverride = hasPermission(role, "sales:price_override");
  const canCancel = hasPermission(role, "sales:cancel");
  const canManagePayments =
    hasPermission(role, "sales:manage_payments") ||
    hasPermission(role, "settings:manage");
  const canCreateProduct =
    hasPermission(role, "inventory:create") ||
    hasPermission(role, "inventory:manage");

  const [data, setData] = useState<SalesInitialPayload>(initialData);
  const [salesSection, setSalesSection] = useState<"billing" | "quotations">("billing");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("thisMonth");
  const [activeCategory, setActiveCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("walkin");
  const [walkinName, setWalkinName] = useState("");
  const [walkinPhone, setWalkinPhone] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  const [paymentAccountId, setPaymentAccountId] = useState<string>("");
  const [amountReceivedInput, setAmountReceivedInput] = useState<string>("");
  const [paymentRef, setPaymentRef] = useState("");
  const [discountType, setDiscountType] = useState<"fixed" | "percent">("percent");
  const [discountValue, setDiscountValue] = useState<string>("0");
  const [shippingCharges, setShippingCharges] = useState<string>("0");
  const [isInterstate, setIsInterstate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [customItemOpen, setCustomItemOpen] = useState(false);
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [managePayOpen, setManagePayOpen] = useState(false);
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");

  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [paymentModalInv, setPaymentModalInv] = useState<TransactionRow | null>(null);
  const [cancelTargetInv, setCancelTargetInv] = useState<TransactionRow | null>(null);
  const [pendingModalOpen, setPendingModalOpen] = useState(false);
  const [morePayOpen, setMorePayOpen] = useState(false);
  const [profileCustomerId, setProfileCustomerId] = useState<string | null>(null);
  const [creditModalOpen, setCreditModalOpen] = useState(false);
  const [creditDueDate, setCreditDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [creditTakenBy, setCreditTakenBy] = useState("");
  const [creditReceiverPhone, setCreditReceiverPhone] = useState("");
  const [creditNotes, setCreditNotes] = useState("");

  const idempotencyRef = useRef<string>("");
  const productSearchRef = useRef<HTMLInputElement>(null);
  const customerSelectRef = useRef<HTMLDivElement>(null);
  const paymentAmountRef = useRef<HTMLInputElement>(null);

  const { syncData, mutateSyncData } = useLiveSync();

  const refreshSalesData = useCallback(
    async (nextRange = datePreset, nextCat = activeCategory, nextQ = searchQuery) => {
      const params = new URLSearchParams({
        range: nextRange,
        category: nextCat,
        q: nextQ,
      });
      const res = await fetch(`/api/sales?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as SalesInitialPayload;
        setData(json);
      }
    },
    [datePreset, activeCategory, searchQuery]
  );

  useEffect(() => {
    if (syncData?.syncedAt) {
      void refreshSalesData();
    }
  }, [syncData?.syncedAt, refreshSalesData]);

  // Debounced product search
  useEffect(() => {
    const t = setTimeout(() => {
      refreshSalesData(datePreset, activeCategory, searchQuery);
    }, 180);
    return () => clearTimeout(t);
  }, [searchQuery, activeCategory, datePreset, refreshSalesData]);

  const billCalc = useMemo(
    () =>
      calculateInvoiceTotals({
        items: cart.map((c) => ({
          quantity: c.quantity,
          unitPrice: c.unitPrice,
          gstRate: data.settings.gstEnabled === false ? 0 : c.gstRate,
          taxInclusive: c.taxInclusive,
        })),
        discountType,
        discountValue: Number(discountValue || 0),
        shippingCharges: Number(shippingCharges || 0),
        isInterstate,
        roundOffEnabled: data.settings.roundOffEnabled,
      }),
    [cart, discountType, discountValue, shippingCharges, isInterstate, data.settings.roundOffEnabled]
  );

  const receivedNum =
    amountReceivedInput.trim() === ""
      ? billCalc.totalAmount
      : Math.max(0, Number(amountReceivedInput) || 0);
  const balanceDue = roundMoney(Math.max(0, billCalc.totalAmount - receivedNum));
  const changeReturn = roundMoney(Math.max(0, receivedNum - billCalc.totalAmount));

  const addProductToCart = useCallback(
    (prod: SaleProductOption) => {
      if (prod.stock_qty <= 0 && !data.settings.allowNegativeStock) {
        showToast(`${prod.name} is out of stock.`, "error");
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((c) => c.productId === prod.id && !c.isCustom);
        if (idx >= 0) {
          const existing = prev[idx];
          const nextQty = existing.quantity + 1;
          if (
            existing.maxStock !== null &&
            nextQty > existing.maxStock &&
            !data.settings.allowNegativeStock
          ) {
            showToast(
              `Only ${existing.maxStock} ${existing.unit} available for ${prod.name}.`,
              "error"
            );
            return prev;
          }
          const copy = [...prev];
          copy[idx] = { ...existing, quantity: nextQty };
          return copy;
        }
        return [
          ...prev,
          {
            key: `prd_${prod.id}`,
            productId: prod.id,
            name: prod.name,
            description: prod.description,
            sku: prod.sku,
            hsnCode: prod.hsn_code,
            unit: prod.unit,
            quantity: 1,
            unitPrice: prod.sale_price,
            gstRate: prod.gst_rate,
            taxInclusive: Boolean(prod.tax_inclusive),
            maxStock: prod.stock_qty,
            isCustom: false,
          },
        ];
      });
      setSearchQuery("");
      setSearchFocused(false);
    },
    [data.settings.allowNegativeStock, showToast]
  );

  function handleBarcodeLookup(code: string) {
    const clean = code.trim().toLowerCase();
    if (!clean) return;
    const match = data.products.find(
      (p) =>
        p.barcode?.toLowerCase() === clean || p.sku.toLowerCase() === clean
    );
    if (!match) {
      showToast(`No active product found for barcode "${code}".`, "error");
      return;
    }
    addProductToCart(match);
    showToast(`Added ${match.name} to bill.`, "success");
    setBarcodeInput("");
  }

  const handleGenerateBill = useCallback(async () => {
    if (cart.length === 0) {
      showToast("Add at least one product to generate a bill.", "error");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    if (!idempotencyRef.current) {
      idempotencyRef.current = `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    try {
      const cust =
        selectedCustomerId !== "walkin"
          ? data.customers.find((c) => c.id === selectedCustomerId)
          : null;

      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.productId,
            name: c.name,
            description: c.description ?? undefined,
            sku: c.sku ?? undefined,
            hsnCode: c.hsnCode ?? undefined,
            unit: c.unit,
            quantity: c.quantity,
            unitPrice: c.unitPrice,
            gstRate: c.gstRate,
            taxInclusive: c.taxInclusive,
            isCustom: c.isCustom,
          })),
          customerId: cust?.id ?? null,
          customerName: cust ? cust.name : walkinName.trim() || "Walk-in Customer",
          customerPhone: cust ? cust.phone : walkinPhone.trim() || undefined,
          customerGstin: cust?.gstin ?? undefined,
          discountType,
          discountValue: Number(discountValue || 0),
          shippingCharges: Number(shippingCharges || 0),
          isInterstate,
          paymentMethod: paymentMethod === "credit" ? "cash" : paymentMethod,
          paymentAccountId: paymentAccountId || undefined,
          amountReceived: receivedNum,
          dueDate:
            paymentMethod === "credit" || receivedNum < billCalc.totalAmount
              ? creditDueDate
              : undefined,
          paymentReference:
            [
              paymentRef.trim(),
              creditTakenBy.trim() ? `Taken by: ${creditTakenBy.trim()}` : "",
              creditReceiverPhone.trim() ? `Ph: ${creditReceiverPhone.trim()}` : "",
              creditNotes.trim(),
            ]
              .filter(Boolean)
              .join(" • ") || undefined,
          idempotencyKey: idempotencyRef.current,
        }),
      });

      const json = (await res.json()) as {
        invoiceId?: string;
        invoiceNo?: string;
        error?: string;
      };
      if (!res.ok || !json.invoiceId) {
        showToast(json.error ?? "Failed to generate bill.", "error");
        return;
      }

      showToast(`Bill ${json.invoiceNo} generated!`, "success");
      const todayIso = new Date().toISOString().slice(0, 10);
      const custNameFinal = cust ? cust.name : walkinName.trim() || "Walk-in Customer";
      const dueAmt = Math.max(0, roundMoney(billCalc.totalAmount - receivedNum));
      const paidFinal = Math.min(billCalc.totalAmount, receivedNum);

      mutateSyncData((prev) => ({
        ...prev,
        sales: [
          {
            id: json.invoiceId!,
            invoice_no: json.invoiceNo || "INV",
            customer_id: cust?.id ?? null,
            customer_name: custNameFinal,
            invoice_date: todayIso,
            subtotal: billCalc.subtotal,
            tax_amount: billCalc.cgstAmount + billCalc.sgstAmount + billCalc.igstAmount,
            discount_amount: billCalc.billDiscountAmount,
            total_amount: billCalc.totalAmount,
            paid_amount: paidFinal,
            balance_due: dueAmt,
            payment_method: paymentMethod === "credit" ? "cash" : paymentMethod,
            payment_status: dueAmt === 0 ? "paid" : paidFinal > 0 ? "partial" : "unpaid",
            status: "confirmed",
            created_at: new Date().toISOString(),
          },
          ...prev.sales,
        ],
        transactions: [
          {
            id: json.invoiceId!,
            category: "sale",
            type: "sale",
            referenceNo: json.invoiceNo || "INV",
            partyOrTitle: custNameFinal,
            date: todayIso,
            amount: billCalc.totalAmount,
            status: dueAmt === 0 ? "paid" : paidFinal > 0 ? "partial" : "unpaid",
            notes: "",
            canDelete: true,
          },
          ...prev.transactions,
        ],
        products: prev.products.map((p) => {
          const soldQty = cart
            .filter((c) => c.productId === p.id)
            .reduce((s, c) => s + c.quantity, 0);
          return soldQty > 0
            ? { ...p, stock_qty: Math.max(0, p.stock_qty - soldQty) }
            : p;
        }),
        customers: cust && dueAmt > 0
          ? prev.customers.map((c) =>
              c.id === cust.id ? { ...c, balance: roundMoney(c.balance + dueAmt) } : c
            )
          : prev.customers,
      }));

      setCart([]);
      setDiscountValue("0");
      setShippingCharges("0");
      setAmountReceivedInput("");
      setPaymentRef("");
      setCreditTakenBy("");
      setCreditReceiverPhone("");
      setCreditNotes("");
      idempotencyRef.current = `sale-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setPreviewInvoiceId(json.invoiceId);
      notifyDataChanged("sale_created");
      refreshSalesData();
    } catch {
      showToast("Network error while generating bill.", "error");
    } finally {
      setSubmitting(false);
    }
  }, [
    cart,
    submitting,
    selectedCustomerId,
    data.customers,
    walkinName,
    walkinPhone,
    discountType,
    discountValue,
    shippingCharges,
    isInterstate,
    paymentMethod,
    receivedNum,
    paymentRef,
    showToast,
    refreshSalesData,
  ]);

  // Contextual keyboard shortcuts F1..F4
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        handleGenerateBill();
      } else if (e.key === "F2") {
        e.preventDefault();
        productSearchRef.current?.focus();
      } else if (e.key === "F3") {
        e.preventDefault();
        customerSelectRef.current?.querySelector("button")?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        paymentAmountRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleGenerateBill]);

  async function handleCancelInvoice() {
    if (!cancelTargetInv) return;
    const res = await fetch(`/api/sales/${cancelTargetInv.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason: "Cancelled by staff" }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      showToast(json.error ?? "Failed to cancel invoice.", "error");
      return;
    }
    showToast(`Invoice ${cancelTargetInv.invoice_no} cancelled and stock reversed.`, "success");
    setCancelTargetInv(null);
    refreshSalesData();
  }

  const totalItemsQty = cart.reduce((sum, c) => sum + c.quantity, 0);

  return (
    <PageContainer>
      {/* Top Heading */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#3478F6] border border-[#DCEAFE]">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Sales
            </h1>
            <p className="text-[13px] text-[#667085]">
              Create bill, manage sales and track transactions
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[#667085]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </span>
          <CustomDropdown
            options={DATE_PRESETS}
            value={datePreset}
            onChange={setDatePreset}
            ariaLabel="Sales date range"
          />
          <Link
            href="/reports"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3.5 text-[12px] font-semibold text-[#172033] hover:bg-[#F7F8FA]"
          >
            <span>View Reports</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Section Switcher: Billing & Invoices vs Quotations */}
      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#EAECF0] bg-white p-1.5 w-fit">
        <button
          type="button"
          onClick={() => setSalesSection("billing")}
          className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            salesSection === "billing"
              ? "bg-[#172033] text-white"
              : "text-[#667085] hover:bg-[#F7F8FA]"
          }`}
        >
          Billing &amp; Invoices
        </button>
        <button
          type="button"
          onClick={() => setSalesSection("quotations")}
          className={`rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            salesSection === "quotations"
              ? "bg-[#172033] text-white"
              : "text-[#667085] hover:bg-[#F7F8FA]"
          }`}
        >
          Quotations &amp; Estimates
        </button>
      </div>

      {salesSection === "quotations" ? (
        <QuotationsPanel
          businessName={session.activeBusiness.name}
          onConverted={() => {
            setSalesSection("billing");
            void refreshSalesData();
          }}
        />
      ) : (
        <>
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Sales"
          value={`₹${data.summary.totalSales.toLocaleString("en-IN")}`}
          changePct={data.summary.salesChangePct}
          tone="blue"
          icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />}
          details={{
            rows: data.transactions
              .filter((t) => t.status === "confirmed")
              .slice(0, 8)
              .map((t) => ({
                label: `${t.invoice_no} • ${t.customer_name}`,
                value: `₹${Number(t.total_amount || 0).toLocaleString("en-IN")}`,
                note: t.invoice_date,
              })),
          }}
        />
        <StatCard
          title="Total Bills"
          value={String(data.summary.totalBills)}
          changePct={data.summary.billsChangePct}
          tone="green"
          icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          details={{
            rows: [
              { label: "Confirmed Bills", value: String(data.transactions.filter((t) => t.status === "confirmed").length) },
              { label: "Paid Bills", value: String(data.transactions.filter((t) => t.payment_status === "paid").length) },
              { label: "Pending / Partial Bills", value: String(data.transactions.filter((t) => Number(t.balance_due || 0) > 0).length) },
            ],
          }}
        />
        <StatCard
          title="Total Customers"
          value={String(data.summary.totalCustomers)}
          changePct={data.summary.customersChangePct}
          tone="purple"
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
          details={{
            rows: data.customers.slice(0, 8).map((c) => ({
              label: c.name,
              value: c.phone || "No phone",
            })),
          }}
        />
        <StatCard
          title="Total Pending (Receivable)"
          value={`₹${roundMoney(
            data.transactions
              .filter((t) => t.status === "confirmed")
              .reduce((sum, t) => sum + Math.max(0, Number(t.balance_due || 0)), 0)
          ).toLocaleString("en-IN")}`}
          tone="orange"
          icon={<IndianRupee className="h-5 w-5" aria-hidden="true" />}
          onClick={() => setPendingModalOpen(true)}
        />
      </div>

      {/* Main Billing Grid: Left 62% (7/12) + Right 38% (5/12) */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Product Search, Categories & Cart */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
            {/* Search + Barcode + Custom Item */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]"
                  aria-hidden="true"
                />
                <input
                  ref={productSearchRef}
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && data.products[0]) {
                      e.preventDefault();
                      addProductToCart(data.products[0]);
                    }
                  }}
                  placeholder="Search product by name, SKU or barcode... (F2)"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-10 pr-3 text-[13px] text-[#172033] focus:border-[#3478F6] focus:bg-white focus:outline-none"
                />

                {/* Search Results Dropdown */}
                {searchFocused && data.products.length > 0 && (
                  <div className="absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-[0_14px_36px_rgba(23,32,51,0.14)]">
                    {data.products.slice(0, 10).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          addProductToCart(p);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#EFF6FF]/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F8FA] text-[#3478F6]">
                            <Package className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#172033]">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-[#667085]">
                              {p.sku} • Stock: {p.stock_qty} {p.unit} • GST {p.gst_rate}%
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[13px] font-bold text-[#172033]">
                          ₹{p.sale_price.toLocaleString("en-IN")}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <CustomButton
                  variant="secondary"
                  onClick={() => setBarcodeModalOpen(true)}
                >
                  <ScanBarcode className="h-4 w-4" aria-hidden="true" />
                  <span>Scan Barcode</span>
                </CustomButton>
                <CustomButton
                  variant="secondary"
                  onClick={() => setCustomItemOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Custom Item</span>
                </CustomButton>
              </div>
            </div>

            {/* Category Pills */}
            <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer ${
                  activeCategory === "all"
                    ? "bg-[#172033] text-white"
                    : "border border-[#EAECF0] bg-white text-[#667085] hover:text-[#172033]"
                }`}
              >
                All
              </button>
              {data.categories.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setActiveCategory(cat.name)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold cursor-pointer ${
                    activeCategory === cat.name
                      ? "bg-[#172033] text-white"
                      : "border border-[#EAECF0] bg-white text-[#667085] hover:text-[#172033]"
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              ))}
            </div>

            {/* Quick Pick Products Strip */}
            {data.products.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {data.products.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductToCart(p)}
                    className="shrink-0 rounded-xl border border-[#EAECF0] bg-[#FAFBFD] px-3 py-2 text-left hover:border-[#3478F6] hover:bg-[#EFF6FF]/40 cursor-pointer"
                  >
                    <p className="text-[12px] font-semibold text-[#172033]">
                      {p.name}
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      ₹{p.sale_price} • {p.stock_qty} {p.unit}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* Cart Items Table */}
            <div className="mt-4">
              {cart.length === 0 ? (
                <EmptyState
                  title="Your bill cart is empty"
                  description="Search a product above, click a quick-pick item, or scan a barcode to start billing."
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                          <th className="py-2.5 pr-2">#</th>
                          <th className="py-2.5 pr-3">Product</th>
                          <th className="py-2.5 pr-3">HSN/SKU</th>
                          <th className="py-2.5 pr-3">Qty</th>
                          <th className="py-2.5 pr-3">Price (₹)</th>
                          <th className="py-2.5 pr-2 text-right">Total (₹)</th>
                          <th className="py-2.5 w-8" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2F4F7] text-[13px]">
                        {cart.map((item, idx) => {
                          const line = billCalc.lines[idx];
                          return (
                            <tr key={item.key}>
                              <td className="py-3 pr-2 text-[#667085]">{idx + 1}</td>
                              <td className="py-3 pr-3">
                                <p className="font-semibold text-[#172033]">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-[#667085]">
                                  {item.isCustom
                                    ? "Custom Item"
                                    : item.description || item.unit}
                                  {data.settings.gstEnabled !== false
                                    ? ` • GST ${item.gstRate}%`
                                    : ""}
                                </p>
                              </td>
                              <td className="py-3 pr-3 text-[12px] text-[#667085]">
                                {item.hsnCode || item.sku || "—"}
                              </td>
                              <td className="py-3 pr-3">
                                <div className="inline-flex items-center rounded-xl border border-[#EAECF0] bg-white">
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    onClick={() =>
                                      setCart((prev) =>
                                        prev.map((c) =>
                                          c.key === item.key
                                            ? { ...c, quantity: Math.max(0.1, roundMoney(c.quantity - 1)) }
                                            : c
                                        )
                                      )
                                    }
                                    className="flex h-8 w-7 items-center justify-center text-[#667085] hover:text-[#172033] cursor-pointer"
                                  >
                                    <Minus className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.01"
                                    value={item.quantity}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      if (!Number.isFinite(val) || val <= 0) return;
                                      if (
                                        item.maxStock !== null &&
                                        val > item.maxStock &&
                                        !data.settings.allowNegativeStock
                                      ) {
                                        showToast(
                                          `Max stock available: ${item.maxStock}`,
                                          "error"
                                        );
                                        return;
                                      }
                                      setCart((prev) =>
                                        prev.map((c) =>
                                          c.key === item.key ? { ...c, quantity: val } : c
                                        )
                                      );
                                    }}
                                    className="h-8 w-11 text-center text-[12px] font-semibold text-[#172033] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    aria-label="Increase quantity"
                                    onClick={() => {
                                      const next = roundMoney(item.quantity + 1);
                                      if (
                                        item.maxStock !== null &&
                                        next > item.maxStock &&
                                        !data.settings.allowNegativeStock
                                      ) {
                                        showToast(
                                          `Max stock available: ${item.maxStock}`,
                                          "error"
                                        );
                                        return;
                                      }
                                      setCart((prev) =>
                                        prev.map((c) =>
                                          c.key === item.key ? { ...c, quantity: next } : c
                                        )
                                      );
                                    }}
                                    className="flex h-8 w-7 items-center justify-center text-[#667085] hover:text-[#172033] cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 pr-3">
                                {canPriceOverride ? (
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={item.unitPrice}
                                    onChange={(e) => {
                                      const p = Number(e.target.value);
                                      if (!Number.isFinite(p) || p < 0) return;
                                      setCart((prev) =>
                                        prev.map((c) =>
                                          c.key === item.key ? { ...c, unitPrice: p } : c
                                        )
                                      );
                                    }}
                                    className="h-8 w-20 rounded-lg border border-[#EAECF0] px-2 text-[12px] font-semibold"
                                  />
                                ) : (
                                  <span className="font-semibold">
                                    ₹{item.unitPrice.toLocaleString("en-IN")}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pr-2 text-right font-bold text-[#172033]">
                                ₹{(line?.lineTotal ?? 0).toLocaleString("en-IN")}
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.name}`}
                                  onClick={() =>
                                    setCart((prev) =>
                                      prev.filter((c) => c.key !== item.key)
                                    )
                                  }
                                  className="text-[#98A2B3] hover:text-[#EF4444] cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAECF0] pt-3">
                    <CustomButton
                      variant="secondary"
                      size="sm"
                      onClick={() => setClearConfirmOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear Cart</span>
                    </CustomButton>

                    <div className="flex items-center gap-4 text-[13px]">
                      <span className="text-[#667085]">
                        Total Items: <strong className="text-[#172033]">{totalItemsQty}</strong>
                      </span>
                      <span className="text-lg font-extrabold text-[#172033]">
                        ₹{billCalc.totalAmount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Recent Bills History */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
            <h2 className="mb-3 text-[15px] font-semibold text-[#172033]">
              Recent Bills ({data.transactions.length})
            </h2>
            {data.transactions.length === 0 ? (
              <EmptyState
                title="No sales bills in this period"
                description="Generated bills will appear here for reprinting, payment collection, or cancellation."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase text-[#667085]">
                      <th className="py-2 pr-3">Invoice</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Balance</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {data.transactions.slice(0, 8).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#172033]">
                          {tx.invoice_no}
                        </td>
                        <td className="py-2.5 pr-3">{tx.customer_name}</td>
                        <td className="py-2.5 pr-3 font-bold">
                          ₹{tx.total_amount.toLocaleString("en-IN")}
                        </td>
                        <td className="py-2.5 pr-3">
                          {tx.balance_due > 0 ? (
                            <span className="font-semibold text-[#EF4444]">
                              ₹{tx.balance_due.toLocaleString("en-IN")}
                            </span>
                          ) : (
                            "₹0"
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <CustomBadge
                            tone={
                              tx.status === "cancelled"
                                ? "red"
                                : tx.payment_status === "paid"
                                  ? "green"
                                  : tx.payment_status === "partially_paid"
                                    ? "orange"
                                    : "neutral"
                            }
                          >
                            {tx.status === "cancelled"
                              ? "Cancelled"
                              : tx.payment_status.replace("_", " ")}
                          </CustomBadge>
                        </td>
                        <td className="py-2.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoiceId(tx.id)}
                            className="font-semibold text-[#3478F6] hover:underline cursor-pointer"
                          >
                            Print
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const r = await fetch(`/api/sales/${tx.id}`);
                              if (r.ok) downloadInvoicePdf(await r.json());
                              else showToast("Failed to generate invoice PDF.", "error");
                            }}
                            className="font-semibold text-indigo-600 hover:underline cursor-pointer"
                          >
                            PDF
                          </button>
                          {tx.balance_due > 0 && tx.status !== "cancelled" && (
                            <button
                              type="button"
                              onClick={() => setPaymentModalInv(tx)}
                              className="font-semibold text-[#10B981] hover:underline cursor-pointer"
                            >
                              Collect
                            </button>
                          )}
                          {canCancel && tx.status !== "cancelled" && (
                            <button
                              type="button"
                              onClick={() => setCancelTargetInv(tx)}
                              className="font-semibold text-[#EF4444] hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Customer Details, Payment Method, Bill Summary */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          {/* Customer Details */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#172033]" aria-hidden="true" />
                <h2 className="text-[15px] font-semibold text-[#172033]">
                  Customer Details
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddCustomerOpen(true)}
                className="text-[12px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
              >
                + Add New
              </button>
            </div>

            <div ref={customerSelectRef}>
              <CustomDropdown
                align="left"
                ariaLabel="Select customer"
                value={selectedCustomerId}
                onChange={setSelectedCustomerId}
                options={[
                  { value: "walkin", label: "Walk-in Customer" },
                  ...data.customers.map((c) => ({
                    value: c.id,
                    label: c.phone ? `${c.name} (${c.phone})` : c.name,
                  })),
                ]}
              />
            </div>

            {selectedCustomerId === "walkin" && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Customer Name (Optional)
                  </label>
                  <input
                    value={walkinName}
                    onChange={(e) => setWalkinName(e.target.value)}
                    placeholder="Enter customer name..."
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Phone Number
                  </label>
                  <input
                    value={walkinPhone}
                    onChange={(e) => setWalkinPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#172033]" aria-hidden="true" />
                <h2 className="text-[15px] font-semibold text-[#172033]">
                  Payment Method
                </h2>
              </div>
              {canManagePayments && (
                <button
                  type="button"
                  onClick={() => setManagePayOpen(true)}
                  className="text-[12px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
                >
                  Manage
                </button>
              )}
            </div>

            {(() => {
              const iconMap: Record<string, typeof Banknote> = {
                cash: Banknote,
                upi: Smartphone,
                card: CreditCard,
                bank_transfer: Landmark,
                credit: Clock,
              };
              const labelMap: Record<string, string> = {
                cash: "Cash",
                upi: "UPI",
                card: "Card",
                bank_transfer: "Bank Transfer",
                credit: "Credit (Udhar)",
              };
              const formatLabel = (id: string) =>
                labelMap[id] ||
                id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

              const enabled = data.settings.enabledPaymentMethods;
              const favList =
                data.settings.favoritePaymentMethods &&
                data.settings.favoritePaymentMethods.length > 0
                  ? enabled.filter((id) =>
                      data.settings.favoritePaymentMethods!.includes(id)
                    )
                  : enabled.slice(0, 5);
              const visibleFavs = favList.length > 0 ? favList : enabled.slice(0, 5);
              const moreList = enabled.filter((id) => !visibleFavs.includes(id));

              const selectMode = (id: string) => {
                setPaymentMethod(id);
                setMorePayOpen(false);
                if (id === "credit") {
                  setAmountReceivedInput("0");
                  setCreditModalOpen(true);
                }
              };

              return (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
                    {visibleFavs.map((id) => {
                      const Icon = iconMap[id] || CreditCard;
                      const active = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => selectMode(id)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? id === "credit"
                                ? "border-[#F59E0B] bg-[#FFF7ED] text-[#B45309]"
                                : "border-[#172033] bg-[#172033] text-white"
                              : "border-[#EAECF0] bg-white text-[#172033] hover:bg-[#F7F8FA]"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="truncate">{formatLabel(id)}</span>
                        </button>
                      );
                    })}
                  </div>

                  {paymentMethod === "credit" && (
                    <div className="flex items-center justify-between rounded-xl border border-[#F59E0B]/40 bg-[#FFF7ED] px-3 py-2 text-[11px] text-[#92400E]">
                      <div className="truncate">
                        <span className="font-semibold">Due: {creditDueDate}</span>
                        {creditTakenBy && <span> • By: {creditTakenBy}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setCreditModalOpen(true)}
                        className="ml-2 shrink-0 font-bold text-[#B45309] underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}

                  {moreList.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMorePayOpen((o) => !o)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[12px] font-semibold transition cursor-pointer ${
                          moreList.includes(paymentMethod)
                            ? "border-[#172033] bg-[#172033] text-white"
                            : "border-[#EAECF0] bg-[#F7F8FA] text-[#475467] hover:bg-[#EAECF0]/60"
                        }`}
                      >
                        <span>
                          {moreList.includes(paymentMethod)
                            ? `Selected: ${formatLabel(paymentMethod)}`
                            : `More Payment Modes (${moreList.length})`}
                        </span>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>

                      {morePayOpen && (
                        <div className="absolute left-0 right-0 z-20 mt-1 rounded-xl border border-[#EAECF0] bg-white p-1.5 shadow-lg">
                          {moreList.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => selectMode(id)}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12px] font-medium cursor-pointer ${
                                paymentMethod === id
                                  ? "bg-[#EFF6FF] font-semibold text-[#3478F6]"
                                  : "text-[#172033] hover:bg-[#F7F8FA]"
                              }`}
                            >
                              <span>{formatLabel(id)}</span>
                              {paymentMethod === id && <span>✓</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                  Amount Received (F4)
                </label>
                <input
                  ref={paymentAmountRef}
                  type="number"
                  step="0.01"
                  min="0"
                  value={amountReceivedInput}
                  onChange={(e) => setAmountReceivedInput(e.target.value)}
                  placeholder={String(billCalc.totalAmount)}
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px] font-semibold"
                />
              </div>
              {paymentMethod !== "cash" && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Reference / UTR
                  </label>
                  <input
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Manual ref ID"
                    className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
                  />
                </div>
              )}
              {(data.cashBankAccounts?.length ?? 0) > 0 && receivedNum > 0 && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">
                    Deposit To Cash / Bank Account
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
            </div>
          </div>

          {/* Bill Summary */}
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#172033]" aria-hidden="true" />
                <h2 className="text-[15px] font-semibold text-[#172033]">
                  Bill Summary
                </h2>
              </div>
              {data.transactions[0] && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(`/api/sales/${data.transactions[0].id}`);
                      if (r.ok) downloadInvoicePdf(await r.json());
                    }}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    <span>Generate PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoiceId(data.transactions[0].id)}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#667085]">Subtotal</span>
                <span className="font-semibold">
                  ₹{billCalc.subtotal.toLocaleString("en-IN")}
                </span>
              </div>

              {canDiscount && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#667085]">Discount</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="h-8 w-16 rounded-lg border border-[#EAECF0] px-2 text-right text-[12px]"
                    />
                    <CustomDropdown
                      value={discountType}
                      onChange={setDiscountType}
                      options={[
                        { value: "percent", label: "%" },
                        { value: "fixed", label: "₹" },
                      ]}
                    />
                    <span className="w-16 text-right text-[12px] font-semibold text-[#10B981]">
                      - ₹{billCalc.billDiscountAmount.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#667085]">Shipping / Other Charges</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={shippingCharges}
                  onChange={(e) => setShippingCharges(e.target.value)}
                  className="h-8 w-24 rounded-lg border border-[#EAECF0] px-2 text-right text-[12px]"
                />
              </div>

              {data.settings.gstEnabled !== false && (
                <div className="flex items-center justify-between text-[12px]">
                  <label className="flex items-center gap-1.5 text-[#667085] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInterstate}
                      onChange={(e) => setIsInterstate(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[#EAECF0]"
                    />
                    <span>Interstate (IGST)</span>
                  </label>
                  <span className="font-medium text-[#172033]">
                    {isInterstate
                      ? `IGST: ₹${billCalc.igstAmount.toLocaleString("en-IN")}`
                      : `CGST ₹${billCalc.cgstAmount} + SGST ₹${billCalc.sgstAmount}`}
                  </span>
                </div>
              )}

              {billCalc.roundOff !== 0 && (
                <div className="flex justify-between text-[12px] text-[#667085]">
                  <span>Round Off</span>
                  <span>
                    {billCalc.roundOff >= 0 ? "+" : ""}₹{billCalc.roundOff}
                  </span>
                </div>
              )}

              <div className="flex justify-between rounded-xl bg-[#F7F8FA] px-3 py-2.5 text-[16px] font-extrabold text-[#172033]">
                <span>Total Amount</span>
                <span>₹{billCalc.totalAmount.toLocaleString("en-IN")}</span>
              </div>

              {balanceDue > 0 && (
                <div className="flex justify-between text-[12px] font-bold text-[#EF4444]">
                  <span>Balance Due</span>
                  <span>₹{balanceDue.toLocaleString("en-IN")}</span>
                </div>
              )}
              {changeReturn > 0 && (
                <div className="flex justify-between text-[12px] font-bold text-[#10B981]">
                  <span>Change to Return</span>
                  <span>₹{changeReturn.toLocaleString("en-IN")}</span>
                </div>
              )}
            </div>

            <CustomButton
              onClick={handleGenerateBill}
              disabled={submitting || cart.length === 0}
              className="w-full h-11 text-[14px]"
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting ? "Generating Bill..." : "Generate Bill (F1) →"}
              </span>
            </CustomButton>
          </div>
        </div>
      </div>

      {/* Modals */}
      <CustomModal
        open={barcodeModalOpen}
        onClose={() => setBarcodeModalOpen(false)}
        title="Scan Barcode"
        subtitle="Use a USB/Bluetooth barcode scanner or enter SKU/barcode manually"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleBarcodeLookup(barcodeInput);
          }}
          className="space-y-3"
        >
          <input
            autoFocus
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            placeholder="Scan or type barcode / SKU and press Enter..."
            className="h-11 w-full rounded-xl border border-[#EAECF0] px-3.5 text-[13px]"
          />
          <div className="flex justify-end gap-2">
            <CustomButton
              type="button"
              variant="secondary"
              onClick={() => setBarcodeModalOpen(false)}
            >
              Close
            </CustomButton>
            <CustomButton type="submit">Add to Bill</CustomButton>
          </div>
        </form>
      </CustomModal>

      <AddCustomItemModal
        open={customItemOpen}
        canSaveToInventory={canCreateProduct}
        onClose={() => setCustomItemOpen(false)}
        onAdd={(item) =>
          setCart((prev) => [
            ...prev,
            {
              key: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              productId: item.productId ?? null,
              name: item.name,
              description: item.description ?? null,
              sku: "CUSTOM",
              hsnCode: item.hsnCode ?? null,
              unit: item.unit,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              gstRate: item.gstRate,
              taxInclusive: false,
              maxStock: null,
              isCustom: item.isCustom,
            },
          ])
        }
      />

      <AddCustomerQuickModal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        onCreated={(c) => {
          setData((prev) => ({ ...prev, customers: [...prev.customers, c] }));
          setSelectedCustomerId(c.id);
        }}
      />

      <PaymentManageModal
        key={`pm-${data.settings.enabledPaymentMethods.join(",")}-${(data.settings.favoritePaymentMethods ?? []).join(",")}`}
        open={managePayOpen}
        enabledMethods={data.settings.enabledPaymentMethods}
        favoriteMethods={data.settings.favoritePaymentMethods}
        roundOffEnabled={data.settings.roundOffEnabled}
        onClose={() => setManagePayOpen(false)}
        onSaved={() => refreshSalesData()}
      />

      <RecordPaymentModal
        key={`sale-pay-${paymentModalInv?.id ?? "none"}`}
        open={paymentModalInv !== null}
        invoice={paymentModalInv}
        onClose={() => setPaymentModalInv(null)}
        onSaved={() => refreshSalesData()}
      />

      <InvoicePreviewModal
        key={`sale-inv-${previewInvoiceId ?? "none"}`}
        open={previewInvoiceId !== null}
        invoiceId={previewInvoiceId}
        onClose={() => setPreviewInvoiceId(null)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setCart([]);
          setClearConfirmOpen(false);
        }}
        danger
        title="Clear Current Cart"
        message="Are you sure you want to clear all items from this unsaved bill?"
        confirmLabel="Clear Cart"
      />

      <ConfirmDialog
        open={cancelTargetInv !== null}
        onClose={() => setCancelTargetInv(null)}
        onConfirm={handleCancelInvoice}
        danger
        title="Cancel Invoice"
        message={`Cancel invoice ${cancelTargetInv?.invoice_no ?? ""}? This will reverse its stock deductions via a traceable ledger reversal.`}
        confirmLabel="Cancel Invoice"
      />

      {/* Pending Receivable Breakdown Popup (Click Customer Name -> Full Profile) */}
      <CustomModal
        open={pendingModalOpen}
        onClose={() => setPendingModalOpen(false)}
        title="Pending Receivable — Customer Breakdown"
        subtitle="Click any customer name to open their full account, debt, payments & due dates"
      >
        <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1 text-[13px]">
          {(() => {
            const pendingBills = data.transactions.filter(
              (t) => t.status === "confirmed" && Number(t.balance_due || 0) > 0
            );
            if (pendingBills.length === 0) {
              return (
                <p className="py-6 text-center text-[#667085]">
                  No pending receivables! All confirmed bills are fully paid.
                </p>
              );
            }
            return (
              <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold text-[#667085]">
                    <tr>
                      <th className="px-3 py-2">Customer Name</th>
                      <th className="px-3 py-2">Invoice</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">Pending (₹)</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {pendingBills.map((b) => {
                      const matchedCust = data.customers.find(
                        (c) => c.name.toLowerCase() === b.customer_name.toLowerCase()
                      );
                      return (
                        <tr key={b.id} className="hover:bg-[#F9FAFB]">
                          <td className="px-3 py-2.5">
                            {matchedCust ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingModalOpen(false);
                                  setProfileCustomerId(matchedCust.id);
                                }}
                                className="font-semibold text-[#3478F6] hover:underline text-left cursor-pointer"
                              >
                                {b.customer_name}
                              </button>
                            ) : (
                              <span className="font-semibold text-[#172033]">
                                {b.customer_name}
                              </span>
                            )}
                            {b.customer_phone && (
                              <p className="text-[11px] text-[#667085]">{b.customer_phone}</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-[#475467]">
                            {b.invoice_no}
                          </td>
                          <td className="px-3 py-2.5 text-[#667085]">{b.invoice_date}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-[#EF4444]">
                            ₹{Number(b.balance_due || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <CustomButton
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setPendingModalOpen(false);
                                setPaymentModalInv(b);
                              }}
                            >
                              Collect
                            </CustomButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      </CustomModal>

      {/* Credit (Udhar) Details Popup */}
      <CustomModal
        open={creditModalOpen}
        onClose={() => setCreditModalOpen(false)}
        title="Credit (Udhar) Details"
        subtitle="Enter payment due date and who took the goods on credit"
      >
        <div className="space-y-3.5 text-[13px]">
          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Date of Payment (Due Date) *
            </label>
            <input
              type="date"
              required
              value={creditDueDate}
              onChange={(e) => setCreditDueDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Kaun Leke Gaya (Receiver Name)
              </label>
              <input
                type="text"
                value={creditTakenBy}
                onChange={(e) => setCreditTakenBy(e.target.value)}
                placeholder="e.g. Self / Ramesh / Driver"
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#172033] mb-1">
                Receiver Phone
              </label>
              <input
                type="text"
                value={creditReceiverPhone}
                onChange={(e) => setCreditReceiverPhone(e.target.value)}
                placeholder="+91 98..."
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#172033] mb-1">
              Notes / Remarks
            </label>
            <input
              type="text"
              value={creditNotes}
              onChange={(e) => setCreditNotes(e.target.value)}
              placeholder="Optional credit terms or note..."
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton
              type="button"
              variant="secondary"
              onClick={() => setCreditModalOpen(false)}
            >
              Close
            </CustomButton>
            <CustomButton
              type="button"
              onClick={() => setCreditModalOpen(false)}
            >
              Save Credit Details
            </CustomButton>
          </div>
        </div>
      </CustomModal>

      {/* Full Customer Account Drawer */}
      <CustomerDetailDrawer
        key={`sales-cust-${profileCustomerId ?? "none"}`}
        open={profileCustomerId !== null}
        customerId={profileCustomerId}
        initialTab="overview"
        onClose={() => setProfileCustomerId(null)}
        onEdit={() => setProfileCustomerId(null)}
        onRecordPayment={() => {
          const id = profileCustomerId;
          setProfileCustomerId(null);
          const cust = data.customers.find((c) => c.id === id);
          if (cust) {
            const pendingInv = data.transactions.find(
              (t) =>
                t.status === "confirmed" &&
                Number(t.balance_due || 0) > 0 &&
                t.customer_name.toLowerCase() === cust.name.toLowerCase()
            );
            if (pendingInv) setPaymentModalInv(pendingInv);
          }
        }}
      />
        </>
      )}
    </PageContainer>
  );
}
