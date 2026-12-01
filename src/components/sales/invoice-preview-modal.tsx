"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import {
  CustomButton,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/primitives";

type PrintFormat = "a4" | "thermal80" | "thermal58";

interface InvoiceDetailPayload {
  invoice: {
    id: string;
    invoice_no: string;
    customer_name: string;
    customer_phone: string | null;
    customer_gstin: string | null;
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
    payment_status: string;
    invoice_date: string;
    created_at: string;
  };
  business: {
    name: string;
    gstin: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  items: Array<{
    id: string;
    product_name: string;
    sku: string | null;
    hsn_code: string | null;
    unit: string;
    quantity: number;
    unit_price: number;
    tax_amount: number;
    line_total: number;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    payment_method: string;
    reference_no: string | null;
  }>;
}

export function InvoicePreviewModal({
  open,
  invoiceId,
  onClose,
}: {
  open: boolean;
  invoiceId: string | null;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<PrintFormat>("a4");
  const [data, setData] = useState<InvoiceDetailPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(open && invoiceId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !invoiceId) return;
    let active = true;
    fetch(`/api/sales/${invoiceId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load invoice.");
        return (await res.json()) as InvoiceDetailPayload;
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
  }, [open, invoiceId]);

  const widthClass =
    format === "thermal58"
      ? "max-w-[260px] mx-auto font-mono text-[11px]"
      : format === "thermal80"
        ? "max-w-[340px] mx-auto font-mono text-[12px]"
        : "w-full text-[13px]";

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={data ? `Invoice ${data.invoice.invoice_no}` : "Invoice Preview"}
      subtitle="Saved invoice snapshot • Ready for A4 or thermal printing"
      maxWidthClass="max-w-2xl"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-1 rounded-xl bg-[#F7F8FA] p-1 border border-[#EAECF0]">
          {(
            [
              { id: "a4", label: "A4 Invoice" },
              { id: "thermal80", label: "Thermal 80mm" },
              { id: "thermal58", label: "Thermal 58mm" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                format === f.id
                  ? "bg-white text-[#172033] shadow-2xs"
                  : "text-[#667085]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <CustomButton
          onClick={() => window.print()}
          disabled={!data}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print / Save PDF</span>
        </CustomButton>
      </div>

      {loading ? (
        <LoadingSkeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState message={error} />
      ) : data ? (
        <div
          className={`rounded-2xl border border-[#EAECF0] bg-white p-5 ${widthClass}`}
        >
          <div className="border-b border-[#EAECF0] pb-3 text-center sm:text-left flex flex-col sm:flex-row sm:justify-between gap-2">
            <div>
              <p className="text-[16px] font-extrabold text-[#172033]">
                {data.business?.name ?? "Mera Vyapar"}
              </p>
              {data.business?.gstin && (
                <p className="text-[11px] text-[#667085]">
                  GSTIN: {data.business.gstin}
                </p>
              )}
              {data.business?.address && (
                <p className="text-[11px] text-[#667085]">
                  {data.business.address}
                </p>
              )}
            </div>
            <div className="sm:text-right">
              <p className="font-bold text-[#172033]">
                {data.invoice.invoice_no}
              </p>
              <p className="text-[11px] text-[#667085]">
                Date: {data.invoice.invoice_date}
              </p>
              <p className="text-[11px] font-semibold uppercase text-[#3478F6]">
                {data.invoice.payment_status.replace("_", " ")}
              </p>
            </div>
          </div>

          <div className="py-2.5 border-b border-[#EAECF0] text-[12px]">
            <p className="text-[#667085]">
              Billed To:{" "}
              <strong className="text-[#172033]">
                {data.invoice.customer_name}
              </strong>
              {data.invoice.customer_phone
                ? ` (${data.invoice.customer_phone})`
                : ""}
            </p>
            {data.invoice.customer_gstin && (
              <p className="text-[11px] text-[#667085]">
                Customer GSTIN: {data.invoice.customer_gstin}
              </p>
            )}
          </div>

          <table className="w-full my-3 text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAECF0] text-[11px] text-[#667085]">
                <th className="py-1.5">Item</th>
                <th className="py-1.5 text-right">Qty</th>
                <th className="py-1.5 text-right">Rate</th>
                <th className="py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F4F7]">
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-2">
                    <p className="font-semibold text-[#172033]">
                      {item.product_name}
                    </p>
                    {item.hsn_code && (
                      <p className="text-[10px] text-[#98A2B3]">
                        HSN: {item.hsn_code}
                      </p>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-2 text-right">
                    ₹{item.unit_price.toLocaleString("en-IN")}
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
              <span>₹{data.invoice.subtotal.toLocaleString("en-IN")}</span>
            </div>
            {data.invoice.discount_amount > 0 && (
              <div className="flex justify-between text-[#10B981]">
                <span>Discount</span>
                <span>
                  - ₹{data.invoice.discount_amount.toLocaleString("en-IN")}
                </span>
              </div>
            )}
            {data.invoice.cgst_amount > 0 && (
              <div className="flex justify-between text-[#667085]">
                <span>CGST + SGST</span>
                <span>
                  ₹
                  {(
                    data.invoice.cgst_amount + data.invoice.sgst_amount
                  ).toLocaleString("en-IN")}
                </span>
              </div>
            )}
            {data.invoice.igst_amount > 0 && (
              <div className="flex justify-between text-[#667085]">
                <span>IGST</span>
                <span>₹{data.invoice.igst_amount.toLocaleString("en-IN")}</span>
              </div>
            )}
            {data.invoice.shipping_charges > 0 && (
              <div className="flex justify-between text-[#667085]">
                <span>Shipping / Charges</span>
                <span>
                  ₹{data.invoice.shipping_charges.toLocaleString("en-IN")}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#EAECF0] pt-2 text-[15px] font-extrabold text-[#172033]">
              <span>Total Amount</span>
              <span>₹{data.invoice.total_amount.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-[#667085]">Paid</span>
              <span>₹{data.invoice.paid_amount.toLocaleString("en-IN")}</span>
            </div>
            {data.invoice.balance_due > 0 && (
              <div className="flex justify-between text-[12px] font-bold text-[#EF4444]">
                <span>Balance Due</span>
                <span>₹{data.invoice.balance_due.toLocaleString("en-IN")}</span>
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-dashed border-[#EAECF0] pt-3 text-center text-[11px] text-[#98A2B3]">
            Thank you for your business! • Generated by Mera Vyapar
          </p>
        </div>
      ) : null}
    </CustomModal>
  );
}
