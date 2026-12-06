"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  IndianRupee,
  Plus,
  Search,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import type { SessionContext } from "@/lib/auth";
import type {
  CustomerListRow,
  CustomerSummary,
  CustomerTab,
} from "@/lib/customer-service";
import { hasPermission } from "@/lib/permissions";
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
import { notifyDataChanged, useLiveSync } from "@/components/app/live-sync-provider";
import { CustomerDetailDrawer } from "./customer-detail-drawer";
import { CustomerFormModal } from "./customer-form-modal";
import { CustomerPaymentModal } from "./customer-payment-modal";
import { PartyProfileModal } from "@/components/parties/party-profile-modal";

export interface CustomersInitialPayload {
  summary: CustomerSummary;
  items: CustomerListRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    active: number;
    inactive: number;
    outstanding: number;
    overdue: number;
  };
  states: string[];
}

const SORT_OPTIONS: DropdownOption<string>[] = [
  { value: "created_at:desc", label: "Newest First" },
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "balance:desc", label: "Highest Outstanding" },
  { value: "total_sales:desc", label: "Highest Sales" },
];

export function CustomersClient({
  session,
  initialData,
}: {
  session: SessionContext;
  initialData: CustomersInitialPayload;
}) {
  const { showToast } = useToast();
  const { syncData, mutateSyncData } = useLiveSync();
  const canManage = hasPermission(session.activeBusiness.role, "customers:manage");

  const [data, setData] = useState<CustomersInitialPayload>(initialData);
  const [activeTab, setActiveTab] = useState<CustomerTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [sortValue, setSortValue] = useState("created_at:desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CustomerListRow | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [profilePartyId, setProfilePartyId] = useState<string | null>(null);

  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("partyId");
    if (pid) setProfilePartyId(pid);
  }, []);
  const [detailTab, setDetailTab] = useState<
    "overview" | "sales" | "payments" | "ledger" | "statements" | "notes"
  >("overview");
  const [paymentTarget, setPaymentTarget] = useState<CustomerListRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchInput);
      setPage(1);
    }, 200);
    return () => clearTimeout(t);
  }, [searchInput]);

  const refreshCustomers = useCallback(async () => {
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      tab: activeTab,
      q: debouncedQ,
      customerType: typeFilter,
      state: stateFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
    });
    const res = await fetch(`/api/customers?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as CustomersInitialPayload;
      setData(json);
      if (json.items && json.items.length > 0) {
        mutateSyncData((prev) => ({
          ...prev,
          customers: json.items.map((c) => ({
            id: c.id,
            customer_code: c.customer_code,
            name: c.name,
            phone: c.phone,
            email: c.email,
            customer_type: c.customer_type,
            business_name: c.business_name,
            gstin: c.gstin,
            category: c.category,
            state: c.state,
            balance: c.balance,
            credit_limit: c.credit_limit,
            status: c.status,
            created_at: new Date().toISOString(),
          })),
        }));
      }
    }
  }, [activeTab, debouncedQ, typeFilter, stateFilter, sortValue, page, pageSize]);

  useEffect(() => {
    if (syncData?.syncedAt) {
      void refreshCustomers();
    }
  }, [syncData?.syncedAt, refreshCustomers]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortDir] = sortValue.split(":");
    const params = new URLSearchParams({
      tab: activeTab,
      q: debouncedQ,
      customerType: typeFilter,
      state: stateFilter,
      sortBy,
      sortDir,
      page: String(page),
      pageSize: String(pageSize),
    });
    fetch(`/api/customers?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: CustomersInitialPayload | null) => {
        if (active && json) setData(json);
      });
    return () => {
      active = false;
    };
  }, [activeTab, debouncedQ, typeFilter, stateFilter, sortValue, page, pageSize]);

  async function toggleStatus(c: CustomerListRow) {
    const nextStatus = c.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/customers/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(
        nextStatus === "active" ? "Customer activated." : "Customer deactivated.",
        "success"
      );
      refreshCustomers();
    }
  }

  function handleExport() {
    const a = document.createElement("a");
    a.href = `/api/customers/export?tab=${activeTab}&q=${encodeURIComponent(debouncedQ)}`;
    a.download = "mera-vyapar-customers.csv";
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
    const res = await fetch("/api/customers/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const json = (await res.json()) as { importedRows?: number; failedRows?: number };
    if (res.ok) {
      showToast(
        `Imported ${json.importedRows ?? 0} customer(s)${
          json.failedRows ? `, ${json.failedRows} failed` : ""
        }.`,
        "success"
      );
      setImportOpen(false);
      setImportCsvText("");
      refreshCustomers();
    }
  }

  return (
    <PageContainer>
      {/* Header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5F0FF] text-[#8B5CF6] border border-[#EDE9FE]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#172033]">
              Customers
            </h1>
            <p className="text-[13px] text-[#667085]">
              Manage your customers, track transactions and monitor outstanding payments.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <CustomButton variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import Customers</span>
            </CustomButton>
          )}
          <CustomButton variant="secondary" onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Customers</span>
          </CustomButton>
          {canManage && (
            <CustomButton
              onClick={() => {
                setEditTarget(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Customer</span>
            </CustomButton>
          )}
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Customers"
          value={String(data.summary.totalCustomers)}
          subtext="Registered profiles"
          tone="blue"
          icon={<Users className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Active Customers"
          value={String(data.summary.activeCustomers)}
          subtext="Enabled accounts"
          tone="green"
          icon={<UserCheck className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Total Receivables"
          value={`₹${data.summary.totalReceivables.toLocaleString("en-IN")}`}
          subtext="Net due balance"
          tone="purple"
          icon={<IndianRupee className="h-5 w-5" aria-hidden="true" />}
        />
        <StatCard
          title="Overdue Payments"
          value={`₹${data.summary.overduePayments.toLocaleString("en-IN")}`}
          subtext="Past due date"
          tone="orange"
          icon={<AlertCircle className="h-5 w-5" aria-hidden="true" />}
        />
      </div>

      {/* Tabs + Search & Filters */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Customers", count: data.counts.all },
              { id: "active", label: "Active", count: data.counts.active },
              { id: "inactive", label: "Inactive", count: data.counts.inactive },
              { id: "outstanding", label: "Outstanding", count: data.counts.outstanding },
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
              placeholder="Search by name, mobile, customer ID, GSTIN, email..."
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
                { value: "retail", label: "Retail" },
                { value: "wholesale", label: "Wholesale" },
                { value: "business", label: "Business" },
                { value: "individual", label: "Individual" },
              ]}
            />
            {data.states.length > 0 && (
              <CustomDropdown
                value={stateFilter}
                onChange={(v) => {
                  setStateFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All States" },
                  ...data.states.map((s) => ({ value: s, label: s })),
                ]}
              />
            )}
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

      {/* Customer Table */}
      <div className="mt-4 rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        {data.items.length === 0 ? (
          <EmptyState
            title="No customers found"
            description="Try adjusting your search or add a new customer."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-[#EAECF0] text-[11px] font-semibold uppercase text-[#667085]">
                    <th className="py-3 pr-3">Customer</th>
                    <th className="py-3 pr-3">Customer ID</th>
                    <th className="py-3 pr-3">Mobile / Email</th>
                    <th className="py-3 pr-3">Type</th>
                    <th className="py-3 pr-3">Total Sales</th>
                    <th className="py-3 pr-3">Received</th>
                    <th className="py-3 pr-3">Outstanding</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {data.items.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F7F8FA]/70">
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTab("overview");
                            setDetailId(c.id);
                          }}
                          className="font-semibold text-[#172033] hover:text-[#3478F6] text-left cursor-pointer"
                        >
                          {c.name}
                        </button>
                        {c.gstin && (
                          <p className="text-[10px] text-[#667085]">
                            GSTIN: {c.gstin}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[#667085]">
                        {c.customer_code || "—"}
                      </td>
                      <td className="py-3 pr-3">
                        <p>{c.phone || "—"}</p>
                        {c.email && (
                          <p className="text-[10px] text-[#667085]">{c.email}</p>
                        )}
                      </td>
                      <td className="py-3 pr-3 capitalize">{c.customer_type}</td>
                      <td className="py-3 pr-3 font-semibold">
                        ₹{c.total_sales.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-3 text-[#10B981] font-semibold">
                        ₹{c.total_received.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-3 font-bold">
                        {c.balance > 0 ? (
                          <span className="text-[#EF4444]">
                            ₹{c.balance.toLocaleString("en-IN")}
                          </span>
                        ) : c.balance < 0 ? (
                          <span className="text-[#3478F6]">
                            Adv ₹{Math.abs(c.balance).toLocaleString("en-IN")}
                          </span>
                        ) : (
                          "₹0"
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <CustomBadge tone={c.status === "active" ? "green" : "neutral"}>
                          {c.status}
                        </CustomBadge>
                      </td>
                      <td className="py-3 text-right">
                        <CustomDropdown
                          ariaLabel={`Actions for ${c.name}`}
                          value=""
                          options={[
                            { value: "", label: "•••" },
                            { value: "view", label: "View Details" },
                            ...(canManage ? [{ value: "edit", label: "Edit Customer" }] : []),
                            ...(canManage ? [{ value: "pay", label: "Record Payment" }] : []),
                            { value: "ledger", label: "View Ledger" },
                            { value: "statement", label: "Download Statement" },
                            { value: "sales", label: "View Sales History" },
                            ...(canManage
                              ? [
                                  {
                                    value: "toggle",
                                    label:
                                      c.status === "active"
                                        ? "Deactivate Customer"
                                        : "Activate Customer",
                                  },
                                ]
                              : []),
                          ]}
                          onChange={(act) => {
                            if (act === "view") {
                              setDetailTab("overview");
                              setDetailId(c.id);
                            } else if (act === "ledger") {
                              setDetailTab("ledger");
                              setDetailId(c.id);
                            } else if (act === "statement") {
                              setDetailTab("statements");
                              setDetailId(c.id);
                            } else if (act === "sales") {
                              setDetailTab("sales");
                              setDetailId(c.id);
                            } else if (act === "edit") {
                              setEditTarget(c);
                              setFormOpen(true);
                            } else if (act === "pay") {
                              setPaymentTarget(c);
                            } else if (act === "toggle") {
                              toggleStatus(c);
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
              {data.items.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#EAECF0] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-[13px] text-[#172033]">
                        {c.name}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {c.customer_code} • {c.phone || "No mobile"}
                      </p>
                    </div>
                    <CustomBadge tone={c.status === "active" ? "green" : "neutral"}>
                      {c.status}
                    </CustomBadge>
                  </div>
                  <div className="flex justify-between text-[12px]">
                    <span>Sales: ₹{c.total_sales.toLocaleString("en-IN")}</span>
                    <span className="font-bold text-[#EF4444]">
                      Due: ₹{Math.max(0, c.balance).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDetailTab("overview");
                        setDetailId(c.id);
                      }}
                    >
                      Profile &amp; Ledger
                    </CustomButton>
                    {canManage && (
                      <CustomButton size="sm" onClick={() => setPaymentTarget(c)}>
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
              itemLabel="customers"
              onPageChange={setPage}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Modals & Drawer */}
      <CustomerFormModal
        key={`${editTarget?.id ?? "new"}-${formOpen}`}
        open={formOpen}
        customer={editTarget}
        onClose={() => setFormOpen(false)}
        onSuccess={() => {
          notifyDataChanged("customer_saved");
          void refreshCustomers();
        }}
      />

      <CustomerPaymentModal
        key={`cpay-${paymentTarget?.id ?? "none"}`}
        open={paymentTarget !== null}
        customerId={paymentTarget?.id ?? null}
        customerName={paymentTarget?.name ?? ""}
        outstandingBalance={Math.max(0, paymentTarget?.balance ?? 0)}
        onClose={() => setPaymentTarget(null)}
        onSuccess={() => {
          notifyDataChanged("customer_payment");
          void refreshCustomers();
        }}
      />

      <CustomerDetailDrawer
        key={`cdet-${detailId ?? "none"}-${detailTab}`}
        open={detailId !== null}
        customerId={detailId}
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
        title="Import Customers (CSV)"
        subtitle="Paste CSV rows with header: name,phone,email,gstin"
      >
        <form onSubmit={handleImportCsv} className="space-y-3">
          <textarea
            rows={6}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder={"name,phone,email,gstin\nRamesh Traders,+91 98111 22334,ramesh@example.in,"}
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
            <CustomButton type="submit">Import Customers</CustomButton>
          </div>
        </form>
      </CustomModal>

      <PartyProfileModal
        open={Boolean(profilePartyId)}
        partyType="customer"
        partyId={profilePartyId}
        onClose={() => setProfilePartyId(null)}
        onUpdated={() => void refreshCustomers()}
      />
    </PageContainer>
  );
}
