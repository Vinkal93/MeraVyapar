"use client";

import { useState } from "react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

export interface EditableSupplier {
  id: string;
  name: string;
  supplier_type?: string;
  category?: string;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  business_name?: string | null;
  gstin?: string | null;
  state?: string | null;
  credit_limit?: number;
  status?: string;
}

export function SupplierFormModal({
  open,
  supplier,
  canViewBank,
  onClose,
  onSuccess,
}: {
  open: boolean;
  supplier?: EditableSupplier | null;
  canViewBank: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const isEdit = Boolean(supplier);

  const [name, setName] = useState(supplier?.name ?? "");
  const [supplierType, setSupplierType] = useState(
    supplier?.supplier_type ?? "distributor"
  );
  const [category, setCategory] = useState(supplier?.category ?? "General");
  const [contactPerson, setContactPerson] = useState(
    supplier?.contact_person ?? ""
  );
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [businessName, setBusinessName] = useState(supplier?.business_name ?? "");
  const [gstin, setGstin] = useState(supplier?.gstin ?? "");
  const [billingAddress, setBillingAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState(supplier?.state ?? "");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [openingBalanceType, setOpeningBalanceType] = useState<
    "payable" | "advance"
  >("payable");
  const [creditLimit, setCreditLimit] = useState(
    String(supplier?.credit_limit ?? 0)
  );
  const [bankAccountHolder, setBankAccountHolder] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState(supplier?.status ?? "active");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const payload = {
      name: name.trim(),
      supplierType,
      category: category.trim() || "General",
      contactPerson: contactPerson.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      businessName: businessName.trim() || undefined,
      gstin: gstin.trim() || undefined,
      billingAddress: billingAddress.trim() || undefined,
      city: city.trim() || undefined,
      state: state.trim() || undefined,
      ...(!isEdit
        ? {
            openingBalance: Number(openingBalance || 0),
            openingBalanceType,
          }
        : {}),
      creditLimit: Number(creditLimit || 0),
      ...(canViewBank
        ? {
            bankAccountHolder: bankAccountHolder.trim() || undefined,
            bankName: bankName.trim() || undefined,
            bankAccountNumber: bankAccountNumber.trim() || undefined,
            bankIfsc: bankIfsc.trim() || undefined,
          }
        : {}),
      notes: notes.trim() || undefined,
      status,
    };

    try {
      const res = await fetch(
        isEdit && supplier ? `/api/suppliers/${supplier.id}` : "/api/suppliers",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to save supplier.");
        return;
      }
      showToast(
        isEdit ? "Supplier updated." : "Supplier created successfully.",
        "success"
      );
      onSuccess();
      onClose();
    } catch {
      setError("Network error while saving supplier.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Supplier" : "Add New Supplier"}
      subtitle="Enter supplier contact, GST, credit, and optional bank details."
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
            <label className="block text-[12px] font-semibold mb-1">
              Supplier Type
            </label>
            <CustomDropdown
              align="left"
              value={supplierType}
              onChange={setSupplierType}
              options={[
                { value: "manufacturer", label: "Manufacturer" },
                { value: "distributor", label: "Distributor" },
                { value: "wholesaler", label: "Wholesaler" },
                { value: "retail", label: "Retail Supplier" },
                { value: "service", label: "Service Provider" },
                { value: "other", label: "Other" },
              ]}
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Contact Person
            </label>
            <input
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Category
            </label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Mobile Number
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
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
              GSTIN (15-char)
            </label>
            <input
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">
              Billing Address
            </label>
            <input
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[12px] font-semibold mb-1">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">State</label>
              <input
                value={state}
                onChange={(e) => setState(e.target.value)}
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
                    { value: "payable", label: "Payable (To Pay)" },
                    { value: "advance", label: "Advance Paid" },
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

          {canViewBank && (
            <>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  Bank Account Holder
                </label>
                <input
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  Bank Name
                </label>
                <input
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  Account Number
                </label>
                <input
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">
                  IFSC Code
                </label>
                <input
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  placeholder="SBIN0001234"
                  className="h-10 w-full rounded-xl border border-[#EAECF0] px-3 text-[13px]"
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <label className="block text-[12px] font-semibold mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-[#EAECF0] p-3 text-[13px]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#EAECF0] pt-4">
          <CustomButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton type="submit" disabled={submitting}>
            {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Supplier"}
          </CustomButton>
        </div>
      </form>
    </CustomModal>
  );
}
