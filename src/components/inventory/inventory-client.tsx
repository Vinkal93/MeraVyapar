"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Download,
  MoreHorizontal,
  Package,
  PackageCheck,
  PackageX,
  Plus,
  Search,
  Trash2,
  Trophy,
  Upload,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import type { DateRangePreset } from "@/lib/dashboard-service";
import type {
  InventorySummary,
  ProductRecord,
  StockStatus,
} from "@/lib/inventory-service";
import { hasPermission } from "@/lib/permissions";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { ConfirmDialog, useToast } from "@/components/ui/custom-modal";
import { Pagination } from "@/components/ui/pagination";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageContainer,
} from "@/components/ui/primitives";
import { notifyDataChanged, useLiveSync } from "@/components/app/live-sync-provider";
import { ChartCard, StatCard } from "@/components/ui/stat-card";
import { ImportProductsModal } from "./import-products-modal";
import { InventoryMastersPanel } from "./inventory-masters-panel";
import { ProductDetailDrawer } from "./product-detail-drawer";
import { ProductFormModal } from "./product-form-modal";
import { StockAdjustmentModal } from "./stock-adjustment-modal";

interface AlertItem {
  id: string;
  product_id: string;
  product_name: string;
  alert_type: string;
  quantity: number;
  message: string;
  is_read: number;
  created_at: string;
}

interface TopSellingItem {
  productId: string | null;
  productName: string;
  imageUrl: string | null;
  unit: string;
  netQtySold: number;
  netSales: number;
}

export interface InventoryInitialPayload {
  summary: InventorySummary;
  items: ProductRecord[];
  total: number;
  page: number;
  pageSize: number;
  categories: string[];
  brands: string[];
  alerts: AlertItem[];
  topSelling: TopSellingItem[];
}

const DATE_PRESETS: DropdownOption<DateRangePreset>[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 Days" },
  { value: "last30days", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: "created_at:desc", label: "Recently Created" },
  { value: "updated_at:desc", label: "Recently Updated" },
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "stock_qty:asc", label: "Stock (Low to High)" },
  { value: "stock_qty:desc", label: "Stock (High to Low)" },
  { value: "sale_price:desc", label: "Selling Price (High–Low)" },
  { value: "sale_price:asc", label: "Selling Price (Low–High)" },
];

function formatMoney(amount: number, currency = "INR"): string {
  if (currency === "INR") return `₹${amount.toLocaleString("en-IN")}`;
  return `${currency} ${amount.toLocaleString("en-IN")}`;
}

