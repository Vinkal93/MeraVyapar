"use client";

import { useEffect, useRef, useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import { roundMoney } from "@/lib/sales-calc";
import type { PaymentMethod } from "@/lib/sales-service";

interface UnpaidInvoiceItem {
  id: string;
  invoice_no: string;
  invoice_date: string;
  balance_due: number;
}

export function CustomerPaymentModal({
  open,
  customerId,
  customerName,
  outstandingBalance,
  onClose,
  onSuccess,
}: {
  open: boolean;
  customerId: string | null;
  customerName: string;
  outstandingBalance: number;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState(
    outstandingBalance > 0 ? String(outstandingBalance) : ""
  );
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [depositAccount, setDepositAccount] = useState("Cash Drawer");
  const [refNo, setRefNo] = useState("");
  const [notes, setNotes] = useState("");
  const [unpaidInvoices, setUnpaidInvoices] = useState<UnpaidInvoiceItem[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const idemRef = useRef<string>("");

  useEffect(() => {
    if (!open || !customerId) return;
    let active = true;
    fetch(`/api/customers/${customerId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { salesHistory?: UnpaidInvoiceItem[] } | null) => {
        if (!active || !json?.salesHistory) return;
        const unpaid = json.salesHistory.filter((s) => s.balance_due > 0);
        setUnpaidInvoices(unpaid);
        setSelectedInvoiceIds(unpaid.map((u) => u.id));
      });
    return () => {
      active = false;
    };
  }, [open, customerId]);

  const payNum = roundMoney(Math.max(0, Number(amount || 0)));
  const selectedDueTotal = unpaidInvoices
    .filter((u) => selectedInvoiceIds.includes(u.id))
    .reduce((acc, u) => acc + u.balance_due, 0);
  const unallocated = roundMoney(Math.max(0, payNum - selectedDueTotal));
  const remainingOutstanding = roundMoney(Math.max(0, outstandingBalance - payNum));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId || payNum <= 0 || saving) return;
    setSaving(true);
    if (!idemRef.current) {
      idemRef.current = `cpay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    const allocations = unpaidInvoices
      .filter((u) => selectedInvoiceIds.includes(u.id))
      .map((u) => ({ invoiceId: u.id, amount: u.balance_due }));

    try {
      const res = await fetch("/api/customers/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          amount: payNum,
          paymentMethod: method,
          paymentDate,
          depositAccount,
          referenceNo: refNo,
          notes,
          allocations,
          idempotencyKey: idemRef.current,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Failed to record payment.", "error");
        return;
      }
      showToast("Customer payment recorded & ledger updated.", "success");
      onSuccess();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={`Record Payment • ${customerName}`}
      subtitle={`Total Outstanding: ₹${outstandingBalance.toLocaleString("en-IN")}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 text-[12px]">
          <div>
            <p className="text-[#667085]">Being Received</p>
            <p className="font-bold text-[#10B981]">
              ₹{payNum.toLocaleString("en-IN")}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Remaining / Unallocated</p>
            <p className="font-bold text-[#172033]">
              ₹{remainingOutstanding.toLocaleString("en-IN")}
              {unallocated > 0 && ` (+₹${unallocated} Adv)`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Payment Amount (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Payment Date
            </label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Payment Method
            </label>
            <CustomDropdown
              align="left"
              value={method}
              onChange={(m) => {
                setMethod(m);
                setDepositAccount(m === "cash" ? "Cash Drawer" : "Primary Bank");
              }}
              options={[
                { value: "cash", label: "Cash" },
                { value: "upi", label: "UPI" },
                { value: "card", label: "Card" },
                { value: "bank_transfer", label: "Bank Transfer" },
              ]}
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Deposit Account
            </label>
            <input
              value={depositAccount}
              onChange={(e) => setDepositAccount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
        </div>

        {unpaidInvoices.length > 0 && (
          <div>
            <p className="text-[12px] font-semibold mb-1.5">
              Allocate to Outstanding Invoices
            </p>
            <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-[#EAECF0] p-2">
              {unpaidInvoices.map((inv) => (
                <label
                  key={inv.id}
                  className="flex items-center justify-between text-[12px] px-2 py-1 rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedInvoiceIds.includes(inv.id)}
                      onChange={() =>
                        setSelectedInvoiceIds((prev) =>
                          prev.includes(inv.id)
                            ? prev.filter((x) => x !== inv.id)
                            : [...prev, inv.id]
                        )
                      }
                    />
                    <span className="font-semibold">{inv.invoice_no}</span>
                    <span className="text-[#667085]">{inv.invoice_date}</span>
                  </span>
                  <span className="font-bold text-[#EF4444]">
                    ₹{inv.balance_due.toLocaleString("en-IN")}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Reference / UTR Number
          </label>
          <input
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>

        <div>
          <label className="block text-[12px] font-semibold mb-1">Notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={saving || payNum <= 0}>
            {saving ? "Recording..." : "Save Payment"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
