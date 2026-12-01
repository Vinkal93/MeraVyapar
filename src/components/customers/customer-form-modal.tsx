"use client";

import { useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

export interface EditableCustomer {
  id: string;
  name: string;
  customer_type?: string;
  phone?: string | null;
  alt_phone?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  business_name?: string | null;
  gst_type?: string;
  gstin?: string | null;
  pan?: string | null;
  category?: string;
  billing_address?: string | null;
  shipping_address?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  credit_limit?: number;
  credit_period_days?: number;
  payment_terms?: string | null;
  notes?: string | null;
  tags?: string | null;
  status?: string;
}

export function CustomerFormModal({
  open,
  customer,
  onClose,
  onSuccess,
}: {
  open: boolean;
  customer?: EditableCustomer | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const isEdit = Boolean(customer);

  const [name, setName] = useState(customer?.name ?? "");
  const [customerType, setCustomerType] = useState(
    customer?.customer_type ?? "retail"
  );
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [altPhone, setAltPhone] = useState(customer?.alt_phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [whatsapp, setWhatsapp] = useState(customer?.whatsapp ?? "");
  const [businessName, setBusinessName] = useState(customer?.business_name ?? "");
  const [gstType, setGstType] = useState(customer?.gst_type ?? "unregistered");
  const [gstin, setGstin] = useState(customer?.gstin ?? "");
  const [pan, setPan] = useState(customer?.pan ?? "");
  const [category, setCategory] = useState(customer?.category ?? "General");
  const [billingAddress, setBillingAddress] = useState(
    customer?.billing_address ?? ""
  );
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [shippingAddress, setShippingAddress] = useState(
    customer?.shipping_address ?? ""
  );
  const [city, setCity] = useState(customer?.city ?? "");
  const [state, setState] = useState(customer?.state ?? "");
  const [pincode, setPincode] = useState(customer?.pincode ?? "");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [openingBalanceType, setOpeningBalanceType] = useState<
    "receivable" | "advance"
  >("receivable");
  const [creditLimit, setCreditLimit] = useState(
    String(customer?.credit_limit ?? 0)
  );
  const [creditPeriodDays, setCreditPeriodDays] = useState(
    String(customer?.credit_period_days ?? 30)
  );
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [tags, setTags] = useState(customer?.tags ?? "");
  const [status, setStatus] = useState(customer?.status ?? "active");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const payload = {
      name: name.trim(),
      customerType,
      phone: phone.trim() || undefined,
      altPhone: altPhone.trim() || undefined,
      email: email.trim() || undefined,
      whatsapp: whatsapp.trim() || undefined,
      businessName: businessName.trim() || undefined,
      gstType,
      gstin: gstin.trim() || undefined,
      pan: pan.trim() || undefined,
      category: category.trim() || "General",
      billingAddress: billingAddress.trim() || undefined,
      shippingAddress: sameAsBilling
        ? billingAddress.trim() || undefined
        : shippingAddress.trim() || undefined,
      city: city.trim() || undefined,
      state: state.trim() || undefined,
      pincode: pincode.trim() || undefined,
      ...(!isEdit
        ? {
            openingBalance: Number(openingBalance || 0),
            openingBalanceType,
          }
        : {}),
      creditLimit: Number(creditLimit || 0),
      creditPeriodDays: Number(creditPeriodDays || 30),
      notes: notes.trim() || undefined,
      tags: tags.trim() || undefined,
      status,
    };

    try {
      const res = await fetch(
        isEdit && customer ? `/api/customers/${customer.id}` : "/api/customers",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save customer.");
        return;
      }
      showToast(
        isEdit ? "Customer updated." : "Customer created successfully.",
        "success"
      );
      onSuccess();
      onClose();
    } catch {
      setError("Network error while saving customer.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Customer" : "Add New Customer"}
      subtitle="Manage contact, GST, address, and credit settings."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Customer Type
            </label>
            <CustomDropdown
              align="left"
              value={customerType as "individual" | "business" | "retail" | "wholesale"}
              onChange={setCustomerType}
              options={[
                { value: "retail", label: "Retail Customer" },
                { value: "wholesale", label: "Wholesale Customer" },
                { value: "business", label: "Business" },
                { value: "individual", label: "Individual" },
              ]}
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Mobile Number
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
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Alternate Mobile
            </label>
            <input
              value={altPhone}
              onChange={(e) => setAltPhone(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              WhatsApp Number
            </label>
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Business Name
            </label>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Customer Category
            </label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              GST Registration Type
            </label>
            <CustomDropdown
              align="left"
              value={gstType}
              onChange={setGstType}
              options={[
                { value: "unregistered", label: "Unregistered" },
                { value: "regular", label: "Registered (Regular)" },
                { value: "composition", label: "Composition" },
              ]}
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              GSTIN (15-char)
            </label>
            <input
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="07AABCS1429B1ZS"
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold mb-1">
              Billing Address
            </label>
            <input
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <label className="sm:col-span-2 flex items-center gap-2 text-[12px] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={sameAsBilling}
              onChange={(e) => setSameAsBilling(e.target.checked)}
              className="h-4 w-4 rounded border-[#EAECF0]"
            />
            <span>Use billing address as shipping address</span>
          </label>

          {!sameAsBilling && (
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-semibold mb-1">
                Shipping Address
              </label>
              <input
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
          )}

          <div>
            <label className="block text-[12px] font-semibold mb-1">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[12px] font-semibold mb-1">State</label>
              <input
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">PIN</label>
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
          </div>

          {!isEdit && (
            <>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  Opening Balance (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  Opening Balance Type
                </label>
                <CustomDropdown
                  align="left"
                  value={openingBalanceType}
                  onChange={setOpeningBalanceType}
                  options={[
                    { value: "receivable", label: "Receivable (To Collect)" },
                    { value: "advance", label: "Advance (Credit)" },
                  ]}
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Credit Limit (₹)
            </label>
            <input
              type="number"
              min="0"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Credit Period (Days)
            </label>
            <input
              type="number"
              min="0"
              value={creditPeriodDays}
              onChange={(e) => setCreditPeriodDays(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">PAN</label>
            <input
              value={pan}
              onChange={(e) => setPan(e.target.value.toUpperCase())}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">Status</label>
            <CustomDropdown
              align="left"
              value={status as "active" | "inactive"}
              onChange={setStatus}
              options={[
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold mb-1">
              Tags / Notes
            </label>
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="mb-2 h-9 w-full rounded-xl border border-[#EAECF0] px-3 text-[12px]"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Customer notes..."
              className="w-full rounded-xl border border-[#EAECF0] p-3 text-[13px]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#EAECF0] pt-4">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={submitting}>
            {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Customer"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
