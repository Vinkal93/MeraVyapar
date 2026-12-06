"use client";

import { Check, Download, Eye, Palette, Printer } from "lucide-react";
import {
  INVOICE_TEMPLATES,
  getInvoiceTemplateMeta,
  type InvoicePaperSize,
  type InvoiceTemplateId,
} from "@/config/invoice-templates";
import { downloadInvoicePdf } from "@/lib/pdf-invoice";

interface InvoiceCustomizationPanelProps {
  businessName: string;
  prefs: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}

export function InvoiceCustomizationPanel({
  businessName,
  prefs,
  onChange,
}: InvoiceCustomizationPanelProps) {
  const selectedId = (String(prefs.invoice_template_id || "classic_business") as InvoiceTemplateId);
  const meta = getInvoiceTemplateMeta(selectedId);
  const primaryColor = String(prefs.invoice_primary_color || meta.defaultPrimary);
  const secondaryColor = String(prefs.invoice_secondary_color || meta.defaultSecondary);
  const paperSize = (String(prefs.invoice_paper_size || meta.recommendedPaper) as InvoicePaperSize);

  const handleTestPdf = () => {
    downloadInvoicePdf({
      invoice: {
        invoice_no: "INV-2026-001",
        customer_name: "Sample Customer Pvt Ltd",
        customer_phone: "+91 98765 43210",
        customer_gstin: "27ABCDE1234F1Z5",
        status: "confirmed",
        subtotal: 10000,
        discount_amount: 0,
        shipping_charges: 0,
        cgst_amount: 900,
        sgst_amount: 900,
        igst_amount: 0,
        tax_amount: 1800,
        round_off: 0,
        total_amount: 11800,
        paid_amount: 5000,
        balance_due: 6800,
        payment_status: "partial",
        invoice_date: new Date().toISOString().slice(0, 10),
      },
      business: {
        name: businessName || "Mera Vyapar Business",
        gstin: "27AABCU9603R1ZM",
        address: "123 Market Road, Mumbai, Maharashtra",
        phone: "+91 98200 12345",
        email: "billing@meravyapar.in",
      },
      items: [
        {
          product_name: "UltraTech Cement 50kg",
          sku: "CEM-001",
          hsn_code: "2523",
          unit: "bag",
          quantity: 20,
          unit_price: 400,
          tax_amount: 1440,
          line_total: 9440,
        },
        {
          product_name: "TMT Steel Bar 12mm",
          sku: "STL-012",
          hsn_code: "7214",
          unit: "pcs",
          quantity: 4,
          unit_price: 500,
          tax_amount: 360,
          line_total: 2360,
        },
      ],
      customization: {
        templateId: selectedId,
        primaryColor,
        secondaryColor,
        paperSize,
        showHsn: Boolean(prefs.show_hsn ?? 1),
        showTaxBreakdown: Boolean(prefs.show_tax_breakdown ?? 1),
        showBankDetails: Boolean(prefs.show_bank_details ?? 0),
        showUpiQr: Boolean(prefs.show_upi_qr ?? 0),
        showSignature: Boolean(prefs.show_signature ?? 1),
        footerText: String(prefs.invoice_footer || "Thank you for your business!"),
        termsText: String(prefs.default_terms || ""),
        bankName: String(prefs.bank_name || ""),
        accountNumber: String(prefs.account_number || ""),
        ifsc: String(prefs.ifsc || ""),
        upiId: String(prefs.upi_id || ""),
      },
    });
  };

  return (
    <div className="space-y-5 border-t border-[#EAECF0] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-[14px] font-semibold text-[#172033] flex items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-600" />
            Invoice Customization — 12 Professional Templates
          </h4>
          <p className="text-[12px] text-[#667085]">
            Choose a layout, paper size &amp; brand colors. Used across PDF downloads and print previews.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTestPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Test PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print Preview
          </button>
        </div>
      </div>

      {/* 12 Template Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {INVOICE_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() =>
                onChange({
                  invoice_template_id: tpl.id,
                  invoice_primary_color: tpl.defaultPrimary,
                  invoice_secondary_color: tpl.defaultSecondary,
                  invoice_paper_size: tpl.recommendedPaper,
                })
              }
              className={`relative rounded-xl border p-3 text-left transition-all cursor-pointer ${
                active
                  ? "border-indigo-600 bg-indigo-50/50 ring-2 ring-indigo-600/20"
                  : "border-[#EAECF0] bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/10"
                    style={{ backgroundColor: tpl.defaultPrimary }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/10"
                    style={{ backgroundColor: tpl.defaultSecondary }}
                  />
                </div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {tpl.recommendedPaper}
                </span>
              </div>
              <div className="mt-2 text-xs font-bold text-[#172033] flex items-center justify-between">
                <span>{tpl.name}</span>
                {active && <Check className="h-3.5 w-3.5 text-indigo-600" />}
              </div>
              <p className="mt-0.5 text-[11px] text-[#667085] leading-snug">{tpl.tagline}</p>
            </button>
          );
        })}
      </div>

      {/* Colors, Paper Size & Live Mini Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-4">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Theme &amp; Paper Controls
          </h5>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#172033]">Primary Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => onChange({ invoice_primary_color: e.target.value })}
                  className="h-8 w-10 rounded border border-[#EAECF0] cursor-pointer"
                />
                <span className="text-xs font-mono text-[#475467]">{primaryColor}</span>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#172033]">Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => onChange({ invoice_secondary_color: e.target.value })}
                  className="h-8 w-10 rounded border border-[#EAECF0] cursor-pointer"
                />
                <span className="text-xs font-mono text-[#475467]">{secondaryColor}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#172033]">Paper Size</label>
            <div className="flex gap-2">
              {(["A4", "A5", "Thermal"] as InvoicePaperSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChange({ invoice_paper_size: sz })}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                    paperSize === sz
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-[#EAECF0] bg-white text-[#475467] hover:bg-slate-50"
                  }`}
                >
                  {sz === "Thermal" ? "Thermal (80mm)" : sz}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Preview */}
        <div className="lg:col-span-7 rounded-xl border border-[#EAECF0] bg-slate-100/70 p-4">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#667085]">
            <span className="flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" /> Live Preview: {meta.name} ({paperSize})
            </span>
          </div>
          <div
            className={`mx-auto rounded-lg bg-white shadow-sm overflow-hidden text-[11px] ${
              paperSize === "Thermal" ? "max-w-[260px] font-mono" : "w-full"
            } ${meta.id === "elegant_border" ? "ring-2 ring-offset-2" : ""}`}
            style={
              meta.id === "elegant_border"
                ? { borderColor: primaryColor, borderWidth: 2, borderStyle: "solid" }
                : { border: "1px solid #EAECF0" }
            }
          >
            <div
              className="px-4 py-3 flex items-center justify-between"
              style={
                meta.id === "premium_corporate" ||
                meta.id === "professional_dark" ||
                meta.id === "professional_blue"
                  ? { backgroundColor: primaryColor, color: "#FFFFFF" }
                  : { borderBottom: `2px solid ${secondaryColor}` }
              }
            >
              <div>
                <div className="font-bold text-sm">{businessName || "Mera Vyapar Business"}</div>
                <div className="text-[10px] opacity-80">GSTIN: 27AABCU9603R1ZM</div>
              </div>
              <div className="text-right">
                <div
                  className="font-extrabold tracking-wide text-xs"
                  style={
                    meta.id === "premium_corporate" ||
                    meta.id === "professional_dark" ||
                    meta.id === "professional_blue"
                      ? { color: "#FFFFFF" }
                      : { color: secondaryColor }
                  }
                >
                  {meta.id === "gst_detailed" ? "TAX INVOICE" : "INVOICE"}
                </div>
                <div className="text-[10px] opacity-80">#INV-2026-001</div>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              <div className="flex justify-between text-[10px] text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">Bill To:</span> Sample Customer
                </div>
                <div>Date: {new Date().toISOString().slice(0, 10)}</div>
              </div>

              <div className="rounded border border-slate-200 overflow-hidden">
                <div
                  className="grid grid-cols-12 px-2.5 py-1.5 text-[10px] font-bold text-white"
                  style={{
                    backgroundColor: meta.id === "clean_monochrome" ? "#222222" : primaryColor,
                  }}
                >
                  <span className="col-span-6">Item</span>
                  <span className="col-span-2 text-right">Qty</span>
                  <span className="col-span-4 text-right">Amount</span>
                </div>
                <div className="grid grid-cols-12 px-2.5 py-1.5 text-[10px] text-slate-700 border-t border-slate-100">
                  <span className="col-span-6">UltraTech Cement 50kg</span>
                  <span className="col-span-2 text-right">20 bag</span>
                  <span className="col-span-4 text-right font-semibold">₹9,440.00</span>
                </div>
              </div>

              <div className="flex justify-between items-center pt-1 text-[10px]">
                <span className="text-slate-500">
                  {prefs.show_upi_qr ? "UPI QR: Enabled" : "Payment: Partial"}
                </span>
                <span className="font-bold text-slate-900">Grand Total: ₹11,800.00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
