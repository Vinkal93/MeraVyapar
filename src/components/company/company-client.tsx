"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Factory,
  IndianRupee,
  PackageCheck,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Store,
  TrendingUp,
  Truck,
  Warehouse,
} from "lucide-react";
import { CustomBadge, CustomButton, EmptyState, PageContainer, PageHeading } from "@/components/ui/primitives";
import { ChartCard, StatCard } from "@/components/ui/stat-card";
import { CustomModal, useToast } from "@/components/ui/custom-modal";

type CompanyTab = "overview" | "branches" | "inventory" | "transfers" | "reports";

interface BranchRow {
  id: string;
  shop_business_id: string;
  shop_name: string;
  shop_code: string;
  shop_type?: string;
  branch_manager?: string;
  phone?: string;
  city?: string;
  state?: string;
  employee_id?: string;
  cred_active?: number;
  warehouse_name?: string;
  status: string;
  today_sales?: number;
  monthly_sales?: number;
}

interface WarehouseRow {
  id: string;
  name: string;
  code: string;
  city?: string;
  state?: string;
  is_primary?: number;
  total_stock?: number;
}

interface CentralInventoryItem {
  id: string;
  name: string;
  sku: string;
  unit?: string;
  cost_price?: number;
  sale_price?: number;
  low_stock_threshold?: number;
  warehouseStock: number;
  shopStock: number;
  consolidatedStock: number;
  warehouseBreakdown: Array<{ warehouseId: string; warehouseName: string; quantity: number }>;
  shopBreakdown: Array<{
    branchId: string;
    shopBusinessId: string;
    shopName: string;
    shopCode: string;
    quantity: number;
  }>;
}

interface TransferItemRow {
  id: string;
  product_id: string;
  product_name: string;
  sku?: string;
  requested_qty: number;
  dispatched_qty: number;
  accepted_qty: number;
  damaged_qty: number;
  rejected_qty: number;
}

interface TransferRow {
  id: string;
  transfer_no: string;
  source_type: string;
  source_id: string;
  destination_type: string;
  destination_id: string;
  transfer_date: string;
  status: string;
  notes?: string;
  items: TransferItemRow[];
}

interface CompanyOverviewData {
  company?: { id: string; name: string; company_code: string | null; currency: string } | null;
  kpis: {
    totalShops: number;
    activeShops: number;
    totalProducts: number;
    consolidatedStockQty: number;
    totalStockValuation: number;
    todaySales: number;
    monthlySales: number;
    totalStockDistributed: number;
    pendingTransfers: number;
    lowStockProducts: number;
  };
  branches: BranchRow[];
  warehouses: WarehouseRow[];
}

