import { jsPDF } from "jspdf";
import { numberToIndianWords } from "./sales-calc";

export interface QuotationPdfPayload {
  quotation: {
    quotation_no: string;
    quotation_date: string;
    valid_until: string | null;
    customer_name: string;
    customer_phone: string | null;
    customer_gstin: string | null;
    customer_address: string | null;
    status: string;
    subtotal: number;
    discount_amount: number;
    shipping_charges: number;
    is_interstate?: number;
    cgst_amount?: number;
    sgst_amount?: number;
    igst_amount?: number;
    tax_amount: number;
    round_off?: number;
    total_amount: number;
    amount_in_words?: string | null;
    terms?: string | null;
    notes?: string | null;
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
    hsn_code: string | null;
    unit: string;
    quantity: number;
    unit_price: number;
    discount_amount: number;
    gst_rate: number;
    tax_amount: number;
    line_total: number;
  }>;
}

function money(val: number): string {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

export function downloadQuotationPdf(data: QuotationPdfPayload) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 38;
  const q = data.quotation;
  const biz = data.business;
  let y = 42;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(23, 32, 51);
  doc.text(biz?.name || "Mera Vyapar Business", margin, y);

  doc.setFontSize(20);
  doc.setTextColor(52, 120, 246);
  doc.text("QUOTATION", pageW - margin, y, { align: "right" });

  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 84, 103);
  if (biz?.address) {
    doc.text(biz.address, margin, y);
    y += 12;
  }
  if (biz?.phone || biz?.email) {
    doc.text(
      [biz?.phone ? `Ph: ${biz.phone}` : "", biz?.email ? `Email: ${biz.email}` : ""]
        .filter(Boolean)
        .join("  |  "),
      margin,
      y
    );
    y += 12;
  }
  if (biz?.gstin) {
    doc.text(`GSTIN: ${biz.gstin}`, margin, y);
    y += 12;
  }

  // Metadata Box (Right)
  const metaY = 60;
  doc.setFontSize(9);
  doc.text("QUOTATION #:", pageW - margin - 145, metaY);
  doc.text("DATE:", pageW - margin - 145, metaY + 14);
  doc.text("VALID UNTIL:", pageW - margin - 145, metaY + 28);
  doc.text("STATUS:", pageW - margin - 145, metaY + 42);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(23, 32, 51);
  doc.text(q.quotation_no, pageW - margin, metaY, { align: "right" });
  doc.text(q.quotation_date, pageW - margin, metaY + 14, { align: "right" });
  doc.text(q.valid_until || "—", pageW - margin, metaY + 28, { align: "right" });
  doc.text(String(q.status || "draft").toUpperCase(), pageW - margin, metaY + 42, { align: "right" });

  y = Math.max(y + 16, 126);

  // QUOTE FOR Banner
  doc.setFillColor(23, 32, 51);
  doc.rect(margin, y, 240, 18, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text("QUOTE FOR", margin + 8, y + 12.5);

  y += 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(23, 32, 51);
  doc.text(q.customer_name, margin, y);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 84, 103);
  if (q.customer_phone) {
    doc.text(`Phone: ${q.customer_phone}`, margin, y);
    y += 12;
  }
  if (q.customer_gstin) {
    doc.text(`GSTIN: ${q.customer_gstin}`, margin, y);
    y += 12;
  }
  if (q.customer_address) {
    doc.text(q.customer_address, margin, y);
    y += 12;
  }
  y += 12;

  // Table Header
  const col = {
    item: margin + 6,
    qty: pageW - margin - 245,
    rate: pageW - margin - 185,
    disc: pageW - margin - 130,
    gst: pageW - margin - 75,
    total: pageW - margin - 6,
  };

  const drawHeader = (topY: number) => {
    doc.setFillColor(23, 32, 51);
    doc.rect(margin, topY, pageW - margin * 2, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text("ITEM / HSN", col.item, topY + 14.5);
    doc.text("QTY", col.qty, topY + 14.5, { align: "right" });
    doc.text("RATE", col.rate, topY + 14.5, { align: "right" });
    doc.text("DISC", col.disc, topY + 14.5, { align: "right" });
    doc.text("GST", col.gst, topY + 14.5, { align: "right" });
    doc.text("TOTAL", col.total, topY + 14.5, { align: "right" });
    return topY + 22;
  };

  y = drawHeader(y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  data.items.forEach((it, idx) => {
    if (y > pageH - 160) {
      doc.addPage();
      y = drawHeader(42);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(246, 248, 252);
      doc.rect(margin, y, pageW - margin * 2, 20, "F");
    }
    doc.setTextColor(23, 32, 51);
    const label = it.hsn_code ? `${it.product_name} (${it.hsn_code})` : it.product_name;
    doc.text(label.slice(0, 36), col.item, y + 13.5);
    doc.text(`${it.quantity} ${it.unit}`, col.qty, y + 13.5, { align: "right" });
    doc.text(money(it.unit_price), col.rate, y + 13.5, { align: "right" });
    doc.text(money(it.discount_amount), col.disc, y + 13.5, { align: "right" });
    doc.text(`${it.gst_rate}%`, col.gst, y + 13.5, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(money(it.line_total), col.total, y + 13.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += 20;
  });

  doc.setDrawColor(210, 218, 232);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  // Amount in Words + Terms (Left)
  const words = q.amount_in_words || numberToIndianWords(q.total_amount);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(23, 32, 51);
  doc.text("Amount in Words:", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 84, 103);
  doc.text(words, margin, y + 12, { maxWidth: 270 });

  if (q.terms) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 32, 51);
    doc.text("Terms & Conditions:", margin, y + 36);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 84, 103);
    doc.text(q.terms, margin, y + 48, { maxWidth: 270 });
  }
  if (q.notes) {
    doc.setFont("helvetica", "italic");
    doc.text(`Notes: ${q.notes}`, margin, y + 84, { maxWidth: 270 });
  }

  // Totals (Right)
  const sumLabelX = pageW - margin - 175;
  const sumValX = pageW - margin;
  const taxRows: Array<[string, string, boolean?]> = [
    ["SUBTOTAL", money(q.subtotal)],
    ...(q.discount_amount > 0 ? ([["DISCOUNT", `- ${money(q.discount_amount)}`]] as Array<[string, string]>) : []),
    ...(!q.is_interstate && Number(q.cgst_amount || 0) > 0
      ? ([
          ["CGST", money(Number(q.cgst_amount || 0))],
          ["SGST", money(Number(q.sgst_amount || 0))],
        ] as Array<[string, string]>)
      : []),
    ...(q.is_interstate && Number(q.igst_amount || 0) > 0
      ? ([["IGST", money(Number(q.igst_amount || 0))]] as Array<[string, string]>)
      : []),
    ...(q.shipping_charges > 0 ? ([["SHIPPING", money(q.shipping_charges)]] as Array<[string, string]>) : []),
    ...(Number(q.round_off || 0) !== 0 ? ([["ROUND OFF", money(Number(q.round_off || 0))]] as Array<[string, string]>) : []),
    ["GRAND TOTAL", money(q.total_amount), true],
  ];

  let sy = y;
  for (const [lbl, val, hi] of taxRows) {
    if (hi) {
      doc.setFillColor(219, 234, 254);
      doc.rect(sumLabelX - 6, sy - 10, 181, 18, "F");
      doc.setFont("helvetica", "bold");
    } else {
      doc.setFont("helvetica", "normal");
    }
    doc.setFontSize(9);
    doc.setTextColor(23, 32, 51);
    doc.text(lbl, sumLabelX, sy);
    doc.setFont("helvetica", "bold");
    doc.text(val, sumValX, sy, { align: "right" });
    sy += 17;
  }

  // Signature Block
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 84, 103);
  doc.line(pageW - margin - 120, pageH - 68, pageW - margin, pageH - 68);
  doc.text("Authorized Signatory", pageW - margin, pageH - 56, { align: "right" });

  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.setTextColor(52, 120, 246);
  doc.text("Generated by Mera Vyapar ERP", pageW / 2, pageH - 28, { align: "center" });

  doc.save(`Quotation-${q.quotation_no}.pdf`);
}

