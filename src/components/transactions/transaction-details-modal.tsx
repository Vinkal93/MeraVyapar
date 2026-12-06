"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Package,
  Printer,
  Scale,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";

export interface TransactionDetailModalProps {
  open: boolean;
  id: string | null;
  category: string | null;
  onClose: () => void;
  onNavigate?: (href: string) => void;
}

interface TransactionDetailResponse {
  category: string;
  header: Record<string, unknown> | null;
  items: Array<Record<string, unknown>>;
  paymentHistory?: Array<Record<string, unknown>>;
  inventoryMovements?: Array<Record<string, unknown>>;
  ledgerEntries: Array<Record<string, unknown>>;
  journalSummary?: {
    totalDebit: number;
    totalCredit: number;
    isBalanced: boolean;
    entryCount: number;
  };
  auditLogs?: Array<Record<string, unknown>>;
}

function fmtInr(v: unknown): string {
  const n = Number(v || 0);
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function TransactionDetailsModal({
  open,
  id,
  category,
  onClose,
  onNavigate,
}: TransactionDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<TransactionDetailResponse | null>(null);

  useEffect(() => {
    if (!open || !id || !category) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetch(
      `/api/transactions?mode=detail&id=${encodeURIComponent(id)}&category=${encodeURIComponent(
        category
      )}`
    )
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load transaction details");
        if (active) setDetail(data.detail);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load details");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, id, category]);

  if (!open) return null;

  const h = detail?.header || {};
  const refNo = String(
    h.invoice_no || h.bill_no || h.voucher_no || h.reference_no || h.return_no || id || ""
  );
  const txDate = String(
    h.invoice_date || h.bill_date || h.voucher_date || h.payment_date || h.return_date || h.expense_date || ""
  );
  const partyName = String(
    h.customer_name || h.supplier_name || h.title || h.narration || h.voucher_type || "Transaction"
  );
  const status = String(h.payment_status || h.status || "posted");
  const totalAmount = Number(h.total_amount ?? h.amount ?? 0);
  const subtotal = Number(h.subtotal ?? totalAmount);
  const discountAmount = Number(h.discount_amount ?? 0);
  const taxAmount = Number(h.tax_amount ?? 0);
  const paidAmount = Number(h.paid_amount ?? (category === "customer_payment" || category === "supplier_payment" ? totalAmount : 0));
  const balanceDue = Number(h.balance_due ?? Math.max(0, totalAmount - paidAmount));

  const partyHref =
    category === "sale" || category === "customer_payment" || category === "sales_return"
      ? "/customers"
      : category === "purchase" || category === "supplier_payment" || category === "purchase_return"
      ? "/suppliers"
      : "/accounts";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* 1. Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 capitalize">
                <FileText className="h-3.5 w-3.5" />
                {(category || "").replace("_", " ")}
              </span>
              <span className="text-base font-bold text-slate-900">{refNo}</span>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 uppercase">
                {status}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {partyName} {txDate ? `• ${txDate}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right mr-2">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Total Amount
              </div>
              <div className="text-lg font-bold text-slate-900">{fmtInr(totalAmount)}</div>
            </div>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading full transaction, inventory &amp; accounting records...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          ) : !detail?.header ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Transaction record not found.
            </div>
          ) : (
            <>
              {/* 2. Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-[11px] text-slate-500 font-medium">Subtotal</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">{fmtInr(subtotal)}</div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-[11px] text-slate-500 font-medium">Discount</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">{fmtInr(discountAmount)}</div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="text-[11px] text-slate-500 font-medium">Tax / GST</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">{fmtInr(taxAmount)}</div>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="text-[11px] text-emerald-700 font-medium">Paid</div>
                  <div className="mt-0.5 text-sm font-bold text-emerald-800">{fmtInr(paidAmount)}</div>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <div className="text-[11px] text-amber-700 font-medium">Balance Due</div>
                  <div className="mt-0.5 text-sm font-bold text-amber-800">{fmtInr(balanceDue)}</div>
                </div>
              </div>

              {/* 3. Line Items */}
              {detail.items.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <Package className="h-3.5 w-3.5" /> Line Items ({detail.items.length})
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Item</th>
                          <th className="px-3 py-2 text-right font-semibold">Qty</th>
                          <th className="px-3 py-2 text-right font-semibold">Rate</th>
                          <th className="px-3 py-2 text-right font-semibold">Tax</th>
                          <th className="px-3 py-2 text-right font-semibold">Line Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.items.map((item, idx) => (
                          <tr key={String(item.id || idx)}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {String(item.product_name || item.description || "Item")}
                              {item.sku ? (
                                <span className="ml-1.5 text-[11px] text-slate-400">
                                  ({String(item.sku)})
                                </span>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-700">
                              {Number(item.quantity || 0)} {String(item.unit || "")}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-700">
                              {fmtInr(item.unit_price ?? item.unit_cost ?? 0)}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-700">
                              {fmtInr(item.tax_amount ?? 0)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900">
                              {fmtInr(item.line_total ?? item.total_amount ?? 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. Payment History */}
              {(detail.paymentHistory?.length || 0) > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5" /> Party Payment History
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Date</th>
                          <th className="px-3 py-2 text-left font-semibold">Method / Account</th>
                          <th className="px-3 py-2 text-left font-semibold">Ref</th>
                          <th className="px-3 py-2 text-right font-semibold">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.paymentHistory!.map((p, idx) => (
                          <tr key={String(p.id || idx)}>
                            <td className="px-3 py-2 text-slate-700">{String(p.payment_date || "")}</td>
                            <td className="px-3 py-2 text-slate-700 capitalize">
                              {String(p.payment_method || "")}{" "}
                              {p.deposit_account || p.source_account
                                ? `(${String(p.deposit_account || p.source_account)})`
                                : ""}
                            </td>
                            <td className="px-3 py-2 text-slate-500">{String(p.reference_no || "—")}</td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                              {fmtInr(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 5. Inventory Impact */}
              {(detail.inventoryMovements?.length || 0) > 0 && (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <Package className="h-3.5 w-3.5" /> Inventory Stock Impact
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Product</th>
                          <th className="px-3 py-2 text-left font-semibold">Movement</th>
                          <th className="px-3 py-2 text-right font-semibold">Qty Change</th>
                          <th className="px-3 py-2 text-right font-semibold">Before → After</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.inventoryMovements!.map((m, idx) => (
                          <tr key={String(m.id || idx)}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {String(m.product_name || "")}
                            </td>
                            <td className="px-3 py-2 text-slate-600 capitalize">
                              {String(m.movement_type || "").replace("_", " ")}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900">
                              {Number(m.quantity || 0)} {String(m.unit || "")}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">
                              {Number(m.previous_qty || 0)} → {Number(m.resulting_qty || 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 6. Double-Entry Accounting Journal */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5" /> Accounting Journal Entries
                  </h4>
                  {detail.journalSummary && detail.ledgerEntries.length > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        detail.journalSummary.isBalanced
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {detail.journalSummary.isBalanced ? "Balanced (Dr = Cr)" : "Unbalanced"}
                    </span>
                  )}
                </div>
                {detail.ledgerEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-xs text-slate-500 text-center">
                    No posted accounting journal entries found for this record.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Voucher</th>
                          <th className="px-3 py-2 text-left font-semibold">Account Ledger</th>
                          <th className="px-3 py-2 text-right font-semibold">Debit</th>
                          <th className="px-3 py-2 text-right font-semibold">Credit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.ledgerEntries.map((e, idx) => (
                          <tr key={String(e.id || idx)}>
                            <td className="px-3 py-2 text-slate-500">
                              {String(e.voucher_no || "—")}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {String(e.ledger_name || "")}{" "}
                              <span className="text-[11px] text-slate-400">
                                ({String(e.ledger_code || "")})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-slate-900">
                              {Number(e.debit || 0) > 0 ? fmtInr(e.debit) : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-slate-900">
                              {Number(e.credit || 0) > 0 ? fmtInr(e.credit) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      {detail.journalSummary && (
                        <tfoot className="bg-slate-50 font-bold text-slate-900 border-t border-slate-200">
                          <tr>
                            <td colSpan={2} className="px-3 py-2 text-right">
                              Totals
                            </td>
                            <td className="px-3 py-2 text-right">
                              {fmtInr(detail.journalSummary.totalDebit)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {fmtInr(detail.journalSummary.totalCredit)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}
              </div>

              {/* 7. Audit Info */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-slate-400" />
                  <span>
                    Created by{" "}
                    <strong className="text-slate-700">
                      {String(h.created_by_name || h.user_name || "System")}
                    </strong>
                    {h.created_at ? ` at ${String(h.created_at)}` : ""}
                  </span>
                </div>
                {h.notes ? <span className="italic">Note: {String(h.notes)}</span> : null}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(partyHref);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" /> View Ledger
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
