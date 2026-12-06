"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft, FileCheck2, Plus, Printer, Search, Send, XCircle } from "lucide-react";
import { CustomBadge, CustomButton, EmptyState } from "@/components/ui/primitives";
import { ConfirmDialog, CustomModal, useToast } from "@/components/ui/custom-modal";
import { notifyDataChanged } from "@/components/app/live-sync-provider";

export function QuotationsPanel({
  onConverted,
}: {
  onConverted?: (invoiceId: string) => void;
}) {
  const { showToast } = useToast();
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [convertTarget, setConvertTarget] = useState<Record<string, unknown> | null>(null);

  // Create form
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  );
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemRate, setItemRate] = useState("");
  const [itemGst, setItemGst] = useState("18");
  const [terms, setTerms] = useState("Valid for 15 days from quotation date.");

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter, search });
      const res = await fetch(`/api/quotations?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setItems(json.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    void loadQuotations();
  }, [loadQuotations]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !itemName.trim() || Number(itemRate) <= 0) {
      showToast("Customer name, item description and rate are required.", "error");
      return;
    }
    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        customerName,
        customerPhone,
        validUntil,
        terms,
        items: [
          {
            productName: itemName,
            quantity: Number(itemQty || 1),
            unitPrice: Number(itemRate || 0),
            gstRate: Number(itemGst || 0),
          },
        ],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Failed to create quotation", "error");
      return;
    }
    showToast("Quotation created (no stock or accounting impact until converted).", "success");
    setCreateOpen(false);
    setCustomerName("");
    setCustomerPhone("");
    setItemName("");
    setItemRate("");
    void loadQuotations();
  };

  const updateStatus = async (quotationId: string, status: string) => {
    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status", quotationId, status }),
    });
    if (res.ok) {
      showToast(`Quotation marked as ${status}.`, "success");
      void loadQuotations();
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error || "Failed to update status", "error");
    }
  };

  const handleConvert = async () => {
    if (!convertTarget) return;
    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "convert",
        quotationId: convertTarget.id,
        paymentMethod: "credit",
        amountReceived: 0,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Conversion failed", "error");
      setConvertTarget(null);
      return;
    }
    showToast(`Converted to Invoice ${json.invoice?.invoiceNo || ""}!`, "success");
    setConvertTarget(null);
    notifyDataChanged("quotation_converted");
    void loadQuotations();
    if (json.invoice?.invoiceId) {
      onConverted?.(json.invoice.invoiceId);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quotation # or customer..."
              className="h-9 rounded-xl border border-[#EAECF0] pl-8 pr-3 text-xs w-60"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="accepted">Accepted</option>
            <option value="converted">Converted</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <CustomButton size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> New Quotation
        </CustomButton>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#EAECF0] bg-white">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#667085]">Loading quotations...</div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No quotations yet"
            description="Create a quotation to send an estimate to customers without affecting stock or accounting."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F7F8FA] text-[#667085] border-b border-[#EAECF0]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Quotation #</th>
                  <th className="px-4 py-3 text-left font-semibold">Date</th>
                  <th className="px-4 py-3 text-left font-semibold">Valid Until</th>
                  <th className="px-4 py-3 text-left font-semibold">Customer</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {items.map((q) => {
                  const st = String(q.status || "draft");
                  return (
                    <tr key={String(q.id)} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-[#172033]">
                        {String(q.quotation_no)}
                      </td>
                      <td className="px-4 py-3 text-[#475467]">{String(q.quotation_date)}</td>
                      <td className="px-4 py-3 text-[#475467]">{String(q.valid_until || "—")}</td>
                      <td className="px-4 py-3 font-medium text-[#172033]">{String(q.customer_name)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#172033]">
                        ₹{Number(q.total_amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3">
                        <CustomBadge
                          tone={
                            st === "converted" || st === "accepted"
                              ? "green"
                              : st === "cancelled" || st === "rejected"
                              ? "red"
                              : "blue"
                          }
                        >
                          {st.toUpperCase()}
                        </CustomBadge>
                        {q.converted_invoice_no ? (
                          <div className="text-[10px] text-emerald-700 mt-0.5">
                            → {String(q.converted_invoice_no)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {st === "draft" && (
                            <button
                              type="button"
                              onClick={() => void updateStatus(String(q.id), "sent")}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                            >
                              <Send className="h-3 w-3" /> Send
                            </button>
                          )}
                          {(st === "draft" || st === "sent" || st === "viewed") && (
                            <button
                              type="button"
                              onClick={() => void updateStatus(String(q.id), "accepted")}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <FileCheck2 className="h-3 w-3" /> Accept
                            </button>
                          )}
                          {st !== "converted" && st !== "cancelled" && st !== "rejected" && (
                            <button
                              type="button"
                              onClick={() => setConvertTarget(q)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#172033] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              <ArrowRightLeft className="h-3 w-3" /> Convert to Invoice
                            </button>
                          )}
                          {st !== "converted" && st !== "cancelled" && (
                            <button
                              type="button"
                              onClick={() => void updateStatus(String(q.id), "cancelled")}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              <XCircle className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CustomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Sales Quotation"
        subtitle="Creates an estimate only — zero stock or accounting impact until converted."
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Customer / Prospect *</label>
              <input type="text" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Phone</label>
              <input type="text" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-semibold text-[#667085] mb-1">Item / Description *</label>
              <input type="text" required value={itemName} onChange={(e) => setItemName(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Valid Until</label>
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Qty</label>
              <input type="number" min="1" value={itemQty} onChange={(e) => setItemQty(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">Rate (₹) *</label>
              <input type="number" required min="1" value={itemRate} onChange={(e) => setItemRate(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
            <div>
              <label className="block font-semibold text-[#667085] mb-1">GST %</label>
              <input type="number" min="0" max="28" value={itemGst} onChange={(e) => setItemGst(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#667085] mb-1">Terms &amp; Conditions</label>
            <input type="text" value={terms} onChange={(e) => setTerms(e.target.value)} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</CustomButton>
            <CustomButton type="submit">Save Quotation</CustomButton>
          </div>
        </form>
      </CustomModal>

      <ConfirmDialog
        open={Boolean(convertTarget)}
        title="Convert Quotation to Sales Invoice?"
        message={`This will post a confirmed sales invoice for ${String(convertTarget?.quotation_no || "")} and update inventory & double-entry accounting ledgers.`}
        confirmLabel="Convert & Post Invoice"
        onClose={() => setConvertTarget(null)}
        onConfirm={() => void handleConvert()}
      />
    </div>
  );
}
