"use client";

import { useEffect, useState } from "react";
import { useLiveSync } from "@/components/app/live-sync-provider";
import {
  Activity,
  Clock,
  Eye,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
  EmptyState,
  LoadingSkeleton,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal } from "@/components/ui/custom-modal";
import { Pagination } from "@/components/ui/pagination";

export interface AuditLogItem {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  module: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  transaction_ref: string | null;
  description: string;
  before_state: string | null;
  after_state: string | null;
  metadata: string | null;
  status: string;
  created_at: string;
}

export interface AuditSummaryData {
  totalActivities: number;
  todayActivities: number;
  activeUsers: number;
  securityEvents: number;
}

export interface StaffActivityItem {
  user_id: string;
  user_name: string;
  user_role: string;
  last_active: string;
  sales_actions: number;
  purchase_actions: number;
  inventory_actions: number;
  payment_actions: number;
  total_actions: number;
}

const MODULE_TABS = [
  { key: "all", label: "All" },
  { key: "sales", label: "Sales" },
  { key: "purchase", label: "Purchase" },
  { key: "inventory", label: "Inventory" },
  { key: "payments", label: "Payments" },
  { key: "customers", label: "Customers" },
  { key: "suppliers", label: "Suppliers" },
  { key: "staff", label: "Staff" },
  { key: "security", label: "Security" },
  { key: "settings", label: "Settings" },
] as const;

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "success", label: "Success" },
  { value: "failed", label: "Failed" },
];

function formatDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function prettyJson(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function moduleBadgeTone(mod: string): "blue" | "green" | "purple" | "orange" | "red" | "neutral" {
  switch (mod) {
    case "sales":
    case "payments":
      return "green";
    case "purchase":
      return "blue";
    case "inventory":
      return "purple";
    case "security":
      return "red";
    case "customers":
    case "suppliers":
      return "orange";
    default:
      return "neutral";
  }
}

export function ActivityLogClient({
  initialSummary,
  initialLogs,
  initialStaffSummary,
  canViewStaff,
}: {
  initialSummary: AuditSummaryData;
  initialLogs: {
    items: AuditLogItem[];
    total: number;
    page: number;
    pageSize: number;
  };
  initialStaffSummary: StaffActivityItem[];
  canViewStaff: boolean;
}) {
  const { syncData } = useLiveSync();
  const [summary, setSummary] = useState<AuditSummaryData>(initialSummary);
  const [logs, setLogs] = useState(initialLogs);
  const [staffSummary, setStaffSummary] = useState(initialStaffSummary);

  useEffect(() => {
    if (!syncData?.audit) return;
    setSummary(syncData.audit.summary);
    setLogs((prev) => ({
      ...prev,
      items: syncData.audit!.logs,
      total: Math.max(prev.total, syncData.audit!.logs.length),
    }));
    if (syncData.audit.staffSummary) {
      setStaffSummary(syncData.audit.staffSummary);
    }
  }, [syncData?.audit]);
  const [viewMode, setViewMode] = useState<"logs" | "staff">("logs");

  const [moduleFilter, setModuleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  async function loadAuditLogs(overrides?: {
    module?: string;
    status?: string;
    q?: string;
    start?: string;
    end?: string;
    page?: number;
    pageSize?: number;
  }) {
    const mod = overrides?.module ?? moduleFilter;
    const st = overrides?.status ?? statusFilter;
    const q = overrides?.q ?? searchQuery;
    const s = overrides?.start ?? startDate;
    const e = overrides?.end ?? endDate;
    const page = overrides?.page ?? logs.page;
    const pageSize = overrides?.pageSize ?? logs.pageSize;

    setLoading(true);
    try {
      const params = new URLSearchParams({
        module: mod,
        status: st,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (q.trim()) params.set("q", q.trim());
      if (s && e) {
        params.set("start", s);
        params.set("end", e);
      }

      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.summary) setSummary(data.summary);
      if (data.logs) setLogs(data.logs);
      if (data.staffSummary) setStaffSummary(data.staffSummary);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Activities"
          value={summary.totalActivities.toLocaleString("en-IN")}
          subtext="Immutable audit trail"
          tone="blue"
          icon={<Activity className="h-5 w-5" />}
        />
        <StatCard
          title="Today's Activities"
          value={summary.todayActivities.toLocaleString("en-IN")}
          subtext="Recorded today"
          tone="green"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          title="Active Users"
          value={summary.activeUsers.toLocaleString("en-IN")}
          subtext="Distinct staff & owners"
          tone="purple"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          title="Security Events"
          value={summary.securityEvents.toLocaleString("en-IN")}
          subtext="Logins, logouts & access"
          tone="orange"
          icon={<ShieldAlert className="h-5 w-5" />}
        />
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_2px_10px_rgba(23,32,51,0.02)]">
        {/* Top Row: View Switch + Module Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {MODULE_TABS.map((tab) => {
              const active = viewMode === "logs" && moduleFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setViewMode("logs");
                    setModuleFilter(tab.key);
                    void loadAuditLogs({ module: tab.key, page: 1 });
                  }}
                  className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? "bg-[#172033] text-white"
                      : "bg-[#F7F8FA] text-[#667085] hover:bg-[#EAECF0] hover:text-[#172033]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {canViewStaff ? (
            <div className="flex items-center gap-1.5 rounded-xl bg-[#F7F8FA] p-1">
              <button
                type="button"
                onClick={() => setViewMode("logs")}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  viewMode === "logs"
                    ? "bg-white text-[#172033] shadow-xs"
                    : "text-[#667085] hover:text-[#172033]"
                }`}
              >
                Activity Feed
              </button>
              <button
                type="button"
                onClick={() => setViewMode("staff")}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  viewMode === "staff"
                    ? "bg-white text-[#172033] shadow-xs"
                    : "text-[#667085] hover:text-[#172033]"
                }`}
              >
                Staff Activity
              </button>
            </div>
          ) : null}
        </div>

        {viewMode === "logs" ? (
          <>
            {/* Search & Filters */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void loadAuditLogs({ page: 1 });
                    }
                  }}
                  placeholder="Search user, ref, entity ID, or description..."
                  className="h-9 w-full rounded-xl border border-[#EAECF0] bg-[#F7F8FA] pl-9 pr-3 text-[13px] text-[#172033] placeholder:text-[#98A2B3] focus:border-[#3478F6] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="w-40">
                <CustomDropdown
                  options={STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    void loadAuditLogs({ status: val, page: 1 });
                  }}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  aria-label="Audit start date"
                  className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[12px] text-[#172033] focus:border-[#3478F6] focus:bg-white focus:outline-none"
                />
                <span className="text-[12px] text-[#98A2B3]">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="Audit end date"
                  className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-2.5 text-[12px] text-[#172033] focus:border-[#3478F6] focus:bg-white focus:outline-none"
                />
              </div>

              <CustomButton
                variant="secondary"
                size="sm"
                onClick={() => void loadAuditLogs({ page: 1 })}
              >
                Apply
              </CustomButton>
            </div>

            {/* Table */}
            <div className="mt-4">
              {loading ? (
                <LoadingSkeleton className="h-64" />
              ) : logs.items.length === 0 ? (
                <EmptyState
                  title="No audit events match your filters"
                  description="Try clearing the search query or selecting a broader date range."
                />
              ) : (
                <CustomTable
                  headers={[
                    "Timestamp",
                    "User",
                    "Module",
                    "Action",
                    "Ref / Entity",
                    "Description",
                    "Status",
                    "Details",
                  ]}
                >
                  {logs.items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F9FAFB]">
                      <td className="whitespace-nowrap px-4 py-3 text-[12px] text-[#667085]">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="min-w-[110px]">
                          <div className="font-medium text-[#172033]">
                            {item.user_name || "System"}
                          </div>
                          <div className="text-[11px] capitalize text-[#98A2B3]">
                            {item.user_role || "system"}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <CustomBadge tone={moduleBadgeTone(item.module)}>
                          {item.module}
                        </CustomBadge>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#172033]">
                        {item.action_type}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[#475467]">
                        {item.transaction_ref || item.entity_id || "—"}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-[13px] text-[#475467]">
                        <span className="line-clamp-2">{item.description}</span>
                      </td>
                      <td className="px-4 py-3">
                        <CustomBadge
                          tone={item.status === "failed" ? "red" : "green"}
                        >
                          {item.status}
                        </CustomBadge>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#EAECF0] px-2.5 py-1 text-[12px] font-medium text-[#344054] hover:bg-[#F7F8FA]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </CustomTable>
              )}
            </div>

            {logs.total > 0 ? (
              <div className="mt-4">
                <Pagination
                  page={logs.page}
                  pageSize={logs.pageSize}
                  total={logs.total}
                  itemLabel="events"
                  onPageChange={(nextPage) => void loadAuditLogs({ page: nextPage })}
                  onPageSizeChange={(nextSize) =>
                    void loadAuditLogs({ page: 1, pageSize: nextSize })
                  }
                />
              </div>
            ) : null}
          </>
        ) : (
          <div className="mt-4">
            {staffSummary.length === 0 ? (
              <EmptyState
                title="No staff activity recorded yet"
                description="Staff actions across sales, purchase, inventory, and payments appear here automatically."
              />
            ) : (
              <CustomTable
                headers={[
                  "Staff Member",
                  "Role",
                  "Sales",
                  "Purchase",
                  "Inventory",
                  "Payments",
                  "Total Actions",
                  "Last Active",
                ]}
              >
                {staffSummary.map((st) => (
                  <tr key={st.user_id} className="hover:bg-[#F9FAFB]">
                    <td className="px-4 py-3 font-semibold text-[#172033]">
                      {st.user_name}
                    </td>
                    <td className="px-4 py-3">
                      <CustomBadge tone="blue">{st.user_role}</CustomBadge>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#172033]">
                      {st.sales_actions}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#172033]">
                      {st.purchase_actions}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#172033]">
                      {st.inventory_actions}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#172033]">
                      {st.payment_actions}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#172033]">
                      {st.total_actions}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#667085]">
                      {formatDateTime(st.last_active)}
                    </td>
                  </tr>
                ))}
              </CustomTable>
            )}
          </div>
        )}
      </div>

      {/* Activity Detail Drawer */}
      <CustomModal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.action_type || "Audit Event Detail"}
        subtitle={
          selectedLog
            ? `${selectedLog.module.toUpperCase()} • ${formatDateTime(selectedLog.created_at)}`
            : undefined
        }
        variant="drawer"
        maxWidthClass="max-w-xl"
      >
        {selectedLog ? (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5">
              <div>
                <p className="text-[11px] font-medium text-[#667085]">User</p>
                <p className="mt-0.5 font-semibold text-[#172033]">
                  {selectedLog.user_name || "System"} ({selectedLog.user_role || "system"})
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#667085]">Status</p>
                <div className="mt-0.5">
                  <CustomBadge tone={selectedLog.status === "failed" ? "red" : "green"}>
                    {selectedLog.status}
                  </CustomBadge>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#667085]">Entity Type / ID</p>
                <p className="mt-0.5 font-mono text-[12px] text-[#172033]">
                  {selectedLog.entity_type || "—"} / {selectedLog.entity_id || "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#667085]">Transaction Ref</p>
                <p className="mt-0.5 font-mono text-[12px] text-[#172033]">
                  {selectedLog.transaction_ref || "—"}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1 text-[12px] font-semibold text-[#344054]">Description</p>
              <p className="rounded-xl border border-[#EAECF0] bg-white p-3 text-[#475467]">
                {selectedLog.description}
              </p>
            </div>

            {selectedLog.before_state ? (
              <div>
                <p className="mb-1 text-[12px] font-semibold text-[#344054]">
                  Before State
                </p>
                <pre className="max-h-48 overflow-auto rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 font-mono text-[11px] text-[#172033]">
                  {prettyJson(selectedLog.before_state)}
                </pre>
              </div>
            ) : null}

            {selectedLog.after_state ? (
              <div>
                <p className="mb-1 text-[12px] font-semibold text-[#344054]">
                  After State
                </p>
                <pre className="max-h-48 overflow-auto rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 font-mono text-[11px] text-[#172033]">
                  {prettyJson(selectedLog.after_state)}
                </pre>
              </div>
            ) : null}

            {selectedLog.metadata ? (
              <div>
                <p className="mb-1 text-[12px] font-semibold text-[#344054]">
                  Metadata
                </p>
                <pre className="max-h-40 overflow-auto rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 font-mono text-[11px] text-[#475467]">
                  {prettyJson(selectedLog.metadata)}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </CustomModal>
    </div>
  );
}
