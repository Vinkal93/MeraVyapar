import { jsPDF } from "jspdf";
import {
  getInvoiceTemplateMeta,
  type InvoicePaperSize,
  type InvoiceTemplateId,
} from "@/config/invoice-templates";

export interface InvoiceCustomizationOptions {
  templateId?: InvoiceTemplateId | string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  paperSize?: InvoicePaperSize | string | null;
  showHsn?: boolean;
  showTaxBreakdown?: boolean;
  showBankDetails?: boolean;
  showUpiQr?: boolean;
  showSignature?: boolean;
  signatureUrl?: string | null;
  logoUrl?: string | null;
  footerText?: string | null;
  termsText?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  ifsc?: string | null;
  upiId?: string | null;
}

export interface InvoicePdfPayload {
  invoice: {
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
  };
  business: {
    name: string;
    gstin: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  items: Array<{
    product_name: string;
    sku: string | null;
    hsn_code: string | null;
    unit: string;
    quantity: number;
    unit_price: number;
    tax_amount: number;
    line_total: number;
  }>;
  customization?: InvoiceCustomizationOptions;
  qrDataUrl?: string | null;
}

function money(val: number): string {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function renderThermalPdf(data: InvoicePdfPayload, footerText: string) {
  const inv = data.invoice;
  const biz = data.business;
  const widthPt = 226; // 80mm thermal
  const hasQr = Boolean(data.qrDataUrl);
  const hasSig = data.customization?.showSignature !== false && Boolean(data.customization?.signatureUrl);
  const estHeight = Math.max(420, 260 + data.items.length * 24 + (hasQr ? 92 : 0) + (hasSig ? 48 : 0));
  const doc = new jsPDF({ unit: "pt", format: [widthPt, estHeight] });
  const m = 12;
  let y = 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(biz?.name || "Mera Vyapar", widthPt / 2, y, { align: "center" });
  y += 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  if (biz?.address) {
    const addrLines = doc.splitTextToSize(biz.address, widthPt - m * 2) as string[];
    for (const line of addrLines.slice(0, 2)) {
      doc.text(line, widthPt / 2, y, { align: "center" });
      y += 9;
    }
  }
  if (biz?.phone) {
    doc.text(`Ph: ${biz.phone}`, widthPt / 2, y, { align: "center" });
    y += 10;
  }
  if (biz?.gstin) {
    doc.text(`GSTIN: ${biz.gstin}`, widthPt / 2, y, { align: "center" });
    y += 10;
  }
  doc.line(m, y, widthPt - m, y);
  y += 11;

  doc.setFont("helvetica", "bold");
  doc.text(`Bill: ${inv.invoice_no}`, m, y);
  doc.setFont("helvetica", "normal");
  doc.text(inv.invoice_date, widthPt - m, y, { align: "right" });
  y += 10;
  doc.text(`Cust: ${inv.customer_name || "Walk-in"}`, m, y);
  y += 8;
  doc.line(m, y, widthPt - m, y);
  y += 11;

  doc.setFont("helvetica", "bold");
  doc.text("Item", m, y);
  doc.text("Qty", widthPt - 72, y, { align: "right" });
  doc.text("Amt", widthPt - m, y, { align: "right" });
  y += 8;
  doc.setFont("helvetica", "normal");
  for (const it of data.items) {
    doc.text(it.product_name.slice(0, 22), m, y);
    doc.text(`${it.quantity}`, widthPt - 72, y, { align: "right" });
    doc.text(Number(it.line_total || 0).toFixed(2), widthPt - m, y, { align: "right" });
    y += 12;
  }
  doc.line(m, y, widthPt - m, y);
  y += 12;

  if (inv.tax_amount > 0) {
    doc.setFontSize(7.5);
    doc.text("Subtotal", m, y);
    doc.text(money(inv.subtotal), widthPt - m, y, { align: "right" });
    y += 10;
    doc.text("GST", m, y);
    doc.text(money(inv.tax_amount), widthPt - m, y, { align: "right" });
    y += 10;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("TOTAL", m, y);
  doc.text(money(inv.total_amount), widthPt - m, y, { align: "right" });
  y += 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(`Paid: ${money(inv.paid_amount)}  Due: ${money(inv.balance_due)}`, m, y);
  y += 14;

  if (hasQr && data.qrDataUrl) {
    try {
      const qrSize = 68;
      doc.addImage(data.qrDataUrl, "PNG", (widthPt - qrSize) / 2, y, qrSize, qrSize);
      y += qrSize + 9;
      doc.setFontSize(7);
      doc.text("Scan QR to Verify Invoice", widthPt / 2, y, { align: "center" });
      y += 12;
    } catch {
      // ignore invalid QR image
    }
  }

  if (hasSig && data.customization?.signatureUrl) {
    try {
      const sigW = 80;
      const sigH = 28;
      doc.addImage(data.customization.signatureUrl, "PNG", (widthPt - sigW) / 2, y, sigW, sigH);
      y += sigH + 8;
      doc.setFontSize(7);
      doc.text("Authorized Signatory", widthPt / 2, y, { align: "center" });
      y += 12;
    } catch {
      // ignore invalid signature image
    }
  }

  doc.setFontSize(7);
  doc.text(footerText.slice(0, 40), widthPt / 2, y, { align: "center" });
  doc.save(`Invoice-${inv.invoice_no}.pdf`);
}

export function downloadInvoicePdf(data: InvoicePdfPayload) {
  const custom = data.customization || {};
  const meta = getInvoiceTemplateMeta(custom.templateId);
  const paperSize = (custom.paperSize as InvoicePaperSize) || meta.recommendedPaper;
  const footerText = custom.footerText || "Thank You For Your Business! • Generated by Mera Vyapar";

  if (paperSize === "Thermal" || meta.id === "compact_thermal") {
    renderThermalPdf(data, footerText);
    return;
  }

  const format = paperSize === "A5" ? "a5" : "a4";
  const doc = new jsPDF({ unit: "pt", format });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = paperSize === "A5" ? 26 : 40;
  const primaryRgb = hexToRgb(custom.primaryColor || meta.defaultPrimary, [23, 32, 51]);
  const secondaryRgb = hexToRgb(custom.secondaryColor || meta.defaultSecondary, [52, 120, 246]);
  const isMono = meta.id === "clean_monochrome";
  const isFramed = meta.id === "elegant_border";
  const isBannerHeader =
    meta.id === "premium_corporate" || meta.id === "professional_dark" || meta.id === "professional_blue";
  const monoTextRgb: [number, number, number] = [17, 17, 17];
  const monoFillRgb: [number, number, number] = [230, 230, 230];
  const whiteRgb: [number, number, number] = [255, 255, 255];
  const blueHighlightRgb: [number, number, number] = [219, 234, 254];
  const mutedTextRgb: [number, number, number] = [71, 84, 103];

  if (isFramed) {
    doc.setDrawColor(...primaryRgb);
    doc.setLineWidth(1.5);
    doc.rect(18, 18, pageW - 36, pageH - 36);
    doc.setLineWidth(0.5);
    doc.rect(22, 22, pageW - 44, pageH - 44);
  }

  const inv = data.invoice;
  const biz = data.business;
  let y = 44;

  if (isBannerHeader) {
    doc.setFillColor(...primaryRgb);
    doc.rect(0, 0, pageW, 96, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text(biz?.name || "Mera Vyapar Business", margin, 38);
    doc.setFontSize(20);
    doc.text("TAX INVOICE", pageW - margin, 38, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      [biz?.address, biz?.phone ? `Ph: ${biz.phone}` : "", biz?.gstin ? `GSTIN: ${biz.gstin}` : ""]
        .filter(Boolean)
        .join("  |  "),
      margin,
      58
    );
    doc.text(`#${inv.invoice_no}  •  ${inv.invoice_date}  •  ${inv.payment_status.toUpperCase()}`, pageW - margin, 58, {
      align: "right",
    });
    y = 118;
  } else {
    if (meta.id === "modern_minimal") {
      doc.setFillColor(...secondaryRgb);
      doc.rect(margin - 10, y - 14, 4, 54, "F");
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(...(isMono ? monoTextRgb : primaryRgb));
    doc.text(biz?.name || "Mera Vyapar Business", margin, y);

    doc.setFontSize(20);
    doc.setTextColor(...(isMono ? monoTextRgb : secondaryRgb));
    doc.text(meta.id === "gst_detailed" ? "TAX INVOICE" : "INVOICE", pageW - margin, y, {
      align: "right",
    });

    y += 18;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 84, 103);
    if (biz?.address) {
      doc.text(biz.address, margin, y);
      y += 13;
    }
    if (biz?.phone || biz?.email) {
      doc.text(
        [biz?.phone ? `Phone: ${biz.phone}` : "", biz?.email ? `Email: ${biz.email}` : ""]
          .filter(Boolean)
          .join("  |  "),
        margin,
        y
      );
      y += 13;
    }
    if (biz?.gstin) {
      doc.text(`GSTIN: ${biz.gstin}`, margin, y);
      y += 13;
    }

    const metaY = 64;
    doc.setFontSize(9);
    doc.setTextColor(71, 84, 103);
    doc.text("DATE:", pageW - margin - 130, metaY);
    doc.text("INVOICE #:", pageW - margin - 130, metaY + 14);
    doc.text("STATUS:", pageW - margin - 130, metaY + 28);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 32, 51);
    doc.text(inv.invoice_date, pageW - margin, metaY, { align: "right" });
    doc.text(inv.invoice_no, pageW - margin, metaY + 14, { align: "right" });
    doc.text(inv.payment_status.toUpperCase(), pageW - margin, metaY + 28, { align: "right" });
    y = Math.max(y + 12, 124);
  }

  // BILL TO
  doc.setFillColor(...(isMono ? monoFillRgb : primaryRgb));
  doc.rect(margin, y, 220, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...(isMono ? monoTextRgb : whiteRgb));
  doc.text("BILL TO", margin + 8, y + 12.5);

  y += 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(23, 32, 51);
  doc.text(inv.customer_name || "Walk-in Customer", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 84, 103);
  if (inv.customer_phone) {
    doc.text(`Phone: ${inv.customer_phone}`, margin, y);
    y += 12;
  }
  if (inv.customer_gstin) {
    doc.text(`GSTIN: ${inv.customer_gstin}`, margin, y);
    y += 12;
  }
  y += 12;

  // Items Table
  const colX = {
    item: margin + 8,
    qty: pageW - margin - 210,
    rate: pageW - margin - 150,
    tax: pageW - margin - 85,
    total: pageW - margin - 8,
  };

  doc.setFillColor(...(isMono ? monoFillRgb : primaryRgb));
  doc.rect(margin, y, pageW - margin * 2, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...(isMono ? monoTextRgb : whiteRgb));
  doc.text(custom.showHsn === false ? "DESCRIPTION" : "DESCRIPTION / HSN", colX.item, y + 14.5);
  doc.text("QTY", colX.qty, y + 14.5, { align: "right" });
  doc.text("RATE", colX.rate, y + 14.5, { align: "right" });
  doc.text("TAX", colX.tax, y + 14.5, { align: "right" });
  doc.text("TOTAL", colX.total, y + 14.5, { align: "right" });

  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  data.items.forEach((it, idx) => {
    if (y > pageH - 150) {
      doc.addPage();
      y = 48;
    }
    if (!isMono && idx % 2 === 1) {
      doc.setFillColor(246, 248, 252);
      doc.rect(margin, y, pageW - margin * 2, 21, "F");
    }
    doc.setTextColor(23, 32, 51);
    const label =
      custom.showHsn !== false && it.hsn_code ? `${it.product_name} (HSN: ${it.hsn_code})` : it.product_name;
    doc.text(label.slice(0, 42), colX.item, y + 14);
    doc.text(`${it.quantity} ${it.unit}`, colX.qty, y + 14, { align: "right" });
    doc.text(money(it.unit_price), colX.rate, y + 14, { align: "right" });
    doc.text(money(it.tax_amount), colX.tax, y + 14, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(money(it.line_total), colX.total, y + 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 21;
  });

  doc.setDrawColor(210, 218, 232);
  doc.line(margin, y, pageW - margin, y);
  y += 18;

  // Notes & Bank Details (Left)
  const notesY = y;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(23, 32, 51);
  doc.text("Terms & Notes:", margin, notesY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(71, 84, 103);
  doc.text(
    custom.termsText || "Goods once sold will be subject to business return policy.",
    margin,
    notesY + 13
  );
  let leftY = notesY + 28;
  if (custom.showBankDetails && (custom.bankName || custom.accountNumber)) {
    doc.setFont("helvetica", "bold");
    doc.text("Bank Details:", margin, leftY);
    doc.setFont("helvetica", "normal");
    doc.text(
      `${custom.bankName || ""} • A/C: ${custom.accountNumber || ""} • IFSC: ${custom.ifsc || ""}`,
      margin,
      leftY + 12
    );
    leftY += 26;
  }
  if (custom.showUpiQr && custom.upiId) {
    doc.setFont("helvetica", "bold");
    doc.text(`UPI ID: ${custom.upiId}`, margin, leftY);
  }

  // Totals (Right)
  const sumLabelX = pageW - margin - 175;
  const sumValX = pageW - margin;
  const rows: Array<[string, string, boolean?]> = [
    ["SUBTOTAL", money(inv.subtotal)],
    ...(inv.discount_amount > 0 ? ([["DISCOUNT", `- ${money(inv.discount_amount)}`]] as Array<[string, string]>) : []),
    ...(custom.showTaxBreakdown !== false && inv.cgst_amount > 0
      ? ([
          ["CGST", money(inv.cgst_amount)],
          ["SGST", money(inv.sgst_amount)],
        ] as Array<[string, string]>)
      : []),
    ...(custom.showTaxBreakdown !== false && inv.igst_amount > 0
      ? ([["IGST", money(inv.igst_amount)]] as Array<[string, string]>)
      : []),
    ...(inv.tax_amount > 0 ? ([["TOTAL GST", money(inv.tax_amount)]] as Array<[string, string]>) : []),
    ...(inv.shipping_charges > 0 ? ([["SHIPPING", money(inv.shipping_charges)]] as Array<[string, string]>) : []),
    ["GRAND TOTAL", money(inv.total_amount), true],
    ["PAID AMOUNT", money(inv.paid_amount)],
    ["BALANCE DUE", money(inv.balance_due)],
  ];

  let sy = y;
  for (const [lbl, val, highlight] of rows) {
    if (highlight) {
      doc.setFillColor(...(isMono ? monoFillRgb : blueHighlightRgb));
      doc.rect(sumLabelX - 6, sy - 10, 181, 17, "F");
      doc.setFont("helvetica", "bold");
      doc.setTextColor(23, 32, 51);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 84, 103);
    }
    doc.setFontSize(9);
    doc.text(lbl, sumLabelX, sy);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 32, 51);
    doc.text(val, sumValX, sy, { align: "right" });
    sy += 16;
  }

  if (data.qrDataUrl) {
    try {
      doc.addImage(data.qrDataUrl, "PNG", margin, pageH - 102, 52, 52);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(71, 84, 103);
      doc.text("Scan to Verify", margin + 26, pageH - 42, { align: "center" });
    } catch {
      // Ignore invalid QR image data URL in non-browser tests
    }
  }

  if (custom.showSignature !== false) {
    if (custom.signatureUrl) {
      try {
        doc.addImage(custom.signatureUrl, "PNG", pageW - margin - 105, pageH - 108, 96, 34);
      } catch {
        // Ignore invalid signature data URL
      }
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 84, 103);
    doc.text("Authorized Signatory", pageW - margin, pageH - 58, { align: "right" });
    doc.line(pageW - margin - 110, pageH - 70, pageW - margin, pageH - 70);
  }

  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.setTextColor(...(isMono ? mutedTextRgb : secondaryRgb));
  doc.text(footerText, pageW / 2, pageH - 30, { align: "center" });

  doc.save(`Invoice-${inv.invoice_no}.pdf`);
}
