import { jsPDF } from "jspdf";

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
}

function money(val: number): string {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

export function downloadInvoicePdf(data: InvoicePdfPayload) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 44;

  const inv = data.invoice;
  const biz = data.business;

  // Header: Company Info (Left) & INVOICE Title (Right)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(23, 32, 51);
  doc.text(biz?.name || "Mera Vyapar Business", margin, y);

  doc.setFontSize(22);
  doc.setTextColor(52, 120, 246);
  doc.text("INVOICE", pageW - margin, y, { align: "right" });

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

  // Invoice Metadata Box (Right)
  const metaY = 64;
  doc.setFontSize(9.5);
  doc.setTextColor(71, 84, 103);
  doc.text("DATE:", pageW - margin - 140, metaY);
  doc.text("INVOICE #:", pageW - margin - 140, metaY + 15);
  doc.text("STATUS:", pageW - margin - 140, metaY + 30);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(23, 32, 51);
  doc.text(inv.invoice_date, pageW - margin, metaY, { align: "right" });
  doc.text(inv.invoice_no, pageW - margin, metaY + 15, { align: "right" });
  doc.text(inv.payment_status.toUpperCase(), pageW - margin, metaY + 30, { align: "right" });

  y = Math.max(y + 12, 128);

  // BILL TO Banner
  doc.setFillColor(39, 59, 107);
  doc.rect(margin, y, 240, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text("BILL TO", margin + 8, y + 12.5);

  y += 30;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(23, 32, 51);
  doc.text(inv.customer_name || "Walk-in Customer", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 84, 103);
  if (inv.customer_phone) {
    doc.text(`Phone: ${inv.customer_phone}`, margin, y);
    y += 13;
  }
  if (inv.customer_gstin) {
    doc.text(`GSTIN: ${inv.customer_gstin}`, margin, y);
    y += 13;
  }

  y += 14;

  // Items Table Header
  const colX = {
    item: margin + 8,
    qty: pageW - margin - 235,
    rate: pageW - margin - 170,
    tax: pageW - margin - 95,
    total: pageW - margin - 8,
  };

  doc.setFillColor(39, 59, 107);
  doc.rect(margin, y, pageW - margin * 2, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text("DESCRIPTION / HSN", colX.item, y + 14.5);
  doc.text("QTY", colX.qty, y + 14.5, { align: "right" });
  doc.text("UNIT PRICE", colX.rate, y + 14.5, { align: "right" });
  doc.text("TAX", colX.tax, y + 14.5, { align: "right" });
  doc.text("TOTAL", colX.total, y + 14.5, { align: "right" });

  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);

  data.items.forEach((it, idx) => {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(246, 248, 252);
      doc.rect(margin, y, pageW - margin * 2, 22, "F");
    }
    doc.setTextColor(23, 32, 51);
    const label = it.hsn_code ? `${it.product_name} (HSN: ${it.hsn_code})` : it.product_name;
    doc.text(label.slice(0, 44), colX.item, y + 14.5);
    doc.text(`${it.quantity} ${it.unit}`, colX.qty, y + 14.5, { align: "right" });
    doc.text(money(it.unit_price), colX.rate, y + 14.5, { align: "right" });
    doc.text(money(it.tax_amount), colX.tax, y + 14.5, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(money(it.line_total), colX.total, y + 14.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 22;
  });

  // Table Bottom Border
  doc.setDrawColor(210, 218, 232);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Summary Block (Right) & Notes (Left)
  const notesY = y;
  doc.setFillColor(235, 239, 245);
  doc.rect(margin, notesY, 245, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(23, 32, 51);
  doc.text("Terms & Notes", margin + 8, notesY + 12.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 84, 103);
  doc.text("1. Goods once sold will be subject to return policy.", margin + 6, notesY + 32);
  doc.text("2. Thank you for doing business with us!", margin + 6, notesY + 46);

  const sumLabelX = pageW - margin - 185;
  const sumValX = pageW - margin;
  const rows: Array<[string, string, boolean?]> = [
    ["SUBTOTAL", money(inv.subtotal)],
    ...(inv.discount_amount > 0 ? ([["DISCOUNT", `- ${money(inv.discount_amount)}`]] as Array<[string, string]>) : []),
    ...(inv.tax_amount > 0 ? ([["TOTAL GST", money(inv.tax_amount)]] as Array<[string, string]>) : []),
    ...(inv.shipping_charges > 0 ? ([["SHIPPING", money(inv.shipping_charges)]] as Array<[string, string]>) : []),
    ...(inv.round_off !== 0 ? ([["ROUND OFF", money(inv.round_off)]] as Array<[string, string]>) : []),
    ["GRAND TOTAL", money(inv.total_amount), true],
    ["PAID AMOUNT", money(inv.paid_amount)],
    ["BALANCE DUE", money(inv.balance_due)],
  ];

  let sy = y;
  for (const [lbl, val, highlight] of rows) {
    if (highlight) {
      doc.setFillColor(219, 234, 254);
      doc.rect(sumLabelX - 6, sy - 11, 191, 18, "F");
      doc.setFont("helvetica", "bold");
      doc.setTextColor(23, 32, 51);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 84, 103);
    }
    doc.setFontSize(9.5);
    doc.text(lbl, sumLabelX, sy);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 32, 51);
    doc.text(val, sumValX, sy, { align: "right" });
    sy += 18;
  }

  // Footer
  doc.setFont("helvetica", "italic");
  doc.setFontSize(10);
  doc.setTextColor(52, 120, 246);
  doc.text("Thank You For Your Business! • Generated by Mera Vyapar", pageW / 2, 790, {
    align: "center",
  });

  doc.save(`Invoice-${inv.invoice_no}.pdf`);
}
