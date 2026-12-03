"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { useLiveSync } from "@/components/app/live-sync-provider";
import { CustomModal } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/primitives";

type DetailTab =
  | "overview"
  | "sales"
  | "payments"
  | "ledger"
  | "statements"
  | "notes";

interface CustomerDetailPayload {
  customer: {
    id: string;
    customer_code: string | null;
    name: string;
    customer_type: string;
    phone: string | null;
    email: string | null;
    business_name: string | null;
    gstin: string | null;
    billing_address: string | null;
    shipping_address: string | null;
    city: string | null;
    state: string | null;
    notes: string | null;
    tags: string | null;
    status: string;
    credit_limit: number;
    credit_period_days: number;
  };
  financialSummary: {
    totalSales: number;
    totalReceived: number;
    outstandingAmount: number;
    advanceAmount: number;
    creditLimit: number;
    availableCredit: number | null;
  };
  salesHistory: Array<{
    id: string;
    invoice_no: string;
    invoice_date: string;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    payment_status: string;
    status: string;
  }>;
  payments: Array<{
    id: string;
    payment_date: string;
    amount: number;
    payment_method: string;
    reference_no: string | null;
    invoice_no: string;
    status: string;
  }>;
  ledger: Array<{
    id: string;
    reference_no: string | null;
    entry_type: string;
    debit: number;
    credit: number;
    balance_after: number;
    notes: string | null;
    created_at: string;
  }>;
}

interface StatementPayload {
  startDate: string;
  endDate: string;
  openingBalance: number;
  closingBalance: number;
  entries: CustomerDetailPayload["ledger"];
}