export function printQuotationIsolated(data: QuotationPdfPayload) {
  const q = data.quotation;
  const biz = data.business;
  const win = window.open("", "_blank", "width=900,height=800");
  if (!win) {
    window.print();
    return;
  }
  const rowsHtml = data.items
    .map(
      (it) => `<tr>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;">${it.product_name}${it.hsn_code ? ` <small>(HSN: ${it.hsn_code})</small>` : ""}</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;">${it.quantity} ${it.unit}</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(it.unit_price).toFixed(2)}</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;">₹${Number(it.discount_amount).toFixed(2)}</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;">${it.gst_rate}%</td>
        <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">₹${Number(it.line_total).toFixed(2)}</td>
      </tr>`
    )
    .join("");

  win.document.write(`<!doctype html><html><head><title>${q.quotation_no}</title></head><body style="font-family:system-ui,sans-serif;padding:28px;color:#172033;max-width:800px;margin:auto;">
    <div style="display:flex;justify-content:space-between;border-bottom:2px solid #172033;padding-bottom:12px;margin-bottom:16px;">
      <div><h2 style="margin:0;">${biz?.name || "Mera Vyapar"}</h2><div style="font-size:12px;color:#475467;">${biz?.address || ""} ${biz?.gstin ? `• GSTIN: ${biz.gstin}` : ""}</div></div>
      <div style="text-align:right;"><h2 style="margin:0;color:#3478F6;">QUOTATION</h2><div style="font-size:12px;"><strong>${q.quotation_no}</strong> • Date: ${q.quotation_date}</div><div style="font-size:11px;color:#475467;">Valid Until: ${q.valid_until || "—"}</div></div>
    </div>
    <div style="margin-bottom:16px;font-size:12px;"><strong>Quote For:</strong> ${q.customer_name} ${q.customer_phone ? `• ${q.customer_phone}` : ""} ${q.customer_gstin ? `• GSTIN: ${q.customer_gstin}` : ""}</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px;">
      <thead><tr style="background:#172033;color:#fff;"><th style="padding:8px;text-align:left;">Item</th><th style="padding:8px;text-align:right;">Qty</th><th style="padding:8px;text-align:right;">Rate</th><th style="padding:8px;text-align:right;">Disc</th><th style="padding:8px;text-align:right;">GST</th><th style="padding:8px;text-align:right;">Total</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div style="display:flex;justify-content:space-between;font-size:12px;">
      <div style="max-width:55%;"><strong>Amount in Words:</strong><br/>${q.amount_in_words || numberToIndianWords(q.total_amount)}<br/><br/>${q.terms ? `<strong>Terms:</strong> ${q.terms}` : ""}</div>
      <div style="text-align:right;min-width:220px;">
        <div>Subtotal: ₹${Number(q.subtotal).toFixed(2)}</div>
        ${q.discount_amount > 0 ? `<div>Discount: -₹${Number(q.discount_amount).toFixed(2)}</div>` : ""}
        <div>Tax (GST): ₹${Number(q.tax_amount).toFixed(2)}</div>
        <div style="font-size:15px;font-weight:800;margin-top:6px;border-top:2px solid #172033;padding-top:6px;">Grand Total: ₹${Number(q.total_amount).toFixed(2)}</div>
      </div>
    </div>
    <script>window.onload=function(){window.print();window.close();}</script>
  </body></html>`);
  win.document.close();
}