function fmtInr(n: number) {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function CompanyClient({
  initialOverview,
  initialInventory,
  initialTransfers,
}: {
  initialOverview: CompanyOverviewData;
  initialInventory: CentralInventoryItem[];
  initialTransfers: TransferRow[];
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<CompanyTab>("overview");
  const [overview, setOverview] = useState<CompanyOverviewData>(initialOverview);
  const [inventory, setInventory] = useState<CentralInventoryItem[]>(initialInventory);
  const [transfers, setTransfers] = useState<TransferRow[]>(initialTransfers);
  const [busy, setBusy] = useState(false);

  // Add Shop Modal state
  const [showAddShop, setShowAddShop] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    companyCode: string;
    shopCode: string;
    employeeId: string;
    password: string;
  } | null>(null);
  const [shopForm, setShopForm] = useState({
    shopName: "",
    shopCode: "",
    shopType: "retail",
    branchManager: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "Maharashtra",
    pincode: "",
    assignedWarehouseId: initialOverview.warehouses[0]?.id || "",
    employeeId: "",
    password: "",
  });

  // Warehouse Stock Adjust Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [stockForm, setStockForm] = useState({
    warehouseId: initialOverview.warehouses[0]?.id || "",
    productId: initialInventory[0]?.id || "",
    quantityChange: "10",
    reason: "Factory production inward",
  });

  // Add Warehouse Modal
  const [showWarehouseModal, setShowWarehouseModal] = useState(false);
  const [whForm, setWhForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "Maharashtra",
    address: "",
  });

  // Breakdown Modal for Central Inventory product
  const [selectedProduct, setSelectedProduct] = useState<CentralInventoryItem | null>(null);

  // New Transfer Modal
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    sourceType: "warehouse" as "warehouse" | "shop",
    sourceId: initialOverview.warehouses[0]?.id || "",
    destinationType: "shop" as "warehouse" | "shop",
    destinationId: initialOverview.branches[0]?.id || "",
    notes: "",
    productId: initialInventory[0]?.id || "",
    quantity: "5",
  });

  // Receive Transfer Modal
  const [receiveTarget, setReceiveTarget] = useState<TransferRow | null>(null);
  const [receiptInputs, setReceiptInputs] = useState<
    Record<string, { acceptedQty: number; damagedQty: number; rejectedQty: number }>
  >({});

  function resolveLocationName(type: string, id: string): string {
    if (type === "warehouse") {
      return overview.warehouses.find((w) => w.id === id)?.name || id;
    }
    return overview.branches.find((b) => b.id === id)?.shop_name || id;
  }

  async function refreshAll() {
    const [coRes, trfRes] = await Promise.all([
      fetch("/api/company"),
      fetch("/api/company/transfers"),
    ]);
    if (coRes.ok) {
      const data = await coRes.json();
      setOverview(data.overview);
      setInventory(data.inventory || []);
    }
    if (trfRes.ok) {
      const data = await trfRes.json();
      setTransfers(data.transfers || []);
    }
  }

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/company/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shopForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to create shop.", "error");
        return;
      }
      setCreatedCreds({
        companyCode: data.branch.companyCode,
        shopCode: data.branch.shopCode,
        employeeId: data.branch.employeeId,
        password: shopForm.password,
      });
      setShowAddShop(false);
      setShopForm({
        shopName: "",
        shopCode: "",
        shopType: "retail",
        branchManager: "",
        phone: "",
        email: "",
        address: "",
        city: "",
        state: "Maharashtra",
        pincode: "",
        assignedWarehouseId: overview.warehouses[0]?.id || "",
        employeeId: "",
        password: "",
      });
      showToast("Branch shop created with login credentials!", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBranch(branchId: string, active: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/company/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId, active }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to update branch status.", "error");
        return;
      }
      showToast(active ? "Branch access activated" : "Branch access revoked", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateWarehouse(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_warehouse", ...whForm }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to create warehouse.", "error");
        return;
      }
      setShowWarehouseModal(false);
      setWhForm({ name: "", code: "", city: "", state: "Maharashtra", address: "" });
      showToast("Warehouse created successfully!", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleAdjustWarehouseStock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/company", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: stockForm.warehouseId,
          productId: stockForm.productId,
          quantityChange: Number(stockForm.quantityChange),
          reason: stockForm.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to adjust warehouse stock.", "error");
        return;
      }
      setShowStockModal(false);
      showToast("Warehouse stock updated!", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTransfer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/company/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: transferForm.sourceType,
          sourceId: transferForm.sourceId,
          destinationType: transferForm.destinationType,
          destinationId: transferForm.destinationId,
          notes: transferForm.notes,
          items: [
            {
              productId: transferForm.productId,
              quantity: Number(transferForm.quantity),
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to create stock transfer.", "error");
        return;
      }
      setShowTransferModal(false);
      showToast("Stock transfer created (Pending Approval).", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  async function handleDispatch(transferId: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/company/transfers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "dispatch", transferId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Dispatch failed.", "error");
        return;
      }
      showToast("Transfer approved & dispatched (In Transit)!", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  function openReceiveModal(trf: TransferRow) {
    const initial: Record<string, { acceptedQty: number; damagedQty: number; rejectedQty: number }> =
      {};
    for (const item of trf.items) {
      initial[item.id] = {
        acceptedQty: Number(item.dispatched_qty || item.requested_qty || 0),
        damagedQty: 0,
        rejectedQty: 0,
      };
    }
    setReceiptInputs(initial);
    setReceiveTarget(trf);
  }

  async function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!receiveTarget) return;
    setBusy(true);
    try {
      const receipts = receiveTarget.items.map((item) => ({
        transferItemId: item.id,
        acceptedQty: Number(receiptInputs[item.id]?.acceptedQty ?? 0),
        damagedQty: Number(receiptInputs[item.id]?.damagedQty ?? 0),
        rejectedQty: Number(receiptInputs[item.id]?.rejectedQty ?? 0),
      }));
      const res = await fetch("/api/company/transfers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "receive",
          transferId: receiveTarget.id,
          receipts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to record receipt.", "error");
        return;
      }
      setReceiveTarget(null);
      showToast("Goods received & inventory reconciled!", "success");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  function exportReportCsv(
    filename: string,
    headers: string[],
    rows: Array<Array<string | number>>
  ) {
    const csv = [
      headers.join(","),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const kpis = overview.kpis;
  const companyCode = overview.company?.company_code || "Not Assigned";

  const tabs: Array<{
    id: CompanyTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Company Overview", icon: Building2 },
    { id: "branches", label: "Shops & Branches", icon: Store },
    { id: "inventory", label: "Central Inventory", icon: Boxes },
    { id: "transfers", label: "Stock Transfers", icon: ArrowRightLeft },
    { id: "reports", label: "Company Reports", icon: ClipboardList },
  ];

  const inputCls =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white";
  const labelCls =
    "mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400";

  return (
    <PageContainer>
      <PageHeading
        title="Merchant Admin — Company & Multi-Shop"
        subtitle={`${overview.company?.name || "Company"} • Company ID: ${companyCode}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CustomButton variant="secondary" onClick={() => setShowStockModal(true)}>
              <Warehouse className="h-4 w-4" />
              Add Warehouse Stock
            </CustomButton>
            <CustomButton variant="secondary" onClick={() => setShowTransferModal(true)}>
              <Truck className="h-4 w-4" />
              Transfer Stock
            </CustomButton>
            <CustomButton onClick={() => setShowAddShop(true)}>
              <Plus className="h-4 w-4" />
              Add New Shop
            </CustomButton>
          </div>
        }
      />

      {createdCreds && (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold">New Branch Credentials Issued</p>
              <p className="mt-1 text-xs">
                Share these credentials with your branch manager for{" "}
                <strong>Shop Login → Login with Company Account</strong>:
              </p>
              <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs">
                <span className="rounded bg-white px-2 py-1 dark:bg-slate-900">
                  Company Code: {createdCreds.companyCode}
                </span>
                <span className="rounded bg-white px-2 py-1 dark:bg-slate-900">
                  Shop Code: {createdCreds.shopCode}
                </span>
                <span className="rounded bg-white px-2 py-1 dark:bg-slate-900">
                  Employee ID: {createdCreds.employeeId}
                </span>
                <span className="rounded bg-white px-2 py-1 dark:bg-slate-900">
                  Password: {createdCreds.password}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedCreds(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-slate-900 text-white shadow-sm dark:bg-indigo-600"
                  : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              title="Total Shops"
              value={String(kpis.totalShops)}
              subtext="Registered branches"
              tone="blue"
              icon={<Store className="h-5 w-5" />}
              details={{
                source: "company_branches",
                formula: "Count of all branch shops linked to this company",
                rows: overview.branches.map((b) => ({
                  label: `${b.shop_name} (${b.shop_code})`,
                  value: b.status,
                })),
              }}
            />
            <StatCard
              title="Active Shops"
              value={String(kpis.activeShops)}
              subtext="Enabled terminals"
              tone="green"
              icon={<ShieldCheck className="h-5 w-5" />}
              details={{
                source: "company_branches (status = active)",
                formula: "Branches currently authorized to sign in and bill",
                rows: overview.branches
                  .filter((b) => b.status === "active")
                  .map((b) => ({ label: b.shop_name, value: b.employee_id || "Active" })),
              }}
            />
            <StatCard
              title="Total Products"
              value={String(kpis.totalProducts)}
              subtext="Central catalog SKUs"
              tone="purple"
              icon={<Boxes className="h-5 w-5" />}
              details={{
                source: "Central Product Catalog",
                formula: "Active SKUs managed by Merchant Admin",
                rows: inventory.slice(0, 6).map((p) => ({
                  label: p.name,
                  value: `${p.consolidatedStock} ${p.unit || "pcs"}`,
                })),
              }}
            />
            <StatCard
              title="Consolidated Stock"
              value={kpis.consolidatedStockQty.toLocaleString("en-IN")}
              subtext="Warehouse + all shops"
              tone="blue"
              icon={<Factory className="h-5 w-5" />}
              details={{
                source: "warehouse_stock + branch products",
                formula: "Warehouse Stock + Sum(Shop Stock) (excludes In-Transit)",
                rows: inventory.slice(0, 6).map((p) => ({
                  label: p.name,
                  value: `WH ${p.warehouseStock} + Shops ${p.shopStock}`,
                })),
              }}
            />
            <StatCard
              title="Stock Valuation"
              value={fmtInr(kpis.totalStockValuation)}
              subtext="At cost price"
              tone="green"
              icon={<IndianRupee className="h-5 w-5" />}
              details={{
                source: "Central Inventory Valuation",
                formula: "Sum(Consolidated Qty × Cost Price)",
                rows: inventory.slice(0, 6).map((p) => ({
                  label: p.name,
                  value: fmtInr(p.consolidatedStock * Number(p.cost_price || 0)),
                })),
              }}
            />
            <StatCard
              title="Today's Sales"
              value={fmtInr(kpis.todaySales)}
              subtext="Across all branches"
              tone="purple"
              icon={<TrendingUp className="h-5 w-5" />}
              details={{
                source: "Branch Sales Invoices (Today)",
                formula: "Sum of completed branch sales today",
                rows: overview.branches.map((b) => ({
                  label: b.shop_name,
                  value: fmtInr(Number(b.today_sales || 0)),
                })),
              }}
            />
            <StatCard
              title="Monthly Sales"
              value={fmtInr(kpis.monthlySales)}
              subtext="Current month total"
              tone="blue"
              icon={<IndianRupee className="h-5 w-5" />}
              details={{
                source: "Branch Sales Invoices (This Month)",
                formula: "Sum of completed branch sales in current month",
                rows: overview.branches.map((b) => ({
                  label: b.shop_name,
                  value: fmtInr(Number(b.monthly_sales || 0)),
                })),
              }}
            />
            <StatCard
              title="Stock Distributed"
              value={kpis.totalStockDistributed.toLocaleString("en-IN")}
              subtext="Accepted by branches"
              tone="green"
              icon={<PackageCheck className="h-5 w-5" />}
              details={{
                source: "stock_transfer_items",
                formula: "Total accepted_qty across completed/partial transfers",
                rows: transfers.slice(0, 5).map((t) => ({
                  label: `${t.transfer_no} → ${resolveLocationName(t.destination_type, t.destination_id)}`,
                  value: t.status,
                })),
              }}
            />
            <StatCard
              title="Pending Transfers"
              value={String(kpis.pendingTransfers)}
              subtext="Awaiting dispatch / receipt"
              tone="orange"
              icon={<Truck className="h-5 w-5" />}
              details={{
                source: "stock_transfers",
                formula: "Transfers in pending_approval or in_transit state",
                rows: transfers
                  .filter((t) => t.status === "pending_approval" || t.status === "dispatched")
                  .map((t) => ({
                    label: `${t.transfer_no} (${resolveLocationName(t.source_type, t.source_id)} → ${resolveLocationName(t.destination_type, t.destination_id)})`,
                    value: t.status,
                  })),
              }}
            />
            <StatCard
              title="Low Stock Alerts"
              value={String(kpis.lowStockProducts)}
              subtext="SKUs below threshold"
              tone={kpis.lowStockProducts > 0 ? "red" : "green"}
              icon={<AlertTriangle className="h-5 w-5" />}
              details={{
                source: "Consolidated Stock vs Min Threshold",
                formula: "Products where Consolidated Qty <= Min Stock",
                rows: inventory
                  .filter((p) => p.consolidatedStock <= Number(p.low_stock_threshold ?? 5))
                  .map((p) => ({
                    label: p.name,
                    value: `${p.consolidatedStock} / min ${p.low_stock_threshold ?? 5}`,
                  })),
              }}
            />
          </div>

          <ChartCard title="Shop-wise Performance & Stock Comparison">
            {overview.branches.length === 0 ? (
              <EmptyState
                title="No branch shops added yet"
                description="Create your first branch shop to issue credentials and start distributing stock."
                action={
                  <CustomButton size="sm" onClick={() => setShowAddShop(true)}>
                    Add New Shop
                  </CustomButton>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                      <th className="py-2.5 pr-4">Shop</th>
                      <th className="py-2.5 pr-4">Manager</th>
                      <th className="py-2.5 pr-4">Warehouse</th>
                      <th className="py-2.5 pr-4 text-right">Today Sales</th>
                      <th className="py-2.5 pr-4 text-right">Monthly Sales</th>
                      <th className="py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.branches.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                          {b.shop_name}{" "}
                          <span className="ml-1 text-xs text-slate-400">({b.shop_code})</span>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {b.branch_manager || "—"}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {b.warehouse_name || "Main Warehouse"}
                        </td>
                        <td className="py-3 pr-4 text-right font-medium">
                          {fmtInr(Number(b.today_sales || 0))}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold">
                          {fmtInr(Number(b.monthly_sales || 0))}
                        </td>
                        <td className="py-3 text-right">
                          <CustomBadge tone={b.status === "active" ? "green" : "red"}>
                            {b.status}
                          </CustomBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ChartCard>
        </div>
      )}

      {/* TAB 2: SHOPS & BRANCHES */}
      {activeTab === "branches" && (
        <ChartCard
          title="Shops & Branches Directory"
          action={
            <CustomButton size="sm" onClick={() => setShowAddShop(true)}>
              <Plus className="h-4 w-4" />
              Add New Shop
            </CustomButton>
          }
        >
          {overview.branches.length === 0 ? (
            <EmptyState
              title="No branches yet"
              description="Add your retail outlets, showrooms, or franchise branches."
              action={
                <CustomButton size="sm" onClick={() => setShowAddShop(true)}>
                  Create First Shop
                </CustomButton>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                    <th className="py-2.5 pr-4">Shop Name / Code</th>
                    <th className="py-2.5 pr-4">Login IDs</th>
                    <th className="py-2.5 pr-4">Manager / City</th>
                    <th className="py-2.5 pr-4">Warehouse</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Access Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.branches.map((b) => {
                    const isActive = b.status === "active";
                    return (
                      <tr key={b.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {b.shop_name}
                          </div>
                          <div className="text-xs text-slate-400">{b.shop_code}</div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                          <div>Company: {companyCode}</div>
                          <div>Employee: {b.employee_id || "—"}</div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                          <div>{b.branch_manager || "—"}</div>
                          <div className="text-slate-400">{b.city || b.state || "—"}</div>
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                          {b.warehouse_name || "Main Warehouse"}
                        </td>
                        <td className="py-3 pr-4">
                          <CustomBadge tone={isActive ? "green" : "red"}>{b.status}</CustomBadge>
                        </td>
                        <td className="py-3 text-right">
                          <CustomButton
                            size="sm"
                            variant={isActive ? "secondary" : "primary"}
                            disabled={busy}
                            onClick={() => handleToggleBranch(b.id, !isActive)}
                          >
                            {isActive ? (
                              <>
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Revoke Access
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Activate Access
                              </>
                            )}
                          </CustomButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
      )}

      {/* TAB 3: CENTRAL INVENTORY */}
      {activeTab === "inventory" && (
        <div className="space-y-5">
          <ChartCard
            title="Factory & Central Warehouses"
            action={
              <CustomButton size="sm" variant="secondary" onClick={() => setShowWarehouseModal(true)}>
                <Plus className="h-4 w-4" />
                Add Warehouse
              </CustomButton>
            }
          >
            {overview.warehouses.length === 0 ? (
              <EmptyState
                title="No warehouses yet"
                description="Add a factory or regional warehouse to store and dispatch central stock."
                action={
                  <CustomButton size="sm" onClick={() => setShowWarehouseModal(true)}>
                    Add Warehouse
                  </CustomButton>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {overview.warehouses.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#172033]">{w.name}</span>
                      <CustomBadge tone={w.is_primary ? "blue" : "neutral"}>
                        {w.code}
                      </CustomBadge>
                    </div>
                    <p className="mt-1 text-xs text-[#667085]">
                      {[w.city, w.state].filter(Boolean).join(", ") || "Central Location"}
                    </p>
                    <p className="mt-2 text-sm font-bold text-[#172033]">
                      {Number(w.total_stock ?? 0).toLocaleString("en-IN")} units in stock
                    </p>
                  </div>
                ))}
              </div>
            )}
          </ChartCard>

          <ChartCard
            title="Central Inventory & Consolidated Stock"
          action={
            <CustomButton size="sm" onClick={() => setShowStockModal(true)}>
              <Plus className="h-4 w-4" />
              Add Warehouse Stock
            </CustomButton>
          }
        >
          {inventory.length === 0 ? (
            <EmptyState
              title="No products in central catalog"
              description="Add products in the Inventory module under your Company account to manage central stock."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                    <th className="py-2.5 pr-4">Product / SKU</th>
                    <th className="py-2.5 pr-4 text-right">Warehouse</th>
                    <th className="py-2.5 pr-4 text-right">Shops Total</th>
                    <th className="py-2.5 pr-4 text-right">Consolidated</th>
                    <th className="py-2.5 pr-4 text-right">Valuation</th>
                    <th className="py-2.5 text-right">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inventory.map((item) => {
                    const isLow =
                      item.consolidatedStock <= Number(item.low_stock_threshold ?? 5);
                    const valuation =
                      item.consolidatedStock * Number(item.cost_price ?? 0);
                    return (
                      <tr key={item.id}>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {item.name}
                            </span>
                            {isLow && <CustomBadge tone="red">Low</CustomBadge>}
                          </div>
                          <div className="text-xs text-slate-400">{item.sku}</div>
                        </td>
                        <td className="py-3 pr-4 text-right font-medium">{item.warehouseStock}</td>
                        <td className="py-3 pr-4 text-right font-medium">{item.shopStock}</td>
                        <td className="py-3 pr-4 text-right font-bold text-slate-900 dark:text-white">
                          {item.consolidatedStock} {item.unit || "pcs"}
                        </td>
                        <td className="py-3 pr-4 text-right">{fmtInr(valuation)}</td>
                        <td className="py-3 text-right">
                          <CustomButton
                            size="sm"
                            variant="secondary"
                            onClick={() => setSelectedProduct(item)}
                          >
                            View Shops
                          </CustomButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </ChartCard>
        </div>
      )}

      {/* TAB 4: STOCK TRANSFERS */}
      {activeTab === "transfers" && (
        <ChartCard
          title="Stock Transfers & Dispatch Tracking"
          action={
            <CustomButton size="sm" onClick={() => setShowTransferModal(true)}>
              <Plus className="h-4 w-4" />
              New Stock Transfer
            </CustomButton>
          }
        >
          {transfers.length === 0 ? (
            <EmptyState
              title="No stock transfers yet"
              description="Dispatch stock from your Factory Warehouse to any branch shop."
              action={
                <CustomButton size="sm" onClick={() => setShowTransferModal(true)}>
                  Create Transfer
                </CustomButton>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800">
                    <th className="py-2.5 pr-4">Transfer #</th>
                    <th className="py-2.5 pr-4">Route</th>
                    <th className="py-2.5 pr-4">Items</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transfers.map((trf) => (
                    <tr key={trf.id}>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {trf.transfer_no}
                        </div>
                        <div className="text-xs text-slate-400">{trf.transfer_date}</div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span className="font-medium">
                          {resolveLocationName(trf.source_type, trf.source_id)}
                        </span>
                        <span className="mx-1.5 text-slate-400">→</span>
                        <span className="font-medium">
                          {resolveLocationName(trf.destination_type, trf.destination_id)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        {trf.items.map((it) => (
                          <div key={it.id}>
                            {it.product_name}: Req {it.requested_qty}
                            {trf.status !== "pending_approval" &&
                              ` • Acc ${it.accepted_qty}, Dmg ${it.damaged_qty}, Rej ${it.rejected_qty}`}
                          </div>
                        ))}
                      </td>
                      <td className="py-3 pr-4">
                        <CustomBadge
                          tone={
                            trf.status === "received"
                              ? "green"
                              : trf.status === "dispatched"
                              ? "blue"
                              : trf.status === "partially_received"
                              ? "orange"
                              : "neutral"
                          }
                        >
                          {trf.status.replace(/_/g, " ")}
                        </CustomBadge>
                      </td>
                      <td className="py-3 text-right">
                        {trf.status === "pending_approval" && (
                          <CustomButton
                            size="sm"
                            disabled={busy}
                            onClick={() => handleDispatch(trf.id)}
                          >
                            <Truck className="h-3.5 w-3.5" />
                            Approve & Dispatch
                          </CustomButton>
                        )}
                        {trf.status === "dispatched" && (
                          <CustomButton
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => openReceiveModal(trf)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Receive Goods
                          </CustomButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
      )}

      {/* TAB 5: COMPANY REPORTS */}
      {activeTab === "reports" && (
        <div className="grid gap-4 md:grid-cols-3">
          <ChartCard title="Shop-wise Sales Report">
            <p className="mb-4 text-xs text-slate-500">
              Total {overview.branches.length} branches • Monthly Total{" "}
              <strong>{fmtInr(kpis.monthlySales)}</strong>
            </p>
            <CustomButton
              variant="secondary"
              size="sm"
              onClick={() =>
                exportReportCsv(
                  "company-shop-sales.csv",
                  ["Shop Name", "Shop Code", "Manager", "Today Sales", "Monthly Sales", "Status"],
                  overview.branches.map((b) => [
                    b.shop_name,
                    b.shop_code,
                    b.branch_manager || "",
                    Number(b.today_sales || 0),
                    Number(b.monthly_sales || 0),
                    b.status,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </CustomButton>
          </ChartCard>

          <ChartCard title="Consolidated Stock Valuation">
            <p className="mb-4 text-xs text-slate-500">
              {inventory.length} SKUs • Total Value{" "}
              <strong>{fmtInr(kpis.totalStockValuation)}</strong>
            </p>
            <CustomButton
              variant="secondary"
              size="sm"
              onClick={() =>
                exportReportCsv(
                  "consolidated-stock-valuation.csv",
                  ["Product", "SKU", "Warehouse Qty", "Shops Qty", "Consolidated", "Valuation"],
                  inventory.map((i) => [
                    i.name,
                    i.sku,
                    i.warehouseStock,
                    i.shopStock,
                    i.consolidatedStock,
                    i.consolidatedStock * Number(i.cost_price ?? 0),
                  ])
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </CustomButton>
          </ChartCard>

          <ChartCard title="Transfer & Wastage Report">
            <p className="mb-4 text-xs text-slate-500">
              {transfers.length} transfer orders recorded
            </p>
            <CustomButton
              variant="secondary"
              size="sm"
              onClick={() =>
                exportReportCsv(
                  "stock-transfers-report.csv",
                  ["Transfer #", "Date", "Source", "Destination", "Status"],
                  transfers.map((t) => [
                    t.transfer_no,
                    t.transfer_date,
                    resolveLocationName(t.source_type, t.source_id),
                    resolveLocationName(t.destination_type, t.destination_id),
                    t.status,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </CustomButton>
          </ChartCard>
        </div>
      )}

      {/* MODAL: ADD NEW SHOP */}
      <CustomModal
        open={showAddShop}
        onClose={() => setShowAddShop(false)}
        title="Add New Shop / Branch"
      >
        <form onSubmit={handleCreateShop} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Shop Name *</label>
              <input
                required
                className={inputCls}
                value={shopForm.shopName}
                onChange={(e) => setShopForm({ ...shopForm, shopName: e.target.value })}
                placeholder="Pune Central Showroom"
              />
            </div>
            <div>
              <label className={labelCls}>Shop Code (Optional)</label>
              <input
                className={inputCls}
                value={shopForm.shopCode}
                onChange={(e) => setShopForm({ ...shopForm, shopCode: e.target.value.toUpperCase() })}
                placeholder="SHP-01"
              />
            </div>
            <div>
              <label className={labelCls}>Branch Manager</label>
              <input
                className={inputCls}
                value={shopForm.branchManager}
                onChange={(e) => setShopForm({ ...shopForm, branchManager: e.target.value })}
                placeholder="Amit Kulkarni"
              />
            </div>
            <div>
              <label className={labelCls}>Assigned Warehouse</label>
              <select
                className={inputCls}
                value={shopForm.assignedWarehouseId}
                onChange={(e) => setShopForm({ ...shopForm, assignedWarehouseId: e.target.value })}
              >
                {overview.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>City</label>
              <input
                className={inputCls}
                value={shopForm.city}
                onChange={(e) => setShopForm({ ...shopForm, city: e.target.value })}
                placeholder="Pune"
              />
            </div>
            <div>
              <label className={labelCls}>State</label>
              <input
                className={inputCls}
                value={shopForm.state}
                onChange={(e) => setShopForm({ ...shopForm, state: e.target.value })}
              />
            </div>
            <div>
              <label className={labelCls}>Branch Login ID (4 Letters + 4 Digits)</label>
              <input
                className={inputCls}
                maxLength={8}
                value={shopForm.employeeId}
                onChange={(e) =>
                  setShopForm({
                    ...shopForm,
                    employeeId: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                  })
                }
                placeholder="Auto-generated (e.g. SHOP1001)"
              />
            </div>
            <div>
              <label className={labelCls}>Branch Password (min 6) *</label>
              <input
                required
                type="password"
                minLength={6}
                className={inputCls}
                value={shopForm.password}
                onChange={(e) => setShopForm({ ...shopForm, password: e.target.value })}
                placeholder="Set unique shop password"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <CustomButton type="button" variant="secondary" onClick={() => setShowAddShop(false)}>
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create Shop & Issue Credentials"}
            </CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* MODAL: ADD WAREHOUSE */}
      <CustomModal
        open={showWarehouseModal}
        onClose={() => setShowWarehouseModal(false)}
        title="Add Factory / Regional Warehouse"
      >
        <form onSubmit={handleCreateWarehouse} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Warehouse Name *</label>
              <input
                required
                className={inputCls}
                value={whForm.name}
                onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                placeholder="North Zone Hub"
              />
            </div>
            <div>
              <label className={labelCls}>Code (Optional)</label>
              <input
                className={inputCls}
                value={whForm.code}
                onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })}
                placeholder="WH-02"
              />
            </div>
            <div>
              <label className={labelCls}>City</label>
              <input
                className={inputCls}
                value={whForm.city}
                onChange={(e) => setWhForm({ ...whForm, city: e.target.value })}
                placeholder="Pune"
              />
            </div>
            <div>
              <label className={labelCls}>State</label>
              <input
                className={inputCls}
                value={whForm.state}
                onChange={(e) => setWhForm({ ...whForm, state: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Address</label>
            <input
              className={inputCls}
              value={whForm.address}
              onChange={(e) => setWhForm({ ...whForm, address: e.target.value })}
              placeholder="Plot 14, Industrial Estate"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <CustomButton
              type="button"
              variant="secondary"
              onClick={() => setShowWarehouseModal(false)}
            >
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create Warehouse"}
            </CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* MODAL: ADJUST WAREHOUSE STOCK */}
      <CustomModal
        open={showStockModal}
        onClose={() => setShowStockModal(false)}
        title="Add / Adjust Warehouse Stock"
      >
        <form onSubmit={handleAdjustWarehouseStock} className="space-y-3">
          <div>
            <label className={labelCls}>Warehouse</label>
            <select
              className={inputCls}
              value={stockForm.warehouseId}
              onChange={(e) => setStockForm({ ...stockForm, warehouseId: e.target.value })}
            >
              {overview.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Product (Central Catalog)</label>
            <select
              className={inputCls}
              value={stockForm.productId}
              onChange={(e) => setStockForm({ ...stockForm, productId: e.target.value })}
            >
              {inventory.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Current WH: {p.warehouseStock}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Quantity Change (+/-)</label>
            <input
              type="number"
              required
              className={inputCls}
              value={stockForm.quantityChange}
              onChange={(e) => setStockForm({ ...stockForm, quantityChange: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls}>Reason</label>
            <input
              className={inputCls}
              value={stockForm.reason}
              onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <CustomButton type="button" variant="secondary" onClick={() => setShowStockModal(false)}>
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={busy}>
              {busy ? "Saving..." : "Update Warehouse Stock"}
            </CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* MODAL: NEW STOCK TRANSFER */}
      <CustomModal
        open={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        title="Create Stock Transfer"
      >
        <form onSubmit={handleCreateTransfer} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Source Warehouse</label>
              <select
                className={inputCls}
                value={transferForm.sourceId}
                onChange={(e) => setTransferForm({ ...transferForm, sourceId: e.target.value })}
              >
                {overview.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Destination Shop</label>
              <select
                className={inputCls}
                value={transferForm.destinationId}
                onChange={(e) => setTransferForm({ ...transferForm, destinationId: e.target.value })}
              >
                {overview.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.shop_name} ({b.shop_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Product</label>
              <select
                className={inputCls}
                value={transferForm.productId}
                onChange={(e) => setTransferForm({ ...transferForm, productId: e.target.value })}
              >
                {inventory.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (WH: {p.warehouseStock})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Quantity</label>
              <input
                type="number"
                min={1}
                required
                className={inputCls}
                value={transferForm.quantity}
                onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <input
              className={inputCls}
              value={transferForm.notes}
              onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
              placeholder="Weekly replenishment dispatch"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <CustomButton
              type="button"
              variant="secondary"
              onClick={() => setShowTransferModal(false)}
            >
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={busy}>
              {busy ? "Creating..." : "Create Transfer"}
            </CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* MODAL: RECEIVE TRANSFER */}
      <CustomModal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={`Receive Goods — ${receiveTarget?.transfer_no || ""}`}
      >
        {receiveTarget && (
          <form onSubmit={handleReceiveSubmit} className="space-y-4">
            {receiveTarget.items.map((item) => {
              const vals = receiptInputs[item.id] || {
                acceptedQty: item.dispatched_qty,
                damagedQty: 0,
                rejectedQty: 0,
              };
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="mb-2 flex items-center justify-between text-sm font-semibold">
                    <span>{item.product_name}</span>
                    <span className="text-xs text-slate-500">
                      Dispatched: {item.dispatched_qty}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelCls}>Accepted</label>
                      <input
                        type="number"
                        min={0}
                        className={inputCls}
                        value={vals.acceptedQty}
                        onChange={(e) =>
                          setReceiptInputs({
                            ...receiptInputs,
                            [item.id]: { ...vals, acceptedQty: Number(e.target.value) },
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Damaged</label>
                      <input
                        type="number"
                        min={0}
                        className={inputCls}
                        value={vals.damagedQty}
                        onChange={(e) =>
                          setReceiptInputs({
                            ...receiptInputs,
                            [item.id]: { ...vals, damagedQty: Number(e.target.value) },
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Rejected</label>
                      <input
                        type="number"
                        min={0}
                        className={inputCls}
                        value={vals.rejectedQty}
                        onChange={(e) =>
                          setReceiptInputs({
                            ...receiptInputs,
                            [item.id]: { ...vals, rejectedQty: Number(e.target.value) },
                          })
                        }
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <CustomButton
                type="button"
                variant="secondary"
                onClick={() => setReceiveTarget(null)}
              >
                Cancel
              </CustomButton>
              <CustomButton type="submit" disabled={busy}>
                {busy ? "Recording..." : "Confirm Receipt & Update Stock"}
              </CustomButton>
            </div>
          </form>
        )}
      </CustomModal>

      {/* MODAL: PRODUCT SHOP BREAKDOWN */}
      <CustomModal
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        title={`Stock Breakdown — ${selectedProduct?.name || ""}`}
      >
        {selectedProduct && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800">
              <span className="font-medium">Factory Warehouse Stock</span>
              <span className="font-bold">{selectedProduct.warehouseStock}</span>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {selectedProduct.shopBreakdown.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">No shop stock recorded yet.</p>
              ) : (
                selectedProduct.shopBreakdown.map((sb) => (
                  <div key={sb.shopCode} className="flex items-center justify-between px-3.5 py-2.5">
                    <span>
                      {sb.shopName} <span className="text-xs text-slate-400">({sb.shopCode})</span>
                    </span>
                    <span className="font-semibold">{sb.quantity}</span>
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-bold dark:border-slate-800">
              <span>Consolidated Available Stock</span>
              <span>{selectedProduct.consolidatedStock}</span>
            </div>
          </div>
        )}
      </CustomModal>
    </PageContainer>
  );
}
