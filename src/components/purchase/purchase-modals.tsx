"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import {
  CustomButton,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/primitives";
import type { PaymentMethod } from "@/lib/sales-service";

interface PurchaseDetailPayload {
  purchase: {
    id: string;
    bill_no: string;
    supplier_name: string;
    supplier_phone: string | null;
    supplier_gstin: string | null;
    supplier_invoice_no: string | null;
    bill_date: string;
    due_date: string | null;
    status: string;
    subtotal: number;
    discount_amount: number;
    shipping_charges: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    tax_amount: number;
    round_off: number;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    return_amount: number;
    payment_status: string;
  };
  business: {
    name: string;
    gstin: string | null;
  } | null;
  items: Array<{
    id: string;
    product_id: string | null;
    product_name: string;
    unit: string;
    quantity: number;
    unit_rate: number;
    tax_amount: number;
    line_total: number;
    returned_qty: number;
  }>;
}

export function PurchaseInvoiceModal({
  open,
  purchaseId,
  onClose,
}: {
  open: boolean;
  purchaseId: string | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<PurchaseDetailPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(open && purchaseId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !purchaseId) return;
    let active = true;
    fetch(`/api/purchases/${purchaseId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load purchase details.");
        return (await res.json()) as PurchaseDetailPayload;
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
  }, [open, purchaseId]);

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={data ? `Purchase Bill ${data.purchase.bill_no}` : "Purchase Details"}
      subtitle="Saved purchase bill snapshot"
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 flex justify-end print:hidden">
        <CustomButton onClick={() => window.print()} disabled={!data}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print / Save PDF</span>
        </CustomButton>
      </div>

      {loading ? (
        <LoadingSkeleton className="h-56 w-full" />
      ) : error ? (
        <ErrorState message={error} />
      ) : data ? (
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 text-[13px]">
          <div className="flex flex-col sm:flex-row sm:justify-between gap-2 border-b border-[#EAECF0] pb-3">
            <div>
              <p className="text-[16px] font-extrabold text-[#172033]">
                {data.business?.name ?? "Mera Vyapar"}
              </p>
              <p className="text-[12px] text-[#667085]">
                Supplier: <strong className="text-[#172033]">{data.purchase.supplier_name}</strong>
              </p>
              {data.purchase.supplier_invoice_no && (
                <p className="text-[11px] text-[#667085]">
                  Supplier Inv #: {data.purchase.supplier_invoice_no}
                </p>
              )}
            </div>
            <div className="sm:text-right">
              <p className="font-bold text-[#172033]">{data.purchase.bill_no}</p>
              <p className="text-[11px] text-[#667085]">Date: {data.purchase.bill_date}</p>
              <p className="text-[11px] font-semibold uppercase text-[#3478F6]">
                {data.purchase.payment_status.replace("_", " ")}
              </p>
            </div>
          </div>

          <table className="w-full my-3 text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAECF0] text-[11px] text-[#667085]">
                <th className="py-1.5">Product</th>
                <th className="py-1.5 text-right">Qty</th>
                <th className="py-1.5 text-right">Rate</th>
                <th className="py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 font-semibold text-[#172033]">
                    {item.product_name}
                    {item.returned_qty > 0 && (
                      <span className="ml-2 text-[11px] text-[#EF4444]">
                        (Returned: {item.returned_qty})
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-2 text-right">
                    ₹{item.unit_rate.toLocaleString("en-IN")}
                  </td>
                  <td className="py-2 text-right font-semibold">
                    ₹{item.line_total.toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-[#EAECF0] pt-3 space-y-1 text-[12px]">
            <div className="flex justify-between">
              <span className="text-[#667085]">Subtotal</span>
              <span>₹{data.purchase.subtotal.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Tax (GST)</span>
              <span>₹{data.purchase.tax_amount.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between border-t border-[#EAECF0] pt-2 text-[15px] font-extrabold text-[#172033]">
              <span>Grand Total</span>
              <span>₹{data.purchase.total_amount.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#667085]">Paid</span>
              <span>₹{data.purchase.paid_amount.toLocaleString("en-IN")}</span>
            </div>
            {data.purchase.balance_due > 0 && (
              <div className="flex justify-between font-bold text-[#EF4444]">
                <span>Balance Due</span>
                <span>₹{data.purchase.balance_due.toLocaleString("en-IN")}</span>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </CustomModal>
  );
}

export function PurchasePaymentModal({
  open,
  bill,
  onClose,
  onSaved,
}: {
  open: boolean;
  bill: { id: string; bill_no: string; balance_due: number } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState(bill ? String(bill.balance_due) : "");
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [refNo, setRefNo] = useState("");
  const [saving, setSaving] = useState(false);

  if (!bill) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!bill || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/purchases/${bill.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "payment",
          amount: Number(amount),
          paymentMethod: method,
          referenceNo: refNo,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Payment failed.", "error");
        return;
      }
      showToast("Supplier payment recorded.", "success");
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={`Record Payment • ${bill.bill_no}`}
      subtitle={`Due Amount: ₹${bill.balance_due.toLocaleString("en-IN")}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Amount (₹) *
          </label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max={bill.balance_due}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Payment Method
          </label>
          <CustomDropdown
            align="left"
            value={method}
            onChange={setMethod}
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
            Reference / UTR
          </label>
          <input
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={saving}>
            {saving ? "Recording..." : "Save Payment"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}

export function PurchaseReturnModal({
  open,
  purchaseId,
  onClose,
  onSaved,
}: {
  open: boolean;
  purchaseId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [items, setItems] = useState<PurchaseDetailPayload["items"]>([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("Damaged / Excess stock");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !purchaseId) return;
    fetch(`/api/purchases/${purchaseId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: PurchaseDetailPayload | null) => {
        if (!json) return;
        const eligible = json.items.filter((i) => i.quantity - i.returned_qty > 0);
        setItems(eligible);
        if (eligible[0]) setSelectedItemId(eligible[0].id);
      });
  }, [open, purchaseId]);

  const activeItem = items.find((i) => i.id === selectedItemId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!purchaseId || !selectedItemId || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/purchases/${purchaseId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "return",
          itemId: selectedItemId,
          quantity: Number(qty),
          reason,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Return failed.", "error");
        return;
      }
      showToast("Purchase return recorded and stock reduced.", "success");
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <CustomModal open={open} onClose={onClose} title="Process Purchase Return">
      {items.length === 0 ? (
        <p className="text-[13px] text-[#667085]">
          No eligible unreturned items on this purchase bill.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Product to Return
            </label>
            <CustomDropdown
              align="left"
              value={selectedItemId}
              onChange={setSelectedItemId}
              options={items.map((i) => ({
                value: i.id,
                label: `${i.product_name} (Eligible: ${i.quantity - i.returned_qty} ${i.unit})`,
              }))}
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Return Quantity *
            </label>
            <input
              type="number"
              min="1"
              max={activeItem ? activeItem.quantity - activeItem.returned_qty : undefined}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Reason
            </label>
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton type="button" variant="secondary" onClick={onClose}>
              Cancel
            </CustomButton>
            <CustomButton type="submit" disabled={saving}>
              {saving ? "Processing..." : "Confirm Return"}
            </CustomButton>
          </div>
        </form>
      )}
    </CustomModal>
  );
}

export function AddSupplierQuickModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (s: {
    id: string;
    name: string;
    phone: string | null;
    gstin: string | null;
    address: string | null;
    state: string | null;
    balance: number;
  }) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, gstin }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        showToast(data.error ?? "Failed to create supplier.", "error");
        return;
      }
      showToast("Supplier created and selected.", "success");
      onCreated({
        id: data.id,
        name: name.trim(),
        phone: phone.trim() || null,
        gstin: gstin.trim() || null,
        address: null,
        state: null,
        balance: 0,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <CustomModal open={open} onClose={onClose} title="Add New Supplier">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Supplier Name *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold mb-1">Phone</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            GSTIN (Optional)
          </label>
          <input
            value={gstin}
            onChange={(e) => setGstin(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Supplier"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
