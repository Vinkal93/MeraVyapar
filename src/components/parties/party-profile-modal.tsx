"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  History,
  MessageSquarePlus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Upload,
  User,
  X,
} from "lucide-react";
import type { PartyProfileResult, PartyType } from "@/lib/party-profile-service";
import { TransactionDetailsModal } from "@/components/transactions/transaction-details-modal";
import { ConfirmDialog, useToast } from "@/components/ui/custom-modal";

type ProfileTab =
  | "overview"
  | "transactions"
  | "invoices"
  | "payments"
  | "outstanding"
  | "ledger"
  | "credit"
  | "documents"
  | "notes"
  | "activity";

const PROFILE_TABS: Array<{ key: ProfileTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "transactions", label: "Transactions" },
  { key: "invoices", label: "Invoices / Bills" },
  { key: "payments", label: "Payments" },
  { key: "outstanding", label: "Outstanding" },
  { key: "ledger", label: "Ledger" },
  { key: "credit", label: "Credit Profile" },
  { key: "documents", label: "Documents" },
  { key: "notes", label: "Notes & Follow-ups" },
  { key: "activity", label: "Activity History" },
];

function fmtInr(n: number): string {
  return `₹${Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PartyProfileModal({
  open,
  partyType,
  partyId,
  onClose,
  onUpdated,
}: {
  open: boolean;
  partyType: PartyType;
  partyId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<ProfileTab>("overview");
  const [profile, setProfile] = useState<PartyProfileResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [txTarget, setTxTarget] = useState<{ id: string; category: string } | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState(false);

  // Credit form state
  const [creditLimit, setCreditLimit] = useState("0");
  const [maxCreditDays, setMaxCreditDays] = useState("30");
  const [warningThresholdPct, setWarningThresholdPct] = useState("80");
  const [blockCreditSales, setBlockCreditSales] = useState(false);
  const [paymentTerms, setPaymentTerms] = useState("Net 30");

  // Note form state
  const [noteContent, setNoteContent] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  // Doc form state
  const [docTitle, setDocTitle] = useState("");
  const [docFileName, setDocFileName] = useState("");

  const loadProfile = useCallback(async () => {
    if (!open || !partyId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/party-profile?partyType=${partyType}&partyId=${encodeURIComponent(partyId)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load profile");
      const p = json.profile as PartyProfileResult;
      setProfile(p);
      setCreditLimit(String(p.creditProfile.creditLimit));
      setMaxCreditDays(String(p.creditProfile.maxCreditDays));
      setWarningThresholdPct(String(p.creditProfile.warningThresholdPct));
      setBlockCreditSales(p.creditProfile.blockCreditSales);
      setPaymentTerms(p.creditProfile.paymentTerms);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load profile", "error");
    } finally {
      setLoading(false);
    }
  }, [open, partyType, partyId, showToast]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  if (!open) return null;

  const saveCredit = async () => {
    if (!partyId) return;
    const res = await fetch("/api/party-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_credit",
        partyType,
        partyId,
        creditLimit: Number(creditLimit || 0),
        maxCreditDays: Number(maxCreditDays || 30),
        warningThresholdPct: Number(warningThresholdPct || 80),
        blockCreditSales,
        paymentTerms,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to update credit settings", "error");
      return;
    }
    setProfile(json.profile);
    showToast("Credit profile updated.", "success");
    onUpdated?.();
  };

  const submitNote = async () => {
    if (!partyId || !noteContent.trim()) return;
    const res = await fetch("/api/party-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_note",
        partyType,
        partyId,
        content: noteContent,
        followUpDate: followUpDate || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to add note", "error");
      return;
    }
    setProfile(json.profile);
    setNoteContent("");
    setFollowUpDate("");
    showToast("Note added.", "success");
  };

  const submitDocument = async () => {
    if (!partyId || !docTitle.trim() || !docFileName.trim()) return;
    const res = await fetch("/api/party-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_document",
        partyType,
        partyId,
        title: docTitle,
        fileName: docFileName,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to add document", "error");
      return;
    }
    setProfile(json.profile);
    setDocTitle("");
    setDocFileName("");
    showToast("Document linked.", "success");
  };

  const exportLedgerCsv = () => {
    if (!profile) return;
    const lines = [
      ["Date", "Voucher #", "Particular", "Debit", "Credit", "Running Balance"].join(","),
      ...profile.ledger.map((l) =>
        [l.date, l.voucherNo, `"${l.particular}"`, l.debit, l.credit, l.runningBalance].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${profile.header.name.replace(/\s+/g, "-")}-Ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900">
                  {profile?.header.name || "Party Profile"}
                </h3>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 uppercase">
                  {partyType}
                </span>
                {profile && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      profile.header.isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {profile.header.isActive ? "Active" : "Archived"}
                  </span>
                )}
              </div>
              {profile && (
                <p className="mt-0.5 text-xs text-slate-500">
                  {[
                    profile.header.partyCode && `Code: ${profile.header.partyCode}`,
                    profile.header.phone && `Ph: ${profile.header.phone}`,
                    profile.header.email,
                    profile.header.gstin && `GSTIN: ${profile.header.gstin}`,
                  ]
                    .filter(Boolean)
                    .join(" • ") || "No contact metadata"}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {profile && (
              <button
                type="button"
                onClick={() => setArchiveConfirm(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {profile.header.isActive ? <Archive className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                {profile.header.isActive ? "Archive" : "Restore"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 8 Profile KPIs */}
        {profile && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 px-6 py-3 border-b border-slate-100 bg-white">
            {[
              { label: partyType === "customer" ? "Total Sales" : "Total Purchases", val: fmtInr(profile.kpis.totalVolume) },
              { label: partyType === "customer" ? "Received" : "Paid", val: fmtInr(profile.kpis.totalPayments) },
              { label: "Outstanding", val: fmtInr(profile.kpis.totalOutstanding) },
              { label: "Overdue", val: fmtInr(profile.kpis.overdueAmount) },
              { label: "Advance", val: fmtInr(profile.kpis.advanceBalance) },
              { label: "Txns", val: String(profile.kpis.totalTransactions) },
              { label: "Last Txn", val: profile.kpis.lastTransactionDate || "—" },
              { label: "Avg Delay", val: `${profile.kpis.avgPaymentDelayDays}d` },
            ].map((k, idx) => (
              <div key={idx} className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
                <div className="text-[10px] font-medium text-slate-500">{k.label}</div>
                <div className="mt-0.5 text-xs font-bold text-slate-900 truncate">{k.val}</div>
              </div>
            ))}
          </div>
        )}

        {/* 10 Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto px-6 py-2 border-b border-slate-100 bg-slate-50/40">
          {PROFILE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tab === t.key ? "bg-[#172033] text-white" : "text-slate-600 hover:bg-slate-200/60"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading || !profile ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading party profile...</div>
          ) : tab === "overview" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-slate-900 border-b border-slate-100 pb-2">Address &amp; Tax Details</h4>
                <p><span className="text-slate-500">Contact Person:</span> {profile.header.contactPerson || "—"}</p>
                <p><span className="text-slate-500">Billing Address:</span> {profile.header.billingAddress || "—"}</p>
                <p><span className="text-slate-500">Shipping Address:</span> {profile.header.shippingAddress || "—"}</p>
                <p><span className="text-slate-500">State / PIN:</span> {[profile.header.state, profile.header.pinCode].filter(Boolean).join(" - ") || "—"}</p>
                <p><span className="text-slate-500">Category:</span> {profile.header.businessCategory || "—"}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="font-bold text-slate-900 border-b border-slate-100 pb-2">Credit Health Summary</h4>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status</span>
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${
                    profile.creditProfile.warningStatus === "Within Limit"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-700"
                  }`}>
                    {profile.creditProfile.warningStatus}
                  </span>
                </div>
                <p><span className="text-slate-500">Credit Limit:</span> {fmtInr(profile.creditProfile.creditLimit)}</p>
                <p><span className="text-slate-500">Utilization:</span> {profile.creditProfile.creditUtilizationPct}%</p>
                <p><span className="text-slate-500">Payment Reliability:</span> {profile.creditProfile.paymentReliabilityPct}% on-time</p>
                <p><span className="text-slate-500">Oldest Open Bill:</span> {profile.creditProfile.oldestOutstandingDate || "None"}</p>
              </div>
            </div>
          ) : tab === "transactions" || tab === "invoices" || tab === "payments" || tab === "outstanding" ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Date</th>
                    <th className="px-3 py-2 text-left font-semibold">Voucher #</th>
                    <th className="px-3 py-2 text-left font-semibold">Type</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                    <th className="px-3 py-2 text-right font-semibold">Paid</th>
                    <th className="px-3 py-2 text-right font-semibold">Pending</th>
                    <th className="px-3 py-2 text-left font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profile.transactions
                    .filter((tx) => {
                      if (tab === "invoices") return tx.category === "sale" || tx.category === "purchase";
                      if (tab === "payments") return tx.category === "customer_payment" || tx.category === "supplier_payment";
                      if (tab === "outstanding") return tx.pendingAmount > 0;
                      return true;
                    })
                    .map((tx) => (
                      <tr
                        key={tx.id}
                        onClick={() => setTxTarget({ id: tx.id, category: tx.category })}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-3 py-2">{tx.date}</td>
                        <td className="px-3 py-2 font-mono font-semibold text-indigo-700">{tx.voucherNo}</td>
                        <td className="px-3 py-2">{tx.type}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtInr(tx.amount)}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtInr(tx.paidAmount)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">{fmtInr(tx.pendingAmount)}</td>
                        <td className="px-3 py-2 uppercase text-[11px]">{tx.status}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : tab === "ledger" ? (
            <div className="space-y-3">
              <div className="flex justify-end gap-2">
                <button type="button" onClick={exportLedgerCsv} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50">
                  <Printer className="h-3.5 w-3.5" /> Print Ledger
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Date</th>
                      <th className="px-3 py-2 text-left font-semibold">Voucher #</th>
                      <th className="px-3 py-2 text-left font-semibold">Particular</th>
                      <th className="px-3 py-2 text-right font-semibold">Debit</th>
                      <th className="px-3 py-2 text-right font-semibold">Credit</th>
                      <th className="px-3 py-2 text-right font-semibold">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2">{l.date}</td>
                        <td className="px-3 py-2 font-mono">{l.voucherNo}</td>
                        <td className="px-3 py-2">{l.particular}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.debit > 0 ? fmtInr(l.debit) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.credit > 0 ? fmtInr(l.credit) : "—"}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{fmtInr(l.runningBalance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab === "credit" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-indigo-600" /> Credit Control Settings
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Credit Limit (₹)</label>
                    <input type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Max Credit Days</label>
                    <input type="number" value={maxCreditDays} onChange={(e) => setMaxCreditDays(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warning Threshold (%)</label>
                    <input type="number" value={warningThresholdPct} onChange={(e) => setWarningThresholdPct(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Terms</label>
                    <input type="text" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3" />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input type="checkbox" checked={blockCreditSales} onChange={(e) => setBlockCreditSales(e.target.checked)} className="h-4 w-4" />
                  Block New Credit Sales when limit exceeded
                </label>
                <div>
                  <button type="button" onClick={() => void saveCredit()} className="rounded-lg bg-[#172033] px-4 py-2 font-semibold text-white hover:bg-slate-800">
                    Save Credit Policy
                  </button>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-600" /> Verified Transaction Credit Telemetry
                </h4>
                <p><span className="text-slate-500">Current Outstanding:</span> <strong>{fmtInr(profile.kpis.totalOutstanding)}</strong></p>
                <p><span className="text-slate-500">Credit Utilization:</span> <strong>{profile.creditProfile.creditUtilizationPct}%</strong></p>
                <p><span className="text-slate-500">Overdue Invoices:</span> <strong>{profile.creditProfile.overdueCount}</strong></p>
                <p><span className="text-slate-500">Payment Reliability:</span> <strong>{profile.creditProfile.paymentReliabilityPct}%</strong> (derived strictly from recorded invoices &amp; due dates)</p>
              </div>
            </div>
          ) : tab === "documents" ? (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <input type="text" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document title (e.g. GST Certificate)" className="h-9 rounded-lg border border-slate-200 px-3 w-64" />
                <input type="text" value={docFileName} onChange={(e) => setDocFileName(e.target.value)} placeholder="File name (e.g. gst-cert.pdf)" className="h-9 rounded-lg border border-slate-200 px-3 w-56" />
                <button type="button" onClick={() => void submitDocument()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#172033] px-4 py-2 font-semibold text-white">
                  <Upload className="h-3.5 w-3.5" /> Add Document
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {profile.documents.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">No documents attached yet.</div>
                ) : (
                  profile.documents.map((d) => (
                    <div key={String(d.id)} className="flex items-center justify-between px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-indigo-600" />
                        <div>
                          <div className="font-semibold text-slate-900">{String(d.title)}</div>
                          <div className="text-[11px] text-slate-500">{String(d.file_name)}</div>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400">{String(d.created_at)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : tab === "notes" ? (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <input type="text" value={noteContent} onChange={(e) => setNoteContent(e.target.value)} placeholder="Add follow-up note or payment reminder..." className="h-9 flex-1 min-w-[220px] rounded-lg border border-slate-200 px-3" />
                <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="h-9 rounded-lg border border-slate-200 px-3" />
                <button type="button" onClick={() => void submitNote()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#172033] px-4 py-2 font-semibold text-white">
                  <MessageSquarePlus className="h-3.5 w-3.5" /> Add Note
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {profile.notes.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">No notes or follow-ups recorded.</div>
                ) : (
                  profile.notes.map((n) => (
                    <div key={String(n.id)} className="px-4 py-3">
                      <div className="font-medium text-slate-900">{String(n.content)}</div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        By {String(n.created_by_name || "Staff")} • {String(n.created_at)}
                        {n.follow_up_date ? ` • Follow-up: ${String(n.follow_up_date)}` : ""}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
              {profile.activityHistory.length === 0 ? (
                <div className="p-6 text-center text-slate-500">No audit activity recorded yet.</div>
              ) : (
                profile.activityHistory.map((a) => (
                  <div key={String(a.id)} className="flex items-center justify-between px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <History className="h-3.5 w-3.5 text-slate-400" />
                      <span>{String(a.description)}</span>
                    </div>
                    <span className="text-[11px] text-slate-400">{String(a.created_at)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <TransactionDetailsModal
        open={Boolean(txTarget)}
        id={txTarget?.id ?? null}
        category={txTarget?.category ?? null}
        onClose={() => setTxTarget(null)}
      />

      <ConfirmDialog
        open={archiveConfirm}
        title={profile?.header.isActive ? `Archive ${partyType}?` : `Restore ${partyType}?`}
        message={
          profile?.header.isActive
            ? "Archiving preserves all historical invoices and ledger entries while hiding this party from active selection."
            : "This party will be restored to active status."
        }
        confirmLabel={profile?.header.isActive ? "Archive" : "Restore"}
        onClose={() => setArchiveConfirm(false)}
        onConfirm={async () => {
          if (!partyId || !profile) return;
          const res = await fetch("/api/party-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "toggle_active",
              partyType,
              partyId,
              isActive: !profile.header.isActive,
            }),
          });
          if (res.ok) {
            setProfile((await res.json()).profile);
            onUpdated?.();
          }
          setArchiveConfirm(false);
        }}
      />
    </div>
  );
}
