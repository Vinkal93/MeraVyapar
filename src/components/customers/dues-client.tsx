"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  Clock,
  Download,
  ExternalLink,
  IndianRupee,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
} from "lucide-react";
import { useLiveSync } from "@/components/app/live-sync-provider";
import { CustomerDetailDrawer } from "@/components/customers/customer-detail-drawer";
import { CustomerPaymentModal } from "@/components/customers/customer-payment-modal";
import { useToast } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import type { DueCustomerRow, DueStage, DuesSummary } from "@/lib/dues-service";
import {
  buildWhatsAppReminderUrl,
  downloadCustomerDuePdf,
  type BusinessInfo,
} from "@/lib/pdf-dues";

type FilterTab = "all" | DueStage;

export function DuesClient({
  initialSummary,
  initialItems,
  business,
}: {
  initialSummary: DuesSummary;
  initialItems: DueCustomerRow[];
  business: BusinessInfo | null;
}) {
  const { showToast } = useToast();
  const { syncData, syncing, triggerSync } = useLiveSync();

  const [summary, setSummary] = useState<DuesSummary>(initialSummary);
  const [items, setItems] = useState<DueCustomerRow[]>(initialItems);
  const [bizInfo, setBizInfo] = useState<BusinessInfo | null>(business);
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  // Customer Profile Popup & Payment Modal
  const [profileCustomerId, setProfileCustomerId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<DueCustomerRow | null>(null);

  async function refreshDues() {
    const res = await fetch("/api/dues", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as {
        summary: DuesSummary;
        items: DueCustomerRow[];
        business: BusinessInfo | null;
      };
      setSummary(json.summary);
      setItems(json.items);
      if (json.business) setBizInfo(json.business);
    }
  }

  useEffect(() => {
    if (syncData?.syncedAt) {
      void refreshDues();
    }
  }, [syncData?.syncedAt]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((row) => {
      if (tab !== "all" && row.stage !== tab) return false;
      if (!q) return true;
      return (
        row.customerName.toLowerCase().includes(q) ||
        (row.phone ?? "").toLowerCase().includes(q) ||
        (row.customerCode ?? "").toLowerCase().includes(q) ||
        row.invoices.some((i) => i.invoice_no.toLowerCase().includes(q))
      );
    });
  }, [items, tab, search]);

  function handleSendWhatsAppPdf(row: DueCustomerRow) {
    // 1. Download PDF bill automatically
    downloadCustomerDuePdf(row, bizInfo);

    // 2. Open customer's WhatsApp chat with pre-filled reminder message
    const waUrl = buildWhatsAppReminderUrl(row, bizInfo?.name || "Mera Vyapar");
    if (!waUrl) {
      showToast(
        "PDF Bill downloaded! Customer has no phone/WhatsApp number saved — add phone to open WhatsApp.",
        "info"
      );
      return;
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
    showToast(
      "PDF Bill downloaded & WhatsApp chat opened! Attach the downloaded PDF in WhatsApp.",
      "success"
    );
  }

  function stageBadge(row: DueCustomerRow) {
    if (row.stage === "defaulter") {
      return (
        <CustomBadge tone="red">
          Defaulter ({row.maxDaysOverdue}d overdue)
        </CustomBadge>
      );
    }
    if (row.stage === "overdue") {
      return (
        <CustomBadge tone="orange">
          Overdue ({row.maxDaysOverdue}d)
        </CustomBadge>
      );
    }
    return <CustomBadge tone="blue">Due ({row.oldestDueDate})</CustomBadge>;
  }

  return (
    <PageContainer>
      <PageHeading
        title="Due & Defaulters"
        subtitle="Track credit sales: Due before payment date, Overdue (1–30 days), and Defaulters (> 30 days overdue)"
        actions={
          <CustomButton
            size="sm"
            variant="secondary"
            onClick={() => void triggerSync()}
            disabled={syncing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Live Sync"}
          </CustomButton>
        }
      />

      {/* Summary KPIs */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Pending Receivable"
          value={`₹${summary.totalReceivable.toLocaleString("en-IN")}`}
          icon={<IndianRupee className="h-5 w-5" />}
          tone="blue"
          subtext={`${items.length} customer(s) with pending balance`}
        />
        <StatCard
          title="Due (Before Date)"
          value={`₹${summary.dueAmount.toLocaleString("en-IN")}`}
          icon={<Clock className="h-5 w-5" />}
          tone="green"
          subtext={`${summary.dueCount} customer(s) within due date`}
        />
        <StatCard
          title="Overdue (1–30 Days)"
          value={`₹${summary.overdueAmount.toLocaleString("en-IN")}`}
          icon={<AlertOctagon className="h-5 w-5" />}
          tone="orange"
          subtext={`${summary.overdueCount} customer(s) crossed due date`}
        />
        <StatCard
          title="Defaulters (> 1 Month)"
          value={`₹${summary.defaulterAmount.toLocaleString("en-IN")}`}
          icon={<UserCheck className="h-5 w-5" />}
          tone="red"
          subtext={`${summary.defaulterCount} customer(s) > 30 days overdue`}
        />
      </div>

      {/* Filter Tabs & Search */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "all", label: `All (${items.length})` },
              { key: "due", label: `Due (${summary.dueCount})` },
              { key: "overdue", label: `Overdue (${summary.overdueCount})` },
              { key: "defaulter", label: `Defaulters (${summary.defaulterCount})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                tab === t.key
                  ? "bg-[#172033] text-white dark:bg-indigo-600"
                  : "border border-[#EAECF0] bg-white text-[#667085] hover:bg-[#F7F8FA]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72 shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, invoice..."
            className="h-10 w-full rounded-xl border border-[#EAECF0] bg-white pl-9 pr-3 text-[13px] outline-none focus:border-[#3478F6]"
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No pending dues or defaulters"
          description="Credit sales with unpaid balances will automatically appear here as Due, Overdue, or Defaulter."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#EAECF0] bg-white shadow-2xs">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="border-b border-[#EAECF0] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wide text-[#667085]">
              <tr>
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3 text-right">Due Amount</th>
                <th className="px-4 py-3">Payment Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pending Bills</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAECF0]">
              {filtered.map((row) => (
                <tr
                  key={row.key}
                  onClick={() => {
                    if (row.customerId) {
                      setProfileCustomerId(row.customerId);
                      setProfileOpen(true);
                    } else {
                      showToast(
                        "Walk-in customer profile is not saved separately. You can still download PDF or send WhatsApp.",
                        "info"
                      );
                    }
                  }}
                  className="hover:bg-[#F9FAFB] cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-[#172033] hover:text-[#3478F6]">
                      {row.customerName}
                    </div>
                    {row.customerCode && (
                      <div className="text-[11px] text-[#667085]">{row.customerCode}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-[#475467]">
                    {row.phone ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#667085]" />
                        {row.phone}
                      </span>
                    ) : (
                      <span className="text-[#98A2B3]">No phone</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#EF4444]">
                    ₹{row.totalDueAmount.toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3.5 text-[#475467]">{row.oldestDueDate}</td>
                  <td className="px-4 py-3.5">{stageBadge(row)}</td>
                  <td className="px-4 py-3.5 text-[12px] text-[#667085]">
                    {row.invoiceCount > 0
                      ? `${row.invoiceCount} bill(s) • ${row.invoices[0]?.invoice_no}`
                      : "Opening Balance"}
                  </td>
                  <td
                    className="px-4 py-3.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <CustomButton
                        size="sm"
                        variant="secondary"
                        onClick={() => downloadCustomerDuePdf(row, bizInfo)}
                        title="Download PDF Bill"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </CustomButton>
                      <CustomButton
                        size="sm"
                        onClick={() => handleSendWhatsAppPdf(row)}
                        className="bg-[#10B981] hover:bg-[#059669] text-white"
                        title="Download PDF & Open WhatsApp Chat"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                        <ExternalLink className="h-3 w-3" />
                      </CustomButton>
                      {row.customerId && (
                        <CustomButton
                          size="sm"
                          variant="secondary"
                          onClick={() => setPaymentTarget(row)}
                        >
                          Receive
                        </CustomButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Customer Profile Popup / Drawer */}
      <CustomerDetailDrawer
        key={`due-prof-${profileCustomerId ?? "none"}`}
        open={profileOpen}
        customerId={profileCustomerId}
        initialTab="overview"
        onClose={() => setProfileOpen(false)}
        onEdit={() => setProfileOpen(false)}
        onRecordPayment={() => {
          const match = items.find((i) => i.customerId === profileCustomerId);
          setProfileOpen(false);
          if (match) setPaymentTarget(match);
        }}
      />

      {/* Record Payment Modal */}
      <CustomerPaymentModal
        key={`due-pay-${paymentTarget?.customerId ?? "none"}`}
        open={Boolean(paymentTarget?.customerId)}
        customerId={paymentTarget?.customerId ?? null}
        customerName={paymentTarget?.customerName ?? ""}
        outstandingBalance={paymentTarget?.totalDueAmount ?? 0}
        onClose={() => setPaymentTarget(null)}
        onSuccess={() => {
          void triggerSync();
          void refreshDues();
        }}
      />
    </PageContainer>
  );
}
