"use client";

import { useEffect, useRef, useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import { roundMoney } from "@/lib/sales-calc";
import type { PaymentMethod } from "@/lib/sales-service";

interface UnpaidPurchaseItem {
  id: string;
  bill_no: string;
  bill_date: string;
  balance_due: number;
}

export function SupplierPaymentModal({
  open,
  supplierId,
  supplierName,
  outstandingPayable,
  onClose,
  onSuccess,
}: {
  open: boolean;
  supplierId: string | null;
  supplierName: string;
  outstandingPayable: number;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState(
    outstandingPayable > 0 ? String(outstandingPayable) : ""
  );
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [sourceAccount, setSourceAccount] = useState("Primary Bank");
  const [refNo, setRefNo] = useState("");
  const [notes, setNotes] = useState("");
  const [unpaidBills, setUnpaidBills] = useState<UnpaidPurchaseItem[]>([]);
  const [selectedBillIds, setSelectedBillIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const idemRef = useRef<string>("");

  useEffect(() => {
    if (!open || !supplierId) return;
    let active = true;
    fetch(`/api/suppliers/${supplierId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { purchaseHistory?: UnpaidPurchaseItem[] } | null) => {
        if (!active || !json?.purchaseHistory) return;
        const unpaid = json.purchaseHistory.filter((p) => p.balance_due > 0);
        setUnpaidBills(unpaid);
        setSelectedBillIds(unpaid.map((u) => u.id));
      });
    return () => {
      active = false;
    };
  }, [open, supplierId]);

  const payNum = roundMoney(Math.max(0, Number(amount || 0)));
  const selectedDueTotal = unpaidBills
    .filter((u) => selectedBillIds.includes(u.id))
    .reduce((acc, u) => acc + u.balance_due, 0);
  const unallocated = roundMoney(Math.max(0, payNum - selectedDueTotal));
  const remainingPayable = roundMoney(Math.max(0, outstandingPayable - payNum));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierId || payNum <= 0 || saving) return;
    setSaving(true);
    if (!idemRef.current) {
      idemRef.current = `spay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    const allocations = unpaidBills
      .filter((u) => selectedBillIds.includes(u.id))
      .map((u) => ({ purchaseId: u.id, amount: u.balance_due }));

    try {
      const res = await fetch("/api/suppliers/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          amount: payNum,
          paymentMethod: method,
          paymentDate,
          sourceAccount,
          referenceNo: refNo,
          notes,
          allocations,
          idempotencyKey: idemRef.current,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Failed to record supplier payment.", "error");
        return;
      }
      showToast("Supplier payment recorded & ledger updated.", "success");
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
      title={`Record Supplier Payment • ${supplierName}`}
      subtitle={`Total Payable: ₹${outstandingPayable.toLocaleString("en-IN")}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3 text-[12px]">
          <div>
            <p className="text-[#667085]">Amount Being Paid</p>
            <p className="font-bold text-[#3478F6]">
              ₹{payNum.toLocaleString("en-IN")}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Remaining / Unallocated</p>
            <p className="font-bold text-[#172033]">
              ₹{remainingPayable.toLocaleString("en-IN")}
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
                setSourceAccount(m === "cash" ? "Cash Drawer" : "Primary Bank");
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
              Source Account
            </label>
            <input
              value={sourceAccount}
              onChange={(e) => setSourceAccount(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
        </div>

        {unpaidBills.length > 0 && (
          <div>
            <p className="text-[12px] font-semibold mb-1.5">
              Allocate to Purchase Bills
            </p>
            <div className="max-h-32 overflow-y-auto space-y-1 rounded-xl border border-[#EAECF0] p-2">
              {unpaidBills.map((b) => (
                <label
                  key={b.id}
                  className="flex items-center justify-between text-[12px] px-2 py-1 rounded-lg hover:bg-[#F7F8FA] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedBillIds.includes(b.id)}
                      onChange={() =>
                        setSelectedBillIds((prev) =>
                          prev.includes(b.id)
                            ? prev.filter((x) => x !== b.id)
                            : [...prev, b.id]
                        )
                      }
                    />
                    <span className="font-semibold">{b.bill_no}</span>
                    <span className="text-[#667085]">{b.bill_date}</span>
                  </span>
                  <span className="font-bold text-[#EF4444]">
                    ₹{b.balance_due.toLocaleString("en-IN")}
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
