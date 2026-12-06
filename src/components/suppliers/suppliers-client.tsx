"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  IndianRupee,
  Plus,
  Search,
  Truck,
  Upload,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import type {
  SupplierListRow,
  SupplierSummary,
  SupplierTab,
} from "@/lib/supplier-service";
import { CustomDropdown, type DropdownOption } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { Pagination } from "@/components/ui/pagination";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import { SupplierDetailDrawer } from "./supplier-detail-drawer";
import { SupplierFormModal } from "./supplier-form-modal";
import { SupplierPaymentModal } from "./supplier-payment-modal";
import { PartyProfileModal } from "@/components/parties/party-profile-modal";

export interface SuppliersInitialPayload {
  summary: SupplierSummary;
  items: SupplierListRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    active: number;
    inactive: number;
    payables_due: number;
    overdue: number;
  };
}

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: "created_at:desc", label: "Newest First" },
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "balance:desc", label: "Highest Payable" },
  { value: "total_purchases:desc", label: "Highest Purchases" },
];

export function SuppliersClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: SuppliersInitialPayload;
}) {
  const { showToast } = useToast();
  const canManage = hasPermission(session.activeBusiness.role, "suppliers:manage");
  const canViewBank = hasPermission(
    session.activeBusiness.role,
    "suppliers:view_bank"
  );

  const [data, setData] = useState<SuppliersInitialPayload>(initialData);
  const [activeTab, setActiveTab] = useState<SupplierTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortValue, setSortValue] = useState("created_at:desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SupplierListRow | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [profilePartyId, setProfilePartyId] = useState<string | null>(null);

  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("partyId");
    if (pid) setProfilePartyId(pid);
  }, []);
  const [detailTab, setDetailTab] = useState<
    | "overview"
    | "purchases"
    | "payments"
    | "ledger"
    | "products"
    | "pos"
    | "returns"
    | "statements"
  >("overview");
  const [paymentTarget, setPaymentTarget] = useState<SupplierListRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput);
      setPage(1);
    }, 200);
    return () => clearTimeout(t);
  }, [searchInput]);

  const refreshSuppliers = useCallback(async () => {
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      tab: activeTab,
      q: debouncedQ,
      supplierType: typeFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
    });
    const res = await fetch(`/api/suppliers?${params.toString()}`);
    if (res.ok) {
      const json = (await res.json()) as SuppliersInitialPayload;
      setData(json);
    }
  }, [activeTab, debouncedQ, typeFilter, sortValue, page, pageSize]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      tab: activeTab,
      q: debouncedQ,
      supplierType: typeFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
    });
    fetch(`/api/suppliers?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: SuppliersInitialPayload | null) => {
        if (active && json) setData(json);
      });
    return () => {
      active = false;
    };
  }, [activeTab, debouncedQ, typeFilter, sortValue, page, pageSize]);

  async function toggleStatus(s: SupplierListRow) {
    const nextStatus = s.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/suppliers/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(
        nextStatus === "active" ? "Supplier activated." : "Supplier deactivated.",
        "success"
      );
      refreshSuppliers();
    }
  }

  function handleExport() {
    const a = document.createElement("a");
    a.href = `/api/suppliers/export?tab=${activeTab}&q=${encodeURIComponent(debouncedQ)}`;
    a.download = "mera-vyapar-suppliers.csv";
    a.click();
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    const lines = importCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      showToast("Provide CSV header + at least 1 row.", "error");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((v) => v.trim());
      const get = (k: string) => cols[headers.indexOf(k)] ?? "";
      return {
        name: get("name"),
        phone: get("phone") || undefined,
        email: get("email") || undefined,
        gstin: get("gstin") || undefined,
      };
    });
    const res = await fetch("/api/suppliers/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const json = (await res.json()) as { importedRows?: number; failedRows?: number };
    if (res.ok) {
      showToast(
        `Imported ${json.importedRows ?? 0} supplier(s)${
          json.failedRows ? `, ${json.failedRows} failed` : ""
        }.`,
        "success"
      );
      setImportOpen(false);
      setImportCsvText("");
      refreshSuppliers();
    }
  }

  return (
    <PageContainer>
      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#3478F6] border border-[#DCEAFE]">
            <Truck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Suppliers
            </h1>
            <p className="text-[13px] text-[#667085]">
              Manage your suppliers, purchases, payments and outstanding balances.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <CustomButton variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import Suppliers</span>
            </CustomButton>
          )}
          <CustomButton variant="secondary" onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Suppliers</span>
          </CustomButton>
          {canManage && (
            <CustomButton
              onClick={() => {
                setEditTarget(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Supplier</span>
            </CustomButton>
          )}
        </div>
      </div>

      {/* 4 Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Suppliers"
          value={String(data.summary.totalSuppliers)}
          subtext="Registered vendors"
          tone="blue"
          icon={<Truck className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Active Suppliers"
          value={String(data.summary.activeSuppliers)}
          subtext="Enabled accounts"
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Total Payables"
          value={`₹${data.summary.totalPayables.toLocaleString("en-IN")}`}
          subtext="Outstanding payable"
          tone="purple"
          icon={<IndianRupee className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Overdue Payables"
          value={`₹${data.summary.overduePayables.toLocaleString("en-IN")}`}
          subtext="Past due date"
          tone="orange"
          icon={<AlertCircle className="h-5 w-5" aria-hidden="true" />}
        />
      </div>

      {/* Tabs + Search */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Suppliers", count: data.counts.all },
              { id: "active", label: "Active", count: data.counts.active },
              { id: "inactive", label: "Inactive", count: data.counts.inactive },
              { id: "payables_due", label: "Payables Due", count: data.counts.payables_due },
              { id: "overdue", label: "Overdue", count: data.counts.overdue },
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

        <div className="flex flex-col gap-2.5 rounded-2xl border border-[#EAECF0] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#98A2B3]"
              aria-hidden="true"
            />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by supplier name, ID, mobile, GSTIN, email..."
              className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-9 pr-3 text-[12px]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CustomDropdown
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All Types" },
                { value: "manufacturer", label: "Manufacturer" },
                { value: "distributor", label: "Distributor" },
                { value: "wholesaler", label: "Wholesaler" },
                { value: "retail", label: "Retail Supplier" },
                { value: "service", label: "Service Provider" },
              ]}
            />
            <CustomDropdown
              value={sortValue}
              onChange={(v) => {
                setSortValue(v);
                setPage(1);
              }}
              options={SORT_OPTIONS}
            />
          </div>
        </div>
      </div>

      {/* Supplier Table */}
      <div className="mt-4 rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        {data.items.length === 0 ? (
          <EmptyState
            title="No suppliers found"
            description="Try adjusting your search or add a new supplier."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase text-[#667085]">
                    <th className="py-3 pr-3">Supplier</th>
                    <th className="py-3 pr-3">Supplier ID</th>
                    <th className="py-3 pr-3">Contact / Mobile</th>
                    <th className="py-3 pr-3">GSTIN</th>
                    <th className="py-3 pr-3">Total Purchases</th>
                    <th className="py-3 pr-3">Total Paid</th>
                    <th className="py-3 pr-3">Payable</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {data.items.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F7F8FA]/70">
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTab("overview");
                            setDetailId(s.id);
                          }}
                          className="font-semibold text-[#172033] hover:text-[#3478F6] text-left cursor-pointer"
                        >
                          {s.name}
                        </button>
                        <p className="text-[10px] text-[#667085] capitalize">
                          {s.supplier_type} • {s.category}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-[#667085]">
                        {s.supplier_code || "—"}
                      </td>
                      <td className="py-3 pr-3">
                        <p>{s.phone || "—"}</p>
                        {s.contact_person && (
                          <p className="text-[10px] text-[#667085]">
                            {s.contact_person}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[#667085]">
                        {s.gstin || "—"}
                      </td>
                      <td className="py-3 pr-3 font-semibold">
                        ₹{s.total_purchases.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-3 text-[#10B981] font-semibold">
                        ₹{s.total_paid.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-3 font-bold">
                        {s.balance > 0 ? (
                          <span className="text-[#EF4444]">
                            ₹{s.balance.toLocaleString("en-IN")}
                          </span>
                        ) : s.balance < 0 ? (
                          <span className="text-[#3478F6]">
                            Adv ₹{Math.abs(s.balance).toLocaleString("en-IN")}
                          </span>
                        ) : (
                          "₹0"
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <CustomBadge tone={s.status === "active" ? "green" : "neutral"}>
                          {s.status}
                        </CustomBadge>
                      </td>
                      <td className="py-3 text-right">
                        <CustomDropdown
                          ariaLabel={`Actions for ${s.name}`}
                          value=""
                          options={[
                            { value: "", label: "•••" },
                            { value: "view", label: "View Details" },
                            ...(canManage ? [{ value: "edit", label: "Edit Supplier" }] : []),
                            ...(canManage ? [{ value: "pay", label: "Record Payment" }] : []),
                            { value: "ledger", label: "View Ledger" },
                            { value: "purchases", label: "Purchase History" },
                            { value: "statement", label: "Download Statement" },
                            ...(canManage
                              ? [
                                  {
                                    value: "toggle",
                                    label:
                                      s.status === "active"
                                        ? "Deactivate Supplier"
                                        : "Activate Supplier",
                                  },
                                ]
                              : []),
                          ]}
                          onChange={(act) => {
                            if (act === "view") {
                              setDetailTab("overview");
                              setDetailId(s.id);
                            } else if (act === "ledger") {
                              setDetailTab("ledger");
                              setDetailId(s.id);
                            } else if (act === "purchases") {
                              setDetailTab("purchases");
                              setDetailId(s.id);
                            } else if (act === "statement") {
                              setDetailTab("statements");
                              setDetailId(s.id);
                            } else if (act === "edit") {
                              setEditTarget(s);
                              setFormOpen(true);
                            } else if (act === "pay") {
                              setPaymentTarget(s);
                            } else if (act === "toggle") {
                              toggleStatus(s);
                            }
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {data.items.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#EAECF0] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-[13px] text-[#172033]">
                        {s.name}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {s.supplier_code} • {s.phone || "No mobile"}
                      </p>
                    </div>
                    <CustomBadge tone={s.status === "active" ? "green" : "neutral"}>
                      {s.status}
                    </CustomBadge>
                  </div>
                  <div className="flex justify-between text-[12px]">
                    <span>Purchases: ₹{s.total_purchases.toLocaleString("en-IN")}</span>
                    <span className="font-bold text-[#EF4444]">
                      Payable: ₹{Math.max(0, s.balance).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDetailTab("overview");
                        setDetailId(s.id);
                      }}
                    >
                      360° Profile
                    </CustomButton>
                    {canManage && (
                      <CustomButton size="sm" onClick={() => setPaymentTarget(s)}>
                        Pay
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
              itemLabel="suppliers"
              onPageChange={setPage}
              onPageSizeChange={(sz) => {
                setPageSize(sz);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Modals & Drawer */}
      <SupplierFormModal
        key={`${editTarget?.id ?? "new"}-${formOpen}`}
        open={formOpen}
        supplier={editTarget}
        canViewBank={canViewBank}
        onClose={() => setFormOpen(false)}
        onSuccess={refreshSuppliers}
      />

      <SupplierPaymentModal
        key={`spay-${paymentTarget?.id ?? "none"}`}
        open={paymentTarget !== null}
        supplierId={paymentTarget?.id ?? null}
        supplierName={paymentTarget?.name ?? ""}
        outstandingPayable={Math.max(0, paymentTarget?.balance ?? 0)}
        onClose={() => setPaymentTarget(null)}
        onSuccess={refreshSuppliers}
      />

      <SupplierDetailDrawer
        key={`sdet-${detailId ?? "none"}-${detailTab}`}
        open={detailId !== null}
        supplierId={detailId}
        initialTab={detailTab}
        onClose={() => setDetailId(null)}
        onEdit={() => {
          const found = data.items.find((x) => x.id === detailId);
          if (found) {
            setEditTarget(found);
            setFormOpen(true);
          }
        }}
        onRecordPayment={() => {
          const found = data.items.find((x) => x.id === detailId);
          if (found) setPaymentTarget(found);
        }}
      />

      <CustomModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Suppliers (CSV)"
        subtitle="Paste CSV rows with header: name,phone,email,gstin"
      >
        <form onSubmit={handleImportCsv} className="space-y-3">
          <textarea
            rows={6}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder={"name,phone,email,gstin\nBharat Wholesale,+91 98222 11000,orders@bharat.in,"}
            className="w-full rounded-xl border border-[#EAECF0] p-3 font-mono text-[12px]"
          />
          <div className="flex justify-end gap-2">
            <CustomButton
              type="button"
              variant="secondary"
              onClick={() => setImportOpen(false)}
            >
              Cancel
            </CustomButton>
            <CustomButton type="submit">Import Suppliers</CustomButton>
          </div>
        </form>
      </CustomModal>

      <PartyProfileModal
        open={Boolean(profilePartyId)}
        partyType="supplier"
        partyId={profilePartyId}
        onClose={() => setProfilePartyId(null)}
        onUpdated={() => void refreshSuppliers()}
      />
    </PageContainer>
  );
}
