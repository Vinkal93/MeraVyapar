"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { downloadInvoicePdf, type InvoiceCustomizationOptions } from "@/lib/pdf-invoice";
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
  customization?: InvoiceCustomizationOptions;
  qrDataUrl?: string | null;
  verificationUrl?: string;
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

        <div className="flex items-center gap-2">
          <CustomButton
            variant="secondary"
            onClick={() => {
              if (!data) return;
              const win = window.open("", "_blank", "width=900,height=800");
              if (!win) {
                window.print();
                return;
              }
              const inv = data.invoice;
              const biz = data.business;
              const rows = data.items
                .map(
                  (it) =>
                    `<tr><td style="padding:6px;border-bottom:1px solid #e2e8f0;">${it.product_name}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">${it.quantity} ${it.unit}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(it.unit_price).toFixed(2)}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(it.tax_amount).toFixed(2)}</td><td style="padding:6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">₹${Number(it.line_total).toFixed(2)}</td></tr>`
                )
                .join("");
              win.document.write(`<!doctype html><html><head><title>Invoice ${inv.invoice_no}</title></head><body style="font-family:system-ui,sans-serif;padding:24px;color:#172033;max-width:${format === "a4" ? "800px" : "320px"};margin:auto;">
                <div style="display:flex;justify-content:space-between;border-bottom:2px solid #172033;padding-bottom:10px;margin-bottom:12px;">
                  <div><h2 style="margin:0;">${biz?.name || "Mera Vyapar"}</h2><div style="font-size:11px;color:#475467;">${biz?.address || ""} ${biz?.gstin ? `• GSTIN: ${biz.gstin}` : ""}</div></div>
                  <div style="text-align:right;"><strong>${inv.invoice_no}</strong><div style="font-size:11px;">${inv.invoice_date}</div></div>
                </div>
                <div style="font-size:12px;margin-bottom:12px;"><strong>Bill To:</strong> ${inv.customer_name} ${inv.customer_phone ? `• ${inv.customer_phone}` : ""}</div>
                <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;"><thead><tr style="background:#172033;color:#fff;"><th style="padding:6px;text-align:left;">Item</th><th style="padding:6px;text-align:right;">Qty</th><th style="padding:6px;text-align:right;">Rate</th><th style="padding:6px;text-align:right;">Tax</th><th style="padding:6px;text-align:right;">Total</th></tr></thead><tbody>${rows}</tbody></table>
                <div style="display:flex;justify-content:space-between;align-items:flex-end;">
                  ${data.qrDataUrl ? `<div><img src="${data.qrDataUrl}" width="72" height="72" alt="QR"/><div style="font-size:10px;color:#475467;">Scan to Verify</div></div>` : "<div></div>"}
                  <div style="text-align:right;font-size:12px;"><div>Subtotal: ₹${Number(inv.subtotal).toFixed(2)}</div><div>Tax: ₹${Number(inv.tax_amount).toFixed(2)}</div><div style="font-size:15px;font-weight:800;margin-top:4px;">Total: ₹${Number(inv.total_amount).toFixed(2)}</div><div>Paid: ₹${Number(inv.paid_amount).toFixed(2)} • Due: ₹${Number(inv.balance_due).toFixed(2)}</div></div>
                </div>
                <script>window.onload=function(){window.print();window.close();}</script>
              </body></html>`);
              win.document.close();
            }}
            disabled={!data}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print</span>
          </CustomButton>
          <CustomButton
            onClick={() => data && downloadInvoicePdf(data)}
            disabled={!data}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download PDF</span>
          </CustomButton>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState message={error} />
      ) : data ? (
        <div
          className={`mx-auto rounded-2xl border border-[#EAECF0] bg-white text-[#172033] print:border-0 print:shadow-none ${
            format === "thermal58"
              ? "max-w-[260px] p-3 font-mono text-[11px]"
              : format === "thermal80"
                ? "max-w-[340px] p-4 font-mono text-[12px]"
                : "max-w-[740px] overflow-hidden text-[13px] shadow-xs"
          }`}
        >
          {/* Header Banner */}
          {format === "a4" ? (
            <div className="flex flex-col gap-3 bg-[#172033] px-6 py-5 text-white sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="inline-block rounded-md bg-[#3478F6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  Tax Invoice
                </span>
                <p className="mt-1.5 text-[18px] font-extrabold">
                  {data.business?.name ?? "Mera Vyapar"}
                </p>
                {data.business?.gstin && (
                  <p className="text-[11px] text-[#CBD5E1]">
                    GSTIN: <span className="font-mono font-semibold">{data.business.gstin}</span>
                  </p>
                )}
                {data.business?.address && (
                  <p className="text-[11px] text-[#CBD5E1]">
                    {data.business.address}
                  </p>
                )}
              </div>
              <div className="sm:text-right">
                <p className="font-mono text-[16px] font-extrabold text-white">
                  {data.invoice.invoice_no}
                </p>
                <p className="mt-0.5 text-[11px] text-[#CBD5E1]">
                  Invoice Date: {data.invoice.invoice_date}
                </p>
                <span className="mt-1.5 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#93C5FD]">
                  {data.invoice.payment_status.replace("_", " ")}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 border-b border-dashed border-[#D0D5DD] pb-3">
              <p className="text-[15px] font-extrabold text-[#172033]">
                {data.business?.name ?? "Mera Vyapar"}
              </p>
              {data.business?.gstin && (
                <p className="text-[11px] text-[#667085]">GSTIN: {data.business.gstin}</p>
              )}
              <p className="font-bold text-[#172033]">
                {data.invoice.invoice_no} • {data.invoice.invoice_date}
              </p>
            </div>
          )}

          <div className={format === "a4" ? "p-6" : ""}>
            {/* Bill To Box */}
            <div className="mb-4 rounded-xl border border-[#EAECF0] bg-[#F8FAFC] p-3.5 text-[12px]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                Billed To
              </p>
              <p className="mt-0.5 text-[14px] font-bold text-[#172033]">
                {data.invoice.customer_name}
                {data.invoice.customer_phone ? ` (${data.invoice.customer_phone})` : ""}
              </p>
              {data.invoice.customer_gstin && (
                <p className="mt-0.5 font-mono text-[11px] text-[#475467]">
                  Customer GSTIN: {data.invoice.customer_gstin}
                </p>
              )}
            </div>

            {/* Colored Item Table */}
            <div className="overflow-x-auto rounded-xl border border-[#EAECF0]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr
                    className={
                      format === "a4"
                        ? "bg-[#172033] text-[11px] font-semibold uppercase tracking-wider text-white"
                        : "border-b border-[#EAECF0] text-[11px] text-[#667085]"
                    }
                  >
                    <th className="px-3 py-2.5">#</th>
                    <th className="px-3 py-2.5">Item &amp; HSN</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Rate</th>
                    {format === "a4" && <th className="px-3 py-2.5 text-right">Tax</th>}
                    <th className="px-3 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {data.items.map((item, idx) => (
                    <tr
                      key={item.id}
                      className={idx % 2 === 1 && format === "a4" ? "bg-[#F8FAFC]" : "bg-white"}
                    >
                      <td className="px-3 py-2.5 text-[12px] text-[#667085]">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#172033]">{item.product_name}</p>
                        {(item.hsn_code || item.sku) && (
                          <p className="text-[10px] text-[#667085]">
                            {item.hsn_code ? `HSN: ${item.hsn_code}` : ""}
                            {item.hsn_code && item.sku ? " • " : ""}
                            {item.sku ? `SKU: ${item.sku}` : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        ₹{item.unit_price.toLocaleString("en-IN")}
                      </td>
                      {format === "a4" && (
                        <td className="px-3 py-2.5 text-right text-[#475467]">
                          ₹{item.tax_amount.toLocaleString("en-IN")}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-semibold text-[#172033]">
                        ₹{item.line_total.toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals & Tax Summary */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#EAECF0] bg-[#F8FAFC] p-3.5 text-[11px] text-[#475467]">
                <p className="font-bold uppercase tracking-wider text-[#172033]">
                  Tax &amp; Payment Info
                </p>
                <p className="mt-1">
                  Payments Recorded:{" "}
                  {data.payments.length > 0
                    ? data.payments
                        .map((p) => `${p.payment_method.toUpperCase()} ₹${p.amount}`)
                        .join(", ")
                    : "None"}
                </p>
                <p className="mt-3 text-[10px] text-[#667085]">
                  This is a computer-generated GST invoice from Mera Vyapar.
                </p>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#EAECF0] bg-[#F8FAFC] p-3.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#667085]">Taxable Subtotal</span>
                  <span>₹{data.invoice.subtotal.toLocaleString("en-IN")}</span>
                </div>
                {data.invoice.discount_amount > 0 && (
                  <div className="flex justify-between text-[#10B981]">
                    <span>Discount</span>
                    <span>- ₹{data.invoice.discount_amount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {data.invoice.cgst_amount > 0 && (
                  <>
                    <div className="flex justify-between text-[#667085]">
                      <span>CGST</span>
                      <span>₹{data.invoice.cgst_amount.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[#667085]">
                      <span>SGST</span>
                      <span>₹{data.invoice.sgst_amount.toLocaleString("en-IN")}</span>
                    </div>
                  </>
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
                    <span>₹{data.invoice.shipping_charges.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#D0D5DD] pt-2 text-[15px] font-extrabold text-[#172033]">
                  <span>Grand Total</span>
                  <span className="text-[#3478F6]">
                    ₹{data.invoice.total_amount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between text-[12px]">
                  <span className="text-[#667085]">Amount Paid</span>
                  <span>₹{data.invoice.paid_amount.toLocaleString("en-IN")}</span>
                </div>
                {data.invoice.balance_due > 0 && (
                  <div className="flex justify-between text-[12px] font-bold text-[#EF4444]">
                    <span>Balance Due</span>
                    <span>₹{data.invoice.balance_due.toLocaleString("en-IN")}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </CustomModal>
  );
}