export function InventoryClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: InventoryInitialPayload;
}) {
  const { showToast } = useToast();
  const role = session.activeBusiness.role;
  const currency = session.activeBusiness.currency || "INR";

  const canCreate =
    hasPermission(role, "inventory:create") ||
    hasPermission(role, "inventory:manage");
  const canUpdate =
    hasPermission(role, "inventory:update") ||
    hasPermission(role, "inventory:manage");
  const canDelete =
    hasPermission(role, "inventory:delete") ||
    hasPermission(role, "inventory:manage");
  const canAdjust =
    hasPermission(role, "inventory:adjust_stock") ||
    hasPermission(role, "inventory:manage");
  const canImport =
    hasPermission(role, "inventory:import") ||
    hasPermission(role, "inventory:manage");
  const canExport =
    hasPermission(role, "inventory:export") ||
    hasPermission(role, "inventory:manage");
  const canViewCost = hasPermission(role, "inventory:view_cost");

  const { syncData, mutateSyncData } = useLiveSync();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const masterTab =
    tabParam === "groups" || tabParam === "categories" || tabParam === "units"
      ? tabParam
      : "items";

  const [data, setData] = useState<InventoryInitialPayload>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"all" | StockStatus>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [sortValue, setSortValue] = useState("created_at:desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [datePreset, setDatePreset] = useState<DateRangePreset>("thisMonth");
  const [customStart, setCustomStart] = useState(() =>
    new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit" | "duplicate">("create");
  const [formProduct, setFormProduct] = useState<ProductRecord | null>(null);

  const [adjustProduct, setAdjustProduct] = useState<ProductRecord | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "history">("overview");
  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      status: activeTab,
      q: debouncedSearch,
      category: categoryFilter,
      brand: brandFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
      range: datePreset,
      startDate: customStart,
      endDate: customEnd,
    });

    try {
      const res = await fetch(`/api/inventory?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load inventory data.");
      const json = (await res.json()) as InventoryInitialPayload;
      setData(json);
      setSelectedIds([]);
      if (json.items && json.items.length > 0) {
        mutateSyncData((prev) => ({
          ...prev,
          products: json.items.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
            category: p.category,
            sale_price: p.sale_price,
            cost_price: p.cost_price,
            stock_qty: p.stock_qty,
            gst_rate: p.gst_rate,
            unit: p.unit,
            is_active: p.is_active,
          })),
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    debouncedSearch,
    categoryFilter,
    brandFilter,
    sortValue,
    page,
    pageSize,
    datePreset,
    customStart,
    customEnd,
  ]);

  const lastSyncedRef = useRef<string | null>(null);

  useEffect(() => {
    if (syncData?.syncedAt && syncData.syncedAt !== lastSyncedRef.current) {
      lastSyncedRef.current = syncData.syncedAt;
      void fetchInventory();
    }
  }, [syncData?.syncedAt, fetchInventory]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      status: activeTab,
      q: debouncedSearch,
      category: categoryFilter,
      brand: brandFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
      range: datePreset,
      startDate: customStart,
      endDate: customEnd,
    });

    fetch(`/api/inventory?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load inventory data.");
        return (await res.json()) as InventoryInitialPayload;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setSelectedIds([]);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load inventory.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    activeTab,
    debouncedSearch,
    categoryFilter,
    brandFilter,
    sortValue,
    page,
    pageSize,
    datePreset,
    customStart,
    customEnd,
  ]);

  function toggleSelectAll() {
    if (selectedIds.length === data.items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(data.items.map((p) => p.id));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/inventory/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { mode?: string; error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Failed to remove product.", "error");
        return;
      }
      showToast(
        json.mode === "archived"
          ? "Product archived (transaction history preserved)."
          : "Product deleted.",
        "success"
      );
      setDeleteTarget(null);
      fetchInventory();
    } finally {
      setDeleting(false);
    }
  }

  async function handleBulkAction(
    action: "delete" | "activate" | "deactivate"
  ) {
    if (selectedIds.length === 0) return;
    const res = await fetch("/api/inventory/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, productIds: selectedIds }),
    });
    const json = (await res.json()) as {
      succeededCount?: number;
      failedCount?: number;
      error?: string;
    };
    if (!res.ok) {
      showToast(json.error ?? "Bulk action failed.", "error");
      return;
    }
    showToast(
      `Updated ${json.succeededCount ?? 0} product(s)${
        json.failedCount ? `, ${json.failedCount} failed` : ""
      }.`,
      json.failedCount ? "info" : "success"
    );
    fetchInventory();
  }

  function handleExport(onlySelected = false) {
    const params = new URLSearchParams({
      status: activeTab,
      q: debouncedSearch,
      category: categoryFilter,
      brand: brandFilter,
    });
    if (onlySelected && selectedIds.length > 0) {
      params.set("ids", selectedIds.join(","));
    }
    const a = document.createElement("a");
    a.href = `/api/inventory/export?${params.toString()}`;
    a.download = "mera-vyapar-inventory.csv";
    a.click();
  }

  async function handleAlertClick(alert: AlertItem) {
    if (alert.is_read === 0) {
      await fetch("/api/inventory/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: alert.id }),
      });
      fetchInventory();
    }
    setDetailTab("history");
    setDetailId(alert.product_id);
  }

  async function markAllAlertsRead() {
    await fetch("/api/inventory/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    fetchInventory();
  }

  const topMaxQty = Math.max(1, ...data.topSelling.map((t) => t.netQtySold));

  return (
    <PageContainer>
      {/* Header Row */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#3478F6] border border-[#DCEAFE]">
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Inventory
            </h1>
            <p className="text-[13px] text-[#667085]">
              Manage your stock, products and inventory details
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-[#667085]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <CustomDropdown
            options={DATE_PRESETS}
            value={datePreset}
            onChange={setDatePreset}
            ariaLabel="Inventory reporting date range"
          />
          {datePreset === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 rounded-xl border border-[#EAECF0] bg-white px-2 text-[12px]"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 rounded-xl border border-[#EAECF0] bg-white px-2 text-[12px]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Tally Inventory Section Switcher (Items / Groups / Units) */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <Link
          href="/inventory"
          className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold ${
            masterTab === "items"
              ? "bg-[#172033] text-white"
              : "border border-[#EAECF0] bg-white text-[#667085]"
          }`}
        >
          Stock Items
        </Link>
        <Link
          href="/inventory?tab=groups"
          className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold ${
            masterTab === "groups"
              ? "bg-[#172033] text-white"
              : "border border-[#EAECF0] bg-white text-[#667085]"
          }`}
        >
          Stock Groups
        </Link>
        <Link
          href="/inventory?tab=categories"
          className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold ${
            masterTab === "categories"
              ? "bg-[#172033] text-white"
              : "border border-[#EAECF0] bg-white text-[#667085]"
          }`}
        >
          Stock Categories
        </Link>
        <Link
          href="/inventory?tab=units"
          className={`rounded-xl px-3.5 py-1.5 text-[12px] font-semibold ${
            masterTab === "units"
              ? "bg-[#172033] text-white"
              : "border border-[#EAECF0] bg-white text-[#667085]"
          }`}
        >
          Units
        </Link>
      </div>

      {masterTab === "groups" || masterTab === "categories" || masterTab === "units" ? (
        <InventoryMastersPanel mode={masterTab} />
      ) : (
        <>
      {/* 8 Inventory Financial & Stock Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Stock Investment"
          value={
            canViewCost
              ? formatMoney(data.summary.totalStockInvestment, currency)
              : "Restricted"
          }
          subtext="Money invested in unsold stock"
          tone="blue"
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Sum of (Available Qty × Weighted Average Purchase Cost)",
            formula: "Total Stock Investment = Σ (Stock Qty × Avg Purchase Cost)",
            rows: [
              {
                label: "Current Stock at Cost",
                value: formatMoney(data.summary.currentStockCostValue, currency),
              },
              {
                label: "Total Available Qty",
                value: `${data.summary.totalAvailableQty.toLocaleString("en-IN")} units`,
              },
            ],
          }}
        />
        <StatCard
          title="Current Stock Value at Cost"
          value={
            canViewCost
              ? formatMoney(data.summary.currentStockCostValue, currency)
              : "Restricted"
          }
          subtext="Weighted avg cost valuation"
          tone="purple"
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Live perpetual inventory valuation across all active SKUs",
            formula: "Available Qty × Weighted Average Cost",
            rows: [
              {
                label: "Active SKUs",
                value: String(data.summary.totalProducts),
              },
              {
                label: "In Stock SKUs",
                value: String(data.summary.inStockItems),
              },
            ],
          }}
        />
        <StatCard
          title="Expected Sales Value"
          value={formatMoney(data.summary.expectedSalesValue, currency)}
          subtext="If all current stock sells"
          tone="purple"
          icon={<Trophy className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Estimated revenue from selling all remaining unsold stock",
            formula: "Expected Sales Value = Σ (Available Qty × Selling Price)",
            rows: [
              {
                label: "Current Stock Cost",
                value: canViewCost
                  ? formatMoney(data.summary.currentStockCostValue, currency)
                  : "Restricted",
              },
              {
                label: "Expected Gross Profit",
                value: canViewCost
                  ? formatMoney(data.summary.expectedGrossProfit, currency)
                  : "Restricted",
              },
            ],
          }}
        />
        <StatCard
          title="Expected Gross Profit"
          value={
            canViewCost
              ? formatMoney(data.summary.expectedGrossProfit, currency)
              : "Restricted"
          }
          subtext="Projected margin on unsold stock"
          tone="green"
          icon={<PackageCheck className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Expected profit once all current stock is sold at selling price",
            formula: "Expected Sales Value − Current Stock Value at Cost",
            rows: [
              {
                label: "Expected Sales Value",
                value: formatMoney(data.summary.expectedSalesValue, currency),
              },
              {
                label: "Less: Stock Cost",
                value: formatMoney(data.summary.currentStockCostValue, currency),
              },
            ],
          }}
        />
        <StatCard
          title="Total Products"
          value={String(data.summary.totalProducts)}
          subtext="Active SKUs"
          tone="blue"
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Active SKUs in products catalog",
            formula: "In Stock + Low Stock + Out of Stock",
            rows: [
              { label: "In Stock Items", value: String(data.summary.inStockItems) },
              { label: "Low Stock Items", value: String(data.summary.lowStockItems) },
              { label: "Out of Stock", value: String(data.summary.outOfStockItems) },
            ],
          }}
        />
        <StatCard
          title="Total Available Quantity"
          value={data.summary.totalAvailableQty.toLocaleString("en-IN")}
          subtext="Total units on hand"
          tone="green"
          icon={<PackageCheck className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Sum of available stock quantities across all active products",
            rows: [
              { label: "In Stock SKUs", value: String(data.summary.inStockItems) },
              { label: "Low Stock SKUs", value: String(data.summary.lowStockItems) },
            ],
          }}
        />
        <StatCard
          title="Low Stock Items"
          value={String(data.summary.lowStockItems)}
          subtext="Needs reorder"
          tone="red"
          icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Products where 0 < stock_qty <= low_stock_threshold",
            rows: [{ label: "Out of Stock (Zero Qty)", value: String(data.summary.outOfStockItems) }],
          }}
        />
        <StatCard
          title="Out of Stock Items"
          value={String(data.summary.outOfStockItems)}
          subtext="Zero available"
          tone="purple"
          icon={<PackageX className="h-5 w-5" aria-hidden="true" />}
          details={{
            source: "Products where stock_qty <= 0",
            rows: [{ label: "Active SKUs", value: String(data.summary.totalProducts) }],
          }}
        />
      </div>

      {/* Filter Tabs + Action Toolbar */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Products", count: data.summary.totalProducts },
              { id: "in_stock", label: "In Stock", count: data.summary.inStockItems },
              { id: "low_stock", label: "Low Stock", count: data.summary.lowStockItems },
              { id: "out_of_stock", label: "Out of Stock", count: data.summary.outOfStockItems },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#172033] text-white shadow-xs"
                    : "border border-[#EAECF0] bg-white text-[#667085] hover:text-[#172033]"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    active ? "bg-white/20 text-white" : "bg-[#F7F8FA] text-[#667085]"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canImport && (
            <CustomButton variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import</span>
            </CustomButton>
          )}
          {canExport && (
            <CustomButton
              variant="secondary"
              onClick={() => handleExport(false)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export</span>
            </CustomButton>
          )}
          {canCreate && (
            <CustomButton
              onClick={() => {
                setFormMode("create");
                setFormProduct(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Product</span>
            </CustomButton>
          )}
        </div>
      </div>

      {/* Main Content Grid: Table (8/9) + Right Panels (4/3) */}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Search, Filters & Product Table */}
        <div className="xl:col-span-9 space-y-3">
          {/* Search & Filter Row */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[#EAECF0] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by product name, SKU, barcode, brand..."
                className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-9 pr-3 text-[12px] text-[#172033] focus:border-[#3478F6] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomDropdown
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={(v) => {
                  setCategoryFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Categories" },
                  ...data.categories.map((c) => ({ value: c, label: c })),
                ]}
              />

              {data.brands.length > 0 && (
                <CustomDropdown
                  ariaLabel="Filter by brand"
                  value={brandFilter}
                  onChange={(v) => {
                    setBrandFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "All Brands" },
                    ...data.brands.map((b) => ({ value: b, label: b })),
                  ]}
                />
              )}

              <CustomDropdown
                ariaLabel="Sort products"
                value={sortValue}
                onChange={(v) => {
                  setSortValue(v);
                  setPage(1);
                }}
                options={SORT_OPTIONS}
              />
            </div>
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCEAFE] bg-[#EFF6FF] px-4 py-2.5 text-[12px]">
              <span className="font-semibold text-[#172033]">
                {selectedIds.length} product(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {canExport && (
                  <CustomButton
                    size="sm"
                    variant="secondary"
                    onClick={() => handleExport(true)}
                  >
                    Bulk Export
                  </CustomButton>
                )}
                {canUpdate && (
                  <>
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleBulkAction("activate")}
                    >
                      Activate
                    </CustomButton>
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleBulkAction("deactivate")}
                    >
                      Deactivate
                    </CustomButton>
                  </>
                )}
                {canDelete && (
                  <CustomButton
                    size="sm"
                    variant="danger"
                    onClick={() => handleBulkAction("delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Archive / Delete</span>
                  </CustomButton>
                )}
              </div>
            </div>
          )}

          {error && <ErrorState message={error} onRetry={fetchInventory} />}

          {loading ? (
            <div className="space-y-2.5 rounded-2xl border border-[#EAECF0] bg-white p-4">
              <LoadingSkeleton className="h-12 w-full" />
              <LoadingSkeleton className="h-12 w-full" />
              <LoadingSkeleton className="h-12 w-full" />
            </div>
          ) : data.items.length === 0 ? (
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-6">
              <EmptyState
                title="No matching products"
                description="Try adjusting your search or filter tabs, or add a new product."
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                      <th className="py-3 pr-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all products on page"
                          checked={
                            data.items.length > 0 &&
                            selectedIds.length === data.items.length
                          }
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-[#D0D5DD]"
                        />
                      </th>
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 pr-4">SKU / Barcode</th>
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Available Qty</th>
                      {canViewCost && <th className="py-3 pr-4">Avg Cost</th>}
                      <th className="py-3 pr-4">Selling Price</th>
                      {canViewCost && <th className="py-3 pr-4">Total Investment</th>}
                      <th className="py-3 pr-4">Expected Sales</th>
                      {canViewCost && <th className="py-3 pr-4">Expected Profit</th>}
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7] text-[13px]">
                    {data.items.map((p) => {
                      const actionOptions: DropdownOption<string>[] = [
                        { value: "view", label: "View Details" },
                        ...(canUpdate ? [{ value: "edit", label: "Edit Product" }] : []),
                        ...(canAdjust ? [{ value: "adjust", label: "Adjust Stock" }] : []),
                        { value: "history", label: "Stock History" },
                        ...(canCreate ? [{ value: "duplicate", label: "Duplicate Product" }] : []),
                        ...(canDelete ? [{ value: "delete", label: "Delete Product" }] : []),
                      ];

                      return (
                        <tr key={p.id} className="hover:bg-[#F7F8FA]/70">
                          <td className="py-3 pr-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${p.name}`}
                              checked={selectedIds.includes(p.id)}
                              onChange={() => toggleSelectOne(p.id)}
                              className="h-4 w-4 rounded border-[#D0D5DD]"
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              {p.image_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.image_url}
                                  alt={p.name}
                                  className="h-9 w-9 rounded-lg object-cover border border-[#EAECF0]"
                                />
                              ) : (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F7F8FA] border border-[#EAECF0] text-[#3478F6]">
                                  <Package className="h-4 w-4" aria-hidden="true" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailTab("overview");
                                    setDetailId(p.id);
                                  }}
                                  className="truncate font-semibold text-[#172033] hover:text-[#3478F6] text-left cursor-pointer"
                                >
                                  {p.name}
                                </button>
                                <p className="truncate text-[11px] text-[#667085]">
                                  {p.description || p.brand || p.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-[12px] text-[#667085]">
                            <p className="font-medium text-[#172033]">{p.sku}</p>
                            {p.barcode && (
                              <p className="text-[11px]">{p.barcode}</p>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <CustomBadge tone="blue">{p.category}</CustomBadge>
                          </td>
                          <td className="py-3 pr-4 font-semibold text-[#172033]">
                            {p.stock_qty}{" "}
                            <span className="text-[11px] font-normal text-[#667085]">
                              {p.unit}
                            </span>
                          </td>
                          {canViewCost && (
                            <td className="py-3 pr-4 text-[#475467]">
                              {formatMoney(Math.round(p.cost_price * 100) / 100, currency)}
                            </td>
                          )}
                          <td className="py-3 pr-4 font-bold text-[#172033]">
                            {formatMoney(p.sale_price, currency)}
                          </td>
                          {canViewCost && (
                            <td className="py-3 pr-4 font-medium text-[#172033]">
                              {formatMoney(
                                Math.round(Math.max(0, p.stock_qty) * p.cost_price * 100) / 100,
                                currency
                              )}
                            </td>
                          )}
                          <td className="py-3 pr-4 font-medium text-[#172033]">
                            {formatMoney(
                              Math.round(Math.max(0, p.stock_qty) * p.sale_price * 100) / 100,
                              currency
                            )}
                          </td>
                          {canViewCost && (
                            <td className="py-3 pr-4 font-semibold text-[#10B981]">
                              {formatMoney(
                                Math.round(
                                  Math.max(0, p.stock_qty) * (p.sale_price - p.cost_price) * 100
                                ) / 100,
                                currency
                              )}
                            </td>
                          )}
                          <td className="py-3 pr-4">
                            <CustomBadge
                              tone={
                                p.stock_status === "in_stock"
                                  ? "green"
                                  : p.stock_status === "low_stock"
                                    ? "orange"
                                    : "red"
                              }
                            >
                              {p.stock_status === "in_stock"
                                ? "In Stock"
                                : p.stock_status === "low_stock"
                                  ? "Low Stock"
                                  : "Out of Stock"}
                            </CustomBadge>
                          </td>
                          <td className="py-3 text-right">
                            <CustomDropdown
                              ariaLabel={`Actions for ${p.name}`}
                              value=""
                              options={[
                                { value: "", label: "•••" },
                                ...actionOptions,
                              ]}
                              onChange={(act) => {
                                if (act === "view") {
                                  setDetailTab("overview");
                                  setDetailId(p.id);
                                } else if (act === "history") {
                                  setDetailTab("history");
                                  setDetailId(p.id);
                                } else if (act === "edit") {
                                  setFormMode("edit");
                                  setFormProduct(p);
                                  setFormOpen(true);
                                } else if (act === "duplicate") {
                                  setFormMode("duplicate");
                                  setFormProduct(p);
                                  setFormOpen(true);
                                } else if (act === "adjust") {
                                  setAdjustProduct(p);
                                } else if (act === "delete") {
                                  setDeleteTarget(p);
                                }
                              }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Product Cards */}
              <div className="space-y-3 md:hidden">
                {data.items.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#EAECF0] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelectOne(p.id)}
                          className="h-4 w-4 rounded border-[#D0D5DD]"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[13px] text-[#172033]">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-[#667085]">
                            {p.sku} • {p.category}
                          </p>
                        </div>
                      </div>
                      <CustomBadge
                        tone={
                          p.stock_status === "in_stock"
                            ? "green"
                            : p.stock_status === "low_stock"
                              ? "orange"
                              : "red"
                        }
                      >
                        {p.stock_status === "in_stock"
                          ? "In Stock"
                          : p.stock_status === "low_stock"
                            ? "Low Stock"
                            : "Out of Stock"}
                      </CustomBadge>
                    </div>

                    <div className="flex items-center justify-between text-[12px]">
                      <span>
                        Stock: <strong>{p.stock_qty} {p.unit}</strong>
                      </span>
                      <span className="font-bold text-[#172033]">
                        {formatMoney(p.sale_price, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <CustomButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setDetailTab("overview");
                          setDetailId(p.id);
                        }}
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Details</span>
                      </CustomButton>
                      {canAdjust && (
                        <CustomButton
                          size="sm"
                          variant="secondary"
                          onClick={() => setAdjustProduct(p)}
                        >
                          Adjust Stock
                        </CustomButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                itemLabel="products"
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>

        {/* Right Side Panels */}
        <div className="xl:col-span-3 space-y-5">
          {/* Stock Alerts */}
          <ChartCard
            title="Stock Alerts"
            icon={<BarChart3 className="h-4 w-4 text-[#172033]" aria-hidden="true" />}
            action={
              data.alerts.some((a) => a.is_read === 0) ? (
                <button
                  type="button"
                  onClick={markAllAlertsRead}
                  className="text-[12px] font-semibold text-[#3478F6] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              ) : (
                <Link
                  href="/reports"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline"
                >
                  <span>View All</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )
            }
          >
            {data.alerts.length === 0 ? (
              <EmptyState
                title="No stock alerts"
                description="Low stock and out-of-stock alerts will appear here."
              />
            ) : (
              <ul className="space-y-2.5">
                {data.alerts.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => handleAlertClick(a)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors hover:bg-[#F7F8FA] cursor-pointer ${
                        a.is_read === 0
                          ? "border-[#E3EEFF] bg-[#EFF6FF]/40"
                          : "border-[#F2F4F7] bg-white"
                      }`}
                    >
                      <span
                        className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                          a.alert_type === "out_of_stock"
                            ? "bg-[#EF4444]"
                            : a.alert_type === "low_stock"
                              ? "bg-[#F59E0B]"
                              : "bg-[#3478F6]"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-[#172033]">
                          {a.product_name}
                        </p>
                        <p className="text-[11px] text-[#667085]">{a.message}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>

          {/* Top Selling Products */}
          <ChartCard
            title="Top Selling Products"
            icon={<Trophy className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />}
            action={
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3478F6] hover:underline"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {data.topSelling.length === 0 ? (
              <EmptyState
                title="No sales in period"
                description="Confirmed sales will rank your top products here."
              />
            ) : (
              <div className="space-y-3">
                {data.topSelling.map((item, idx) => {
                  const pct = Math.max(
                    8,
                    Math.round((item.netQtySold / topMaxQty) * 100)
                  );
                  return (
                    <div key={`${item.productName}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="truncate font-semibold text-[#172033]">
                          {item.productName}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[#667085]">
                          {item.netQtySold} {item.unit} sold
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F2F4F7]">
                        <div
                          className="h-full rounded-full bg-[#3478F6]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>
        </div>
      </div>
        </>
      )}

      {/* Modals & Drawers */}
      <ProductFormModal
        key={`${formMode}-${formProduct?.id ?? "new"}-${formOpen}`}
        open={formOpen}
        mode={formMode}
        product={formProduct}
        onClose={() => setFormOpen(false)}
        onSuccess={() => {
          notifyDataChanged("inventory_saved");
          void fetchInventory();
        }}
      />

      <StockAdjustmentModal
        key={`adj-${adjustProduct?.id ?? "none"}`}
        open={adjustProduct !== null}
        product={adjustProduct}
        onClose={() => setAdjustProduct(null)}
        onSuccess={() => {
          notifyDataChanged("inventory_adjusted");
          void fetchInventory();
        }}
      />

      <ProductDetailDrawer
        key={`det-${detailId ?? "none"}-${detailTab}`}
        open={detailId !== null}
        productId={detailId}
        initialTab={detailTab}
        onClose={() => setDetailId(null)}
      />

      <ImportProductsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSuccess={() => {
          notifyDataChanged("inventory_imported");
          void fetchInventory();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        danger
        title="Delete / Archive Product"
        message={`Are you sure you want to remove "${deleteTarget?.name ?? ""}"? Products with existing sales or stock history will be safely archived instead of permanently deleted.`}
        confirmLabel="Confirm"
      />
    </PageContainer>
  );
}