export function CustomerDetailDrawer({
  open,
  customerId,
  initialTab = "overview",
  onClose,
  onEdit,
  onRecordPayment,
}: {
  open: boolean;
  customerId: string | null;
  initialTab?: DetailTab;
  onClose: () => void;
  onEdit: () => void;
  onRecordPayment: () => void;
}) {
  const { syncData } = useLiveSync();
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const [data, setData] = useState<CustomerDetailPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(open && customerId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, customerId, initialTab]);

  const [stmtStart, setStmtStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [stmtEnd, setStmtEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [statement, setStatement] = useState<StatementPayload | null>(null);

  useEffect(() => {
    if (!open || !customerId) return;
    let active = true;
    fetch(`/api/customers/${customerId}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load customer profile.");
        return (await r.json()) as CustomerDetailPayload;
      })
      .then((json) => {
        if (active) {
          setData(json);
          setError(null);
        }
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Failed to load.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, customerId, syncData?.syncedAt]);

  useEffect(() => {
    if (!open || !customerId || tab !== "statements") return;
    let active = true;
    fetch(
      `/api/customers/${customerId}?startDate=${stmtStart}&endDate=${stmtEnd}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { statement?: StatementPayload } | null) => {
        if (active && json?.statement) setStatement(json.statement);
      });
    return () => {
      active = false;
    };
  }, [open, customerId, tab, stmtStart, stmtEnd]);

  function downloadStatementCsv() {
    if (!statement || !data) return;
    const rows = [
      "Date,Reference,Type,Debit,Credit,Running Balance,Notes",
      ...statement.entries.map((e) =>
        [
          e.created_at,
          e.reference_no ?? "",
          e.entry_type,
          e.debit,
          e.credit,
          e.balance_after,
          `"${(e.notes ?? "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.customer.customer_code ?? data.customer.name}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const c = data?.customer;
  const fin = data?.financialSummary;

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      variant="drawer"
      title={c ? c.name : "Customer Profile"}
      subtitle={
        c
          ? `${c.customer_code ?? "Customer"} • ${c.customer_type} • ${c.phone ?? "No mobile"}`
          : undefined
      }
    >
      {loading ? (
        <div className="space-y-3">
          <LoadingSkeleton className="h-24 w-full" />
          <LoadingSkeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !data || !c || !fin ? (
        <EmptyState title="Customer not found" description="Try refreshing." />
      ) : (
        <div className="space-y-4">
          {/* Header Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CustomBadge tone={c.status === "active" ? "green" : "neutral"}>
              {c.status}
            </CustomBadge>
            <div className="flex gap-2">
              <CustomButton size="sm" variant="secondary" onClick={onEdit}>
                Edit
              </CustomButton>
              <CustomButton size="sm" onClick={onRecordPayment}>
                Record Payment
              </CustomButton>
            </div>
          </div>

          {/* Financial Summary */}
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5 text-[12px]">
            <div>
              <p className="text-[#667085]">Total Sales</p>
              <p className="font-bold text-[#172033]">
                ₹{fin.totalSales.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Total Received</p>
              <p className="font-bold text-[#10B981]">
                ₹{fin.totalReceived.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Debt / Outstanding (Udhar)</p>
              <p className="font-bold text-[#EF4444]">
                ₹{fin.outstandingAmount.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Advance Balance</p>
              <p className="font-bold text-[#3478F6]">
                ₹{fin.advanceAmount.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="col-span-2 flex items-center justify-between border-t border-[#EAECF0] pt-2 text-[11px] text-[#667085]">
              <span>Credit Limit: {fin.creditLimit > 0 ? `₹${fin.creditLimit.toLocaleString("en-IN")}` : "No limit"}</span>
              <span>
                Available Credit:{" "}
                {fin.availableCredit !== null
                  ? `₹${fin.availableCredit.toLocaleString("en-IN")}`
                  : "Unlimited"}
              </span>
            </div>
          </div>

          {/* 6 Tabs */}
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#F7F8FA] p-1 border border-[#EAECF0]">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "sales", label: "Sales" },
                { id: "payments", label: "Payments" },
                { id: "ledger", label: "Ledger" },
                { id: "statements", label: "Statements" },
                { id: "notes", label: "Notes" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  tab === t.id
                    ? "bg-white text-[#172033] shadow-2xs"
                    : "text-[#667085]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="space-y-3 rounded-2xl border border-[#EAECF0] p-4 text-[12px]">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <p className="text-[#667085]">Email</p>
                  <p className="font-semibold">{c.email || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">GSTIN</p>
                  <p className="font-semibold">{c.gstin || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Business Name</p>
                  <p className="font-semibold">{c.business_name || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Credit Period</p>
                  <p className="font-semibold">{c.credit_period_days} days</p>
                </div>
              </div>
              <div className="border-t border-[#EAECF0] pt-2.5">
                <p className="text-[#667085]">Billing Address</p>
                <p className="font-medium">
                  {c.billing_address || "—"} {c.city ? `, ${c.city}` : ""}{" "}
                  {c.state ? `, ${c.state}` : ""}
                </p>
              </div>
            </div>
          )}

          {tab === "sales" &&
            (data.salesHistory.length === 0 ? (
              <EmptyState
                title="No sales invoices"
                description="Invoices created for this customer will appear here."
              />
            ) : (
              <div className="space-y-2">
                {data.salesHistory.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-bold text-[#172033]">{s.invoice_no}</p>
                      <p className="text-[11px] text-[#667085]">
                        {s.invoice_date} • {s.payment_status.replace("_", " ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        ₹{s.total_amount.toLocaleString("en-IN")}
                      </p>
                      {s.balance_due > 0 && (
                        <p className="text-[11px] font-semibold text-[#EF4444]">
                          Due: ₹{s.balance_due.toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === "payments" &&
            (data.payments.length === 0 ? (
              <EmptyState
                title="No payments recorded"
                description="Payments received from this customer will appear here."
              />
            ) : (
              <div className="space-y-2">
                {data.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold text-[#172033] uppercase">
                        {p.payment_method} • {p.invoice_no}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {p.payment_date}
                        {p.reference_no ? ` • Ref: ${p.reference_no}` : ""}
                      </p>
                    </div>
                    <span className="font-bold text-[#10B981]">
                      ₹{p.amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            ))}

          {tab === "ledger" &&
            (data.ledger.length === 0 ? (
              <EmptyState
                title="No ledger entries"
                description="Opening balances, invoices, and payments will populate the ledger."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#F7F8FA] text-[#667085]">
                    <tr>
                      <th className="p-2">Ref / Notes</th>
                      <th className="p-2 text-right">Debit</th>
                      <th className="p-2 text-right">Credit</th>
                      <th className="p-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F4F7]">
                    {data.ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2">
                          <p className="font-semibold text-[#172033]">
                            {l.reference_no || l.entry_type}
                          </p>
                          <p className="text-[10px] text-[#667085]">{l.notes}</p>
                        </td>
                        <td className="p-2 text-right">
                          {l.debit > 0 ? `₹${l.debit.toLocaleString("en-IN")}` : "—"}
                        </td>
                        <td className="p-2 text-right text-[#10B981]">
                          {l.credit > 0 ? `₹${l.credit.toLocaleString("en-IN")}` : "—"}
                        </td>
                        <td className="p-2 text-right font-bold">
                          ₹{l.balance_after.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

          {tab === "statements" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <input
                  type="date"
                  value={stmtStart}
                  onChange={(e) => setStmtStart(e.target.value)}
                  className="h-8 rounded-lg border border-[#EAECF0] px-2 text-[12px]"
                />
                <span className="text-[12px] text-[#667085]">to</span>
                <input
                  type="date"
                  value={stmtEnd}
                  onChange={(e) => setStmtEnd(e.target.value)}
                  className="h-8 rounded-lg border border-[#EAECF0] px-2 text-[12px]"
                />
                <CustomButton size="sm" variant="secondary" onClick={downloadStatementCsv}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>CSV</span>
                </CustomButton>
                <CustomButton size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print / PDF</span>
                </CustomButton>
              </div>

              {statement && (
                <div className="rounded-xl border border-[#EAECF0] p-3 text-[12px] space-y-2">
                  <div className="flex justify-between font-semibold">
                    <span>Opening Balance</span>
                    <span>₹{statement.openingBalance.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#172033]">
                    <span>Closing Balance</span>
                    <span>₹{statement.closingBalance.toLocaleString("en-IN")}</span>
                  </div>
                  <p className="text-[11px] text-[#667085]">
                    {statement.entries.length} ledger transaction(s) in selected range.
                  </p>
                </div>
              )}
            </div>
          )}

          {tab === "notes" && (
            <div className="rounded-2xl border border-[#EAECF0] p-4 text-[12px] space-y-2">
              <p className="font-semibold text-[#172033]">Notes</p>
              <p className="text-[#667085]">{c.notes || "No notes added."}</p>
              {c.tags && (
                <p className="text-[11px] text-[#3478F6]">Tags: {c.tags}</p>
              )}
            </div>
          )}
        </div>
      )}
    </CustomModal>
  );
}
