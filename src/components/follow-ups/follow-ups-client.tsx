"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Info,
  MessageCircle,
  Phone,
  Plus,
  Search,
  User,
} from "lucide-react";
import type {
  CustomerFollowUpSummary,
  FollowUpFilter,
  FollowUpStatus,
  FollowUpType,
  PaymentFollowUpsResult,
} from "@/lib/follow-ups-service";
import { buildWhatsAppClickToChatUrl, formatWhatsAppNumber } from "@/lib/whatsapp-util";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { CustomModal, useToast } from "@/components/ui/custom-modal";

const FILTER_TABS: Array<{ key: FollowUpFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "due_today", label: "Due Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "overdue", label: "Overdue" },
  { key: "upcoming", label: "Upcoming" },
  { key: "partial", label: "Partially Paid" },
  { key: "unpaid", label: "Unpaid" },
  { key: "follow_up_pending", label: "Follow-up Pending" },
  { key: "payment_promised", label: "Payment Promised" },
  { key: "completed", label: "Completed" },
];

function fmtInr(n: number): string {
  return `₹${Math.abs(Number(n || 0)).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function FollowUpsClient({
  initialData,
  businessName,
}: {
  initialData: PaymentFollowUpsResult;
  businessName: string;
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<PaymentFollowUpsResult>(initialData);
  const [activeView, setActiveView] = useState<"customers" | "reminders">("customers");
  const [filter, setFilter] = useState<FollowUpFilter>("all");
  const [search, setSearch] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [sortBy, setSortBy] = useState<"due_date" | "outstanding" | "last_follow_up">("due_date");
  const [loading, setLoading] = useState(false);

  // Customer Follow-up Detail Modal
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<Record<string, unknown> | null>(null);

  // Add Follow-up Modal
  const [addOpen, setAddOpen] = useState(false);
  const [fuCustomerId, setFuCustomerId] = useState("");
  const [fuInvoiceId, setFuInvoiceId] = useState("");
  const [fuType, setFuType] = useState<FollowUpType>("call");
  const [fuStatus, setFuStatus] = useState<FollowUpStatus>("contacted");
  const [fuMessage, setFuMessage] = useState("");
  const [fuDate, setFuDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fuNextDate, setFuNextDate] = useState("");

  // WhatsApp Modal
  const [waTarget, setWaTarget] = useState<{
    customer: CustomerFollowUpSummary;
    invoiceNo?: string;
    invoiceId?: string;
    amount: number;
    dueDate?: string | null;
    overdueDays: number;
  } | null>(null);
  const [waPhone, setWaPhone] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [waOpened, setWaOpened] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<Record<string, unknown> | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");

  // Read initial ?filter= from URL (e.g., from Dashboard Today Dues card)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const f = sp.get("filter") as FollowUpFilter | null;
    const v = sp.get("view");
    if (f && FILTER_TABS.some((t) => t.key === f)) setFilter(f);
    if (v === "reminders") setActiveView("reminders");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ filter, search, sortBy });
      if (customDate) params.set("customDate", customDate);
      const res = await fetch(`/api/follow-ups?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.data) setData(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, [filter, search, sortBy, customDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openCustomerDetail = async (customerId: string) => {
    setDetailCustomerId(customerId);
    const res = await fetch(`/api/follow-ups?customerId=${encodeURIComponent(customerId)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      setDetailData((await res.json()).detail);
    }
  };

  const openAddFollowUp = (c?: CustomerFollowUpSummary) => {
    setFuCustomerId(c?.customerId || data.customers[0]?.customerId || "");
    setFuInvoiceId(c?.invoices[0]?.id || "");
    setFuType("call");
    setFuStatus("contacted");
    setFuMessage("");
    setFuDate(new Date().toISOString().slice(0, 10));
    setFuNextDate(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
    setAddOpen(true);
  };

  const handleSaveFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuCustomerId || !fuMessage.trim()) {
      showToast("Customer and notes/message are required.", "error");
      return;
    }
    const res = await fetch("/api/follow-ups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add",
        customerId: fuCustomerId,
        invoiceId: fuInvoiceId || null,
        followUpType: fuType,
        status: fuStatus,
        message: fuMessage,
        followUpDate: fuDate,
        nextFollowUpDate: fuNextDate || null,
        idempotencyKey: `fu_${fuCustomerId}_${Date.now()}`,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to save follow-up", "error");
      return;
    }
    showToast("Follow-up logged in history.", "success");
    setAddOpen(false);
    void refresh();
    if (detailCustomerId === fuCustomerId) void openCustomerDetail(fuCustomerId);
  };

  const openWhatsAppReminder = (c: CustomerFollowUpSummary) => {
    const firstInv = c.invoices[0];
    const formatted = formatWhatsAppNumber(c.customerPhone || "");
    setWaPhone(formatted.valid ? formatted.display : c.customerPhone || "");
    setWaOpened(false);
    setWaError(null);
    const invLine = firstInv ? `Invoice No: *${firstInv.invoiceNo}*\n` : "";
    const dueLine = firstInv?.dueDate
      ? `Due Date: ${firstInv.dueDate}${firstInv.overdueDays > 0 ? ` (${firstInv.overdueDays} days overdue)` : ""}\n`
      : "";
    setWaMessage(
      `Namaste ${c.customerName} ji,\n\n` +
        `This is a gentle payment reminder from *${businessName}*.\n` +
        `${invLine}` +
        `Pending Amount: *${fmtInr(c.totalOutstanding)}*\n` +
        `${dueLine}\n` +
        `Kripya apna pending payment jald se jald clear karne ki kripa karein. Dhanyavaad!`
    );
    setWaTarget({
      customer: c,
      invoiceNo: firstInv?.invoiceNo,
      invoiceId: firstInv?.id,
      amount: c.totalOutstanding,
      dueDate: firstInv?.dueDate,
      overdueDays: c.overdueDays,
    });
  };

  const handleLaunchWhatsApp = async () => {
    if (!waTarget) return;
    const check = formatWhatsAppNumber(waPhone);
    if (!check.valid) {
      setWaError(check.error || "Enter a valid mobile number with country code.");
      return;
    }
    const url = buildWhatsAppClickToChatUrl(check.e164Digits, waMessage);
    window.open(url, "_blank", "noopener,noreferrer");
    setWaOpened(true);

    // Log prepared/opened attempt (NOT falsely marked delivered!)
    await fetch("/api/follow-ups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add",
        customerId: waTarget.customer.customerId,
        invoiceId: waTarget.invoiceId || null,
        followUpType: "whatsapp",
        status: "pending",
        whatsappStatus: "opened_by_user",
        message: waMessage,
        idempotencyKey: `wa_open_${waTarget.customer.customerId}_${Date.now()}`,
      }),
    });
    void refresh();
  };

  const handleConfirmWhatsAppSent = async () => {
    if (!waTarget) return;
    await fetch("/api/follow-ups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add",
        customerId: waTarget.customer.customerId,
        invoiceId: waTarget.invoiceId || null,
        followUpType: "whatsapp",
        status: "contacted",
        whatsappStatus: "sent_confirmed",
        message: `[User confirmed sent] ${waMessage}`,
        nextFollowUpDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        idempotencyKey: `wa_sent_${waTarget.customer.customerId}_${Date.now()}`,
      }),
    });
    showToast("Marked as sent/confirmed by user and scheduled next follow-up.", "success");
    setWaTarget(null);
    void refresh();
  };

  const totalRemindersCount =
    data.reminders.today.length + data.reminders.overdue.length;

  return (
    <PageContainer>
      <div className="space-y-5">
        <PageHeading
          title="Payment Follow-ups & Reminders"
          subtitle="Real-time date-wise customer dues, WhatsApp Click-to-Chat reminders & follow-up scheduler"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <CustomButton
                size="sm"
                variant={activeView === "reminders" ? "primary" : "secondary"}
                onClick={() =>
                  setActiveView(activeView === "reminders" ? "customers" : "reminders")
                }
              >
                <BellRing className="h-3.5 w-3.5" />
                Reminders ({totalRemindersCount})
              </CustomButton>
              <CustomButton size="sm" onClick={() => openAddFollowUp()}>
                <Plus className="h-3.5 w-3.5" /> Add Follow-up
              </CustomButton>
            </div>
          }
        />

        {/* In-App Reminder Notification Strip */}
        {(data.reminders.today.length > 0 || data.reminders.overdue.length > 0) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                You have <strong>{data.reminders.today.length}</strong> follow-up reminder(s) scheduled for today and{" "}
                <strong>{data.reminders.overdue.length}</strong> overdue reminder(s).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView("reminders")}
              className="font-semibold text-amber-800 underline cursor-pointer"
            >
              Open Reminder Scheduler →
            </button>
          </div>
        )}

        {/* 6 Clickable Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              key: "all" as FollowUpFilter,
              title: "Total Outstanding",
              amount: data.cards.totalOutstanding.amount,
              sub: `${data.cards.totalOutstanding.customerCount} customers • ${data.cards.totalOutstanding.invoiceCount} inv`,
            },
            {
              key: "due_today" as FollowUpFilter,
              title: "Today's Due",
              amount: data.cards.dueToday.amount,
              sub: `${data.cards.dueToday.customerCount} customers • ${data.cards.dueToday.invoiceCount} inv`,
            },
            {
              key: "yesterday" as FollowUpFilter,
              title: "Yesterday's Pending",
              amount: data.cards.yesterdayPending.amount,
              sub: `${data.cards.yesterdayPending.customerCount} customers • ${data.cards.yesterdayPending.invoiceCount} inv`,
            },
            {
              key: "overdue" as FollowUpFilter,
              title: "Overdue Amount",
              amount: data.cards.overdue.amount,
              sub: `${data.cards.overdue.customerCount} customers • ${data.cards.overdue.invoiceCount} inv`,
            },
            {
              key: "upcoming" as FollowUpFilter,
              title: "Upcoming Payments",
              amount: data.cards.upcoming.amount,
              sub: `${data.cards.upcoming.customerCount} customers • ${data.cards.upcoming.invoiceCount} inv`,
            },
            {
              key: "follow_up_pending" as FollowUpFilter,
              title: "Scheduled Today",
              amount: null,
              customVal: `${data.cards.scheduledToday.reminderCount} Tasks`,
              sub: `${data.cards.scheduledToday.customerCount} unique customer(s)`,
            },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => {
                if (card.title === "Scheduled Today") {
                  setActiveView("reminders");
                } else {
                  setActiveView("customers");
                  setFilter(card.key);
                }
              }}
              className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                filter === card.key && activeView === "customers"
                  ? "border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/20"
                  : "border-[#EAECF0] bg-white hover:border-slate-300"
              }`}
            >
              <div className="text-[11px] font-semibold text-[#667085]">{card.title}</div>
              <div className="mt-1 text-base font-bold text-[#172033]">
                {card.amount !== null ? fmtInr(card.amount) : card.customVal}
              </div>
              <div className="mt-0.5 text-[11px] text-[#667085]">{card.sub}</div>
            </button>
          ))}
        </div>

        {activeView === "reminders" ? (
          /* REMINDER SCHEDULER VIEW */
          <div className="space-y-4">
            {[
              { title: "Overdue Follow-up Reminders", list: data.reminders.overdue, tone: "red" as const },
              { title: "Today's Scheduled Follow-ups", list: data.reminders.today, tone: "orange" as const },
              { title: "Upcoming Scheduled Follow-ups", list: data.reminders.upcoming, tone: "blue" as const },
            ].map((grp) => (
              <div key={grp.title} className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#172033]">
                    {grp.title} ({grp.list.length})
                  </h3>
                  <CustomBadge tone={grp.tone}>{grp.list.length}</CustomBadge>
                </div>
                {grp.list.length === 0 ? (
                  <p className="text-xs text-[#667085]">No reminders in this bucket.</p>
                ) : (
                  <div className="divide-y divide-[#EAECF0]">
                    {grp.list.map((r) => (
                      <div key={String(r.id)} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                        <div>
                          <div className="font-semibold text-[#172033]">
                            {String(r.customer_name)}{" "}
                            {r.invoice_no ? <span className="font-mono text-[#667085]">({String(r.invoice_no)})</span> : null}
                          </div>
                          <div className="text-[#667085]">
                            Scheduled: {String(r.next_follow_up_date)} • {String(r.follow_up_type).toUpperCase()} • {String(r.message).slice(0, 80)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <CustomButton
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRescheduleTarget(r);
                              setRescheduleDate(String(r.next_follow_up_date || ""));
                            }}
                          >
                            <Calendar className="h-3.5 w-3.5" /> Reschedule
                          </CustomButton>
                          <CustomButton
                            size="sm"
                            onClick={async () => {
                              const res = await fetch("/api/follow-ups", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "complete", followUpId: r.id }),
                              });
                              if (res.ok) {
                                showToast("Reminder marked completed.", "success");
                                void refresh();
                              }
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                          </CustomButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* CUSTOMERS & DUES LIST */
          <div className="space-y-4">
            {/* Search, Filter Pills & Custom Date */}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="h-3.5 w-3.5 text-[#667085] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search customer, mobile, invoice #..."
                    className="h-9 w-full rounded-xl border border-[#EAECF0] pl-8 pr-3 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    aria-label="Filter by exact due date"
                    className="h-9 rounded-xl border border-[#EAECF0] px-2.5 text-xs"
                  />
                  {customDate && (
                    <button
                      type="button"
                      onClick={() => setCustomDate("")}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Clear Date
                    </button>
                  )}
                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as "due_date" | "outstanding" | "last_follow_up")
                    }
                    className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
                  >
                    <option value="due_date">Sort: Due Date</option>
                    <option value="outstanding">Sort: Outstanding Amount</option>
                    <option value="last_follow_up">Sort: Last Follow-up</option>
                  </select>
                </div>
              </div>

              {data.customDateSummary && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs text-indigo-900">
                  Selected Date <strong>{customDate}</strong>:{" "}
                  <strong>{data.customDateSummary.customerCount}</strong> unique customer(s),{" "}
                  <strong>{data.customDateSummary.invoiceCount}</strong> invoice(s), Total Outstanding:{" "}
                  <strong>{fmtInr(data.customDateSummary.amount)}</strong>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {FILTER_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFilter(t.key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      filter === t.key
                        ? "bg-[#172033] text-white"
                        : "bg-[#F7F8FA] text-[#667085] hover:bg-slate-200/60"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Customer Table */}
            <div className="overflow-hidden rounded-2xl border border-[#EAECF0] bg-white">
              {loading ? (
                <div className="p-8 text-center text-xs text-[#667085]">Loading dues &amp; follow-ups...</div>
              ) : data.customers.length === 0 ? (
                <EmptyState
                  title="No pending dues matching filters"
                  description="Paid and cancelled invoices are automatically excluded."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#EAECF0]">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold">Customer</th>
                        <th className="px-4 py-3 text-right font-semibold">Outstanding</th>
                        <th className="px-4 py-3 text-right font-semibold">Pending Inv</th>
                        <th className="px-4 py-3 text-left font-semibold">Oldest Due / Overdue</th>
                        <th className="px-4 py-3 text-left font-semibold">Last / Next Follow-up</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECF0]">
                      {data.customers.map((c) => (
                        <tr key={c.customerId} className="hover:bg-[#F7F8FA]/60">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => void openCustomerDetail(c.customerId)}
                              className="text-left font-bold text-[#172033] hover:text-indigo-600 cursor-pointer"
                            >
                              {c.customerName}
                            </button>
                            <div className="text-[11px] text-[#667085]">
                              {c.customerPhone || "No mobile number"}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#172033]">
                            {fmtInr(c.totalOutstanding)}
                          </td>
                          <td className="px-4 py-3 text-right text-[#475467]">
                            {c.pendingInvoicesCount}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-[#172033]">{c.oldestDueDate || "No due date"}</div>
                            {c.overdueDays > 0 && (
                              <CustomBadge tone="red">{c.overdueDays}d overdue</CustomBadge>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-[#475467]">
                              Last: {c.lastFollowUpDate || "Never"}{" "}
                              {c.lastFollowUpStatus ? `(${c.lastFollowUpStatus})` : ""}
                            </div>
                            {c.nextFollowUpDate && (
                              <div className="text-[11px] text-indigo-600">
                                Next: {c.nextFollowUpDate}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                title="WhatsApp Reminder"
                                onClick={() => openWhatsAppReminder(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddFollowUp(c)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#EAECF0] px-2.5 py-1 text-[11px] font-semibold text-[#172033] hover:bg-[#F7F8FA]"
                              >
                                <Phone className="h-3 w-3" /> Log Follow-up
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Customer Follow-up Profile Modal */}
      <CustomModal
        open={Boolean(detailCustomerId)}
        onClose={() => {
          setDetailCustomerId(null);
          setDetailData(null);
        }}
        title={
          detailData
            ? String((detailData.customer as Record<string, unknown>).name || "Customer Profile")
            : "Customer Follow-up Profile"
        }
        maxWidthClass="max-w-3xl"
      >
        {!detailData ? (
          <div className="py-8 text-center text-xs text-[#667085]">Loading profile...</div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F7F8FA] p-3">
              <div>
                <div className="text-[#667085]">Total Billed</div>
                <div className="font-bold text-[#172033]">
                  {fmtInr(Number((detailData.ledgerSummary as Record<string, number>).totalBilled))}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Total Paid</div>
                <div className="font-bold text-emerald-700">
                  {fmtInr(Number((detailData.ledgerSummary as Record<string, number>).totalPaid))}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Outstanding</div>
                <div className="font-bold text-rose-700">
                  {fmtInr(Number((detailData.ledgerSummary as Record<string, number>).currentBalance))}
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-[#172033] mb-2">Pending Invoices</h4>
              <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
                <table className="w-full">
                  <thead className="bg-[#F7F8FA]">
                    <tr>
                      <th className="px-3 py-2 text-left">Invoice #</th>
                      <th className="px-3 py-2 text-left">Due Date</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {(detailData.invoices as Array<Record<string, unknown>>).map((inv) => (
                      <tr key={String(inv.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">{String(inv.invoice_no)}</td>
                        <td className="px-3 py-2">{String(inv.due_date || "—")}</td>
                        <td className="px-3 py-2 text-right">{fmtInr(Number(inv.total_amount))}</td>
                        <td className="px-3 py-2 text-right font-bold">{fmtInr(Number(inv.outstanding_amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-[#172033] mb-2 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" /> Follow-up History
              </h4>
              <div className="divide-y divide-[#EAECF0] rounded-xl border border-[#EAECF0] max-h-56 overflow-y-auto">
                {(detailData.followUps as Array<Record<string, unknown>>).length === 0 ? (
                  <div className="p-4 text-center text-[#667085]">No follow-ups recorded yet.</div>
                ) : (
                  (detailData.followUps as Array<Record<string, unknown>>).map((f) => (
                    <div key={String(f.id)} className="px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#172033] uppercase">
                          {String(f.follow_up_type)} • {String(f.status)}
                          {f.whatsapp_status ? ` (${String(f.whatsapp_status)})` : ""}
                        </span>
                        <span className="text-[#667085]">{String(f.follow_up_date)}</span>
                      </div>
                      <p className="mt-0.5 text-[#475467]">{String(f.message)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </CustomModal>

      {/* Add Follow-up Modal */}
      <CustomModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Log Customer Payment Follow-up"
      >
        <form onSubmit={handleSaveFollowUp} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Type</label>
              <select value={fuType} onChange={(e) => setFuType(e.target.value as FollowUpType)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3">
                <option value="call">Phone Call</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="in_person">In-person Visit</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Status</label>
              <select value={fuStatus} onChange={(e) => setFuStatus(e.target.value as FollowUpStatus)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3">
                <option value="pending">Pending</option>
                <option value="contacted">Contacted</option>
                <option value="payment_promised">Payment Promised</option>
                <option value="no_response">No Response</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Follow-up Date</label>
              <input type="date" value={fuDate} onChange={(e) => setFuDate(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Next Follow-up Date</label>
              <input type="date" value={fuNextDate} onChange={(e) => setFuNextDate(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#667085] mb-1">Message / Notes *</label>
            <textarea rows={3} required value={fuMessage} onChange={(e) => setFuMessage(e.target.value)} placeholder="Customer promised payment by Friday..." className="w-full rounded-xl border border-[#EAECF0] p-2.5" />
          </div>
          <div className="flex justify-end gap-2">
            <CustomButton type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</CustomButton>
            <CustomButton type="submit">Save Follow-up</CustomButton>
          </div>
        </form>
      </CustomModal>

      {/* WhatsApp Reminder Modal */}
      <CustomModal
        open={Boolean(waTarget)}
        onClose={() => setWaTarget(null)}
        title={`WhatsApp Payment Reminder — ${waTarget?.customer.customerName || ""}`}
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-start gap-2 text-emerald-900">
            <Info className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              WhatsApp Click-to-Chat opens WhatsApp with this pre-filled reminder. <strong>You must press Send inside WhatsApp</strong>. Delivery is not automatic.
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#667085] mb-1">Mobile Number (with Country Code)</label>
            <input type="tel" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="+91 98765 43210" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3 font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-[#667085] mb-1">Editable Hindi/English Reminder</label>
            <textarea rows={7} value={waMessage} onChange={(e) => setWaMessage(e.target.value)} className="w-full rounded-xl border border-[#EAECF0] p-3" />
          </div>
          {waError && <div className="text-rose-600 font-semibold">{waError}</div>}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {waOpened ? (
              <CustomButton type="button" onClick={() => void handleConfirmWhatsAppSent()}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm I Pressed Send
              </CustomButton>
            ) : <span />}
            <div className="flex gap-2">
              <CustomButton type="button" variant="secondary" onClick={() => setWaTarget(null)}>Close</CustomButton>
              <CustomButton type="button" onClick={() => void handleLaunchWhatsApp()} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp <ExternalLink className="h-3 w-3" />
              </CustomButton>
            </div>
          </div>
        </div>
      </CustomModal>

      {/* Reschedule Modal */}
      <CustomModal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Payment Reminder"
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#667085] mb-1">New Follow-up Date</label>
            <input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          </div>
          <div className="flex justify-end gap-2">
            <CustomButton type="button" variant="secondary" onClick={() => setRescheduleTarget(null)}>Cancel</CustomButton>
            <CustomButton
              type="button"
              onClick={async () => {
                if (!rescheduleTarget || !rescheduleDate) return;
                const res = await fetch("/api/follow-ups", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "reschedule",
                    followUpId: rescheduleTarget.id,
                    nextFollowUpDate: rescheduleDate,
                  }),
                });
                if (res.ok) {
                  showToast("Reminder rescheduled.", "success");
                  setRescheduleTarget(null);
                  void refresh();
                }
              }}
            >
              Save Schedule
            </CustomButton>
          </div>
        </div>
      </CustomModal>
    </PageContainer>
  );
}
