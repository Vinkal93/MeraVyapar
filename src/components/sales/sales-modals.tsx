"use client";

import { useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";
import type { PaymentMethod } from "@/lib/sales-service";

export function AddCustomItemModal({
  open,
  canSaveToInventory,
  onClose,
  onAdd,
}: {
  open: boolean;
  canSaveToInventory: boolean;
  onClose: () => void;
  onAdd: (item: {
    productId?: string | null;
    name: string;
    description?: string;
    hsnCode?: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
    isCustom: boolean;
  }) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [price, setPrice] = useState("");
  const [gstRate, setGstRate] = useState("18");
  const [hsnCode, setHsnCode] = useState("");
  const [savePermanent, setSavePermanent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || Number(price) < 0 || Number(quantity) <= 0) return;

    let createdProductId: string | null = null;
    if (savePermanent && canSaveToInventory) {
      setSubmitting(true);
      try {
        const res = await fetch("/api/inventory", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
            unit,
            salePrice: Number(price),
            gstRate: Number(gstRate),
            hsnCode: hsnCode.trim() || undefined,
            openingStock: Number(quantity),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { product?: { id: string } };
          createdProductId = data.product?.id ?? null;
        }
      } finally {
        setSubmitting(false);
      }
    }

    onAdd({
      productId: createdProductId,
      name: name.trim(),
      description: description.trim() || undefined,
      hsnCode: hsnCode.trim() || undefined,
      unit,
      quantity: Number(quantity),
      unitPrice: Number(price),
      gstRate: Number(gstRate),
      isCustom: !createdProductId,
    });

    showToast("Item added to bill.", "success");
    onClose();
  }

  return (
    <CustomModal open={open} onClose={onClose} title="Add Custom Item">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Item Name *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Gift Wrapping / Service"
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Description
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[12px] font-semibold mb-1">Qty *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">Unit</label>
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Price (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              GST Rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              HSN Code
            </label>
            <input
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
        </div>
        {canSaveToInventory && (
          <label className="flex items-center gap-2 text-[12px] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={savePermanent}
              onChange={(e) => setSavePermanent(e.target.checked)}
              className="h-4 w-4 rounded border-[#EAECF0]"
            />
            <span>Also save as permanent Inventory product</span>
          </label>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={submitting}>
            {submitting ? "Adding..." : "Add to Bill"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}

export function AddCustomerQuickModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (c: { id: string; name: string; phone: string | null; gstin: string | null }) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, gstin }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error ?? "Failed to add customer.");
        return;
      }
      showToast("Customer created and selected.", "success");
      onCreated({
        id: data.id,
        name: name.trim(),
        phone: phone.trim() || null,
        gstin: gstin.trim() || null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomModal open={open} onClose={onClose} title="Add New Customer">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#EF4444]">
            {error}
          </div>
        )}
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Customer Name *
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-semibold mb-1">
            Phone Number
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98..."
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
          <CustomButton type="submit" disabled={submitting}>
            {submitting ? "Saving..." : "Save Customer"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}

const BUILTIN_PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash (Cash Drawer)",
  upi: "UPI (Manual / Reference)",
  card: "Card Terminal",
  bank_transfer: "Bank Transfer (NEFT / IMPS)",
  credit: "Credit (Udhar)",
};

export function PaymentManageModal({
  open,
  enabledMethods,
  favoriteMethods = [],
  roundOffEnabled,
  onClose,
  onSaved,
}: {
  open: boolean;
  enabledMethods: string[];
  favoriteMethods?: string[];
  roundOffEnabled: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [methods, setMethods] = useState<string[]>(enabledMethods);
  const [favorites, setFavorites] = useState<string[]>(
    favoriteMethods.length > 0 ? favoriteMethods : enabledMethods.slice(0, 4)
  );
  const [customInput, setCustomInput] = useState("");
  const [roundOff, setRoundOff] = useState(roundOffEnabled);
  const [saving, setSaving] = useState(false);

  const allKnownIds = Array.from(
    new Set([...Object.keys(BUILTIN_PAYMENT_LABELS), ...methods])
  );

  function toggleMethod(m: string) {
    setMethods((prev) => {
      if (prev.includes(m)) {
        setFavorites((f) => f.filter((x) => x !== m));
        return prev.filter((x) => x !== m);
      }
      return [...prev, m];
    });
  }

  function toggleFavorite(m: string) {
    if (!methods.includes(m)) return;
    setFavorites((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  }

  function handleAddCustom() {
    const raw = customInput.trim();
    if (!raw) return;
    const id = raw.toLowerCase().replace(/\s+/g, "_");
    if (!methods.includes(id)) {
      setMethods((prev) => [...prev, id]);
    }
    setCustomInput("");
  }

  async function handleSave() {
    if (methods.length === 0) {
      showToast("Keep at least one payment method enabled.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/sales/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabledPaymentMethods: methods,
          favoritePaymentMethods: favorites.filter((f) => methods.includes(f)),
          roundOffEnabled: roundOff,
        }),
      });
      if (!res.ok) {
        showToast("Failed to update payment settings.", "error");
        return;
      }
      showToast("Payment settings updated.", "success");
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <CustomModal open={open} onClose={onClose} title="Manage Payment Settings">
      <div className="space-y-4">
        {/* Add Custom Payment Mode */}
        <div className="flex gap-2">
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="Add new mode (e.g. Cheque, GPay, Paytm, Credit)..."
            className="h-9 flex-1 rounded-xl border border-[#EAECF0] px-3 text-[12px] outline-none focus:border-[#3478F6]"
          />
          <CustomButton type="button" size="sm" variant="secondary" onClick={handleAddCustom}>
            + Add Mode
          </CustomButton>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          <div className="flex items-center justify-between text-[12px] font-semibold text-[#172033]">
            <span>Enabled Payment Methods</span>
            <span className="text-[11px] font-normal text-[#667085]">★ = Show on POS (else in More)</span>
          </div>
          {allKnownIds.map((id) => {
            const enabled = methods.includes(id);
            const isFav = favorites.includes(id);
            const label =
              BUILTIN_PAYMENT_LABELS[id] ||
              id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#EAECF0] px-3 py-2 text-[13px]"
              >
                <label className="flex flex-1 items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleMethod(id)}
                    className="h-4 w-4 rounded border-[#EAECF0]"
                  />
                  <span>{label}</span>
                </label>
                {enabled && (
                  <button
                    type="button"
                    onClick={() => toggleFavorite(id)}
                    title={isFav ? "Remove from Favorites" : "Mark as Favorite (quick show)"}
                    className={`rounded-lg px-2 py-1 text-[12px] font-semibold transition cursor-pointer ${
                      isFav
                        ? "bg-[#FFF7ED] text-[#F59E0B]"
                        : "text-[#98A2B3] hover:bg-[#F7F8FA] hover:text-[#475467]"
                    }`}
                  >
                    {isFav ? "★ Favorite" : "☆ More"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <label className="flex items-center gap-2.5 text-[13px] font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={roundOff}
            onChange={(e) => setRoundOff(e.target.checked)}
            className="h-4 w-4 rounded border-[#EAECF0]"
          />
          <span>Enable automatic Round Off on bill totals</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <CustomButton variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save Settings"}
          </CustomButton>
        </div>
      </div>
    </CustomModal>
  );
}

export function RecordPaymentModal({
  open,
  invoice,
  onClose,
  onSaved,
}: {
  open: boolean;
  invoice: { id: string; invoice_no: string; balance_due: number } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState(
    invoice ? String(invoice.balance_due) : ""
  );
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [refNo, setRefNo] = useState("");
  const [saving, setSaving] = useState(false);

  if (!invoice) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/sales/${invoice.id}`, {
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
        showToast(data.error ?? "Failed to record payment.", "error");
        return;
      }
      showToast("Payment recorded.", "success");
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
      title={`Record Payment • ${invoice.invoice_no}`}
      subtitle={`Balance Due: ₹${invoice.balance_due.toLocaleString("en-IN")}`}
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
            max={invoice.balance_due}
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
            Reference / UTR (Optional)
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
            {saving ? "Recording..." : "Record Payment"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
