"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/primitives";

type SupplierDetailTab =
  | "overview"
  | "purchases"
  | "payments"
  | "ledger"
  | "products"
  | "pos"
  | "returns"
  | "statements";

interface SupplierDetailPayload {
  supplier: {
    id: string;
    supplier_code: string | null;
    name: string;
    supplier_type: string;
    category: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    billing_address: string | null;
    city: string | null;
    state: string | null;
    bank_account_holder: string | null;
    bank_name: string | null;
    bank_account_number: string | null;
    bank_ifsc: string | null;
    notes: string | null;
    status: string;
  };
  financialSummary: {
    totalPurchases: number;
    totalPaid: number;
    outstandingPayable: number;
    advanceBalance: number;
    overdueAmount: number;
    creditLimit: number;
  };
  purchaseHistory: Array<{
    id: string;
    bill_no: string;
    supplier_invoice_no: string | null;
    bill_date: string;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    payment_status: string;
  }>;
  payments: Array<{
    id: string;
    payment_date: string;
    amount: number;
    payment_method: string;
    account_name: string | null;
    reference_no: string | null;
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
  products: Array<{
    id: string;
    product_name: string;
    sku: string;
    unit: string;
    supplier_sku: string | null;
    last_purchase_rate: number;
    min_order_qty: number;
    is_preferred: number;
  }>;
  returns: Array<{
    id: string;
    bill_no: string;
    product_name: string;
    quantity: number;
    refund_amount: number;
    reason: string | null;
    created_at: string;
  }>;
  purchaseOrders: Array<{
    id: string;
    po_no: string;
    status: string;
    order_date: string;
    total_amount: number;
  }>;
}

interface StatementPayload {
  openingBalance: number;
  closingBalance: number;
  entries: SupplierDetailPayload["ledger"];
}

export function SupplierDetailDrawer({
  open,
  supplierId,
  initialTab = "overview",
  onClose,
  onEdit,
  onRecordPayment,
}: {
  open: boolean;
  supplierId: string | null;
  initialTab?: SupplierDetailTab;
  onClose: () => void;
  onEdit: () => void;
  onRecordPayment: () => void;
}) {
  const [tab, setTab] = useState<SupplierDetailTab>(initialTab);
  const [data, setData] = useState<SupplierDetailPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(open && supplierId));
  const [error, setError] = useState<string | null>(null);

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
    if (!open || !supplierId) return;
    let active = true;
    fetch(`/api/suppliers/${supplierId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load supplier profile.");
        return (await r.json()) as SupplierDetailPayload;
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
  }, [open, supplierId]);

  useEffect(() => {
    if (!open || !supplierId || tab !== "statements") return;
    let active = true;
    fetch(
      `/api/suppliers/${supplierId}?startDate=${stmtStart}&endDate=${stmtEnd}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { statement?: StatementPayload } | null) => {
        if (active && json?.statement) setStatement(json.statement);
      });
    return () => {
      active = false;
    };
  }, [open, supplierId, tab, stmtStart, stmtEnd]);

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
    a.download = `${data.supplier.supplier_code ?? data.supplier.name}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data?.supplier;
  const fin = data?.financialSummary;

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      variant="drawer"
      title={s ? s.name : "Supplier 360°"}
      subtitle={
        s
          ? `${s.supplier_code ?? "Supplier"} • ${s.category} • ${s.phone ?? "No mobile"}`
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
      ) : !data || !s || !fin ? (
        <EmptyState title="Supplier not found" description="Try refreshing." />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CustomBadge tone={s.status === "active" ? "green" : "neutral"}>
              {s.status}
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

          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5 text-[12px]">
            <div>
              <p className="text-[#667085]">Total Purchases</p>
              <p className="font-bold text-[#172033]">
                ₹{fin.totalPurchases.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Total Paid</p>
              <p className="font-bold text-[#10B981]">
                ₹{fin.totalPaid.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">Outstanding Payable</p>
              <p className="font-bold text-[#EF4444]">
                ₹{fin.outstandingPayable.toLocaleString("en-IN")}
              </p>
            </div>
            <div>
              <p className="text-[#667085]">
                {fin.advanceBalance > 0 ? "Advance Balance" : "Overdue"}
              </p>
              <p className="font-bold text-[#3478F6]">
                ₹
                {(fin.advanceBalance > 0
                  ? fin.advanceBalance
                  : fin.overdueAmount
                ).toLocaleString("en-IN")}
              </p>
            </div>
          </div>

          <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#F7F8FA] p-1 border border-[#EAECF0]">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "purchases", label: "Purchases" },
                { id: "payments", label: "Payments" },
                { id: "ledger", label: "Ledger" },
                { id: "products", label: "Products" },
                { id: "pos", label: "POs" },
                { id: "returns", label: "Returns" },
                { id: "statements", label: "Statements" },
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
                  <p className="text-[#667085]">Contact Person</p>
                  <p className="font-semibold">{s.contact_person || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">GSTIN</p>
                  <p className="font-semibold">{s.gstin || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Email</p>
                  <p className="font-semibold">{s.email || "—"}</p>
                </div>
                <div>
                  <p className="text-[#667085]">State</p>
                  <p className="font-semibold">{s.state || "—"}</p>
                </div>
              </div>
              {s.bank_name && (
                <div className="border-t border-[#EAECF0] pt-2.5">
                  <p className="font-semibold text-[#172033]">Bank Details</p>
                  <p className="text-[#667085]">
                    {s.bank_name} • A/C: {s.bank_account_number} • IFSC: {s.bank_ifsc}
                  </p>
                </div>
              )}
              {s.notes && (
                <div className="border-t border-[#EAECF0] pt-2.5">
                  <p className="text-[#667085]">Notes</p>
                  <p>{s.notes}</p>
                </div>
              )}
            </div>
          )}

          {tab === "purchases" &&
            (data.purchaseHistory.length === 0 ? (
              <EmptyState title="No purchases" description="No bills recorded yet." />
            ) : (
              <div className="space-y-2">
                {data.purchaseHistory.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-bold text-[#172033]">{p.bill_no}</p>
                      <p className="text-[11px] text-[#667085]">
                        {p.bill_date} • {p.payment_status.replace("_", " ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        ₹{p.total_amount.toLocaleString("en-IN")}
                      </p>
                      {p.balance_due > 0 && (
                        <p className="text-[11px] font-semibold text-[#EF4444]">
                          Due: ₹{p.balance_due.toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === "payments" &&
            (data.payments.length === 0 ? (
              <EmptyState title="No payments" description="Supplier payments will show here." />
            ) : (
              <div className="space-y-2">
                {data.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold uppercase">
                        {p.payment_method} ({p.account_name || "Account"})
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
              <EmptyState title="No ledger entries" description="Ledger entries appear automatically." />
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
                        <td className="p-2 text-right text-[#10B981]">
                          {l.debit > 0 ? `₹${l.debit.toLocaleString("en-IN")}` : "—"}
                        </td>
                        <td className="p-2 text-right">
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

          {tab === "products" &&
            (data.products.length === 0 ? (
              <EmptyState title="No linked products" description="Products purchased or mapped to this supplier will appear here." />
            ) : (
              <div className="space-y-2">
                {data.products.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold text-[#172033]">
                        {p.product_name}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        SKU: {p.sku} • MOQ: {p.min_order_qty} {p.unit}
                      </p>
                    </div>
                    <span className="font-bold">
                      ₹{p.last_purchase_rate.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            ))}

          {tab === "pos" &&
            (data.purchaseOrders.length === 0 ? (
              <EmptyState title="No purchase orders" description="Purchase orders for this supplier will show here." />
            ) : (
              <div className="space-y-2">
                {data.purchaseOrders.map((po) => (
                  <div
                    key={po.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-bold text-[#172033]">{po.po_no}</p>
                      <p className="text-[11px] text-[#667085] capitalize">
                        {po.order_date} • {po.status.replace("_", " ")}
                      </p>
                    </div>
                    <span className="font-bold">
                      ₹{po.total_amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            ))}

          {tab === "returns" &&
            (data.returns.length === 0 ? (
              <EmptyState title="No purchase returns" description="Debit notes & returns will show here." />
            ) : (
              <div className="space-y-2">
                {data.returns.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-[#EAECF0] p-3 text-[12px]"
                  >
                    <div>
                      <p className="font-semibold">
                        {r.product_name} ({r.bill_no})
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        Qty: {r.quantity} • {r.reason}
                      </p>
                    </div>
                    <span className="font-bold text-[#EF4444]">
                      ₹{r.refund_amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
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
        </div>
      )}
    </CustomModal>
  );
}
