import { jsPDF } from "jspdf";
import type { DueCustomerRow } from "./dues-service";

export interface BusinessInfo {
  name: string;
  gstin: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
}

function money(val: number): string {
  return `Rs. ${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadCustomerDuePdf(
  customer: DueCustomerRow,
  business: BusinessInfo | null
) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 44;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(23, 32, 51);
  doc.text(business?.name || "Mera Vyapar Business", margin, y);

  doc.setFontSize(14);
  doc.setTextColor(
    customer.stage === "defaulter" ? 220 : customer.stage === "overdue" ? 234 : 52,
    customer.stage === "defaulter" ? 38 : customer.stage === "overdue" ? 88 : 120,
    customer.stage === "defaulter" ? 38 : customer.stage === "overdue" ? 12 : 246
  );
  doc.text(
    customer.stage === "defaulter"
      ? "DEFAULTER NOTICE"
      : customer.stage === "overdue"
        ? "OVERDUE REMINDER"
        : "PAYMENT DUE STATEMENT",
    pageW - margin,
    y,
    { align: "right" }
  );

  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(102, 112, 133);
  if (business?.address) {
    doc.text(business.address, margin, y);
    y += 13;
  }
  if (business?.phone || business?.gstin) {
    doc.text(
      [business.phone ? `Ph: ${business.phone}` : "", business.gstin ? `GSTIN: ${business.gstin}` : ""]
        .filter(Boolean)
        .join("  |  "),
      margin,
      y
    );
    y += 13;
  }

  y += 10;
  doc.setDrawColor(234, 236, 240);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Customer Block
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(23, 32, 51);
  doc.text(`Bill To: ${customer.customerName}`, margin, y);
  doc.text(`Total Due: ${money(customer.totalDueAmount)}`, pageW - margin, y, {
    align: "right",
  });

  y += 15;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 84, 103);
  doc.text(
    [
      customer.phone ? `Phone: ${customer.phone}` : "",
      customer.customerCode ? `Code: ${customer.customerCode}` : "",
      customer.gstin ? `GSTIN: ${customer.gstin}` : "",
    ]
      .filter(Boolean)
      .join("  |  ") || "Customer Account Statement",
    margin,
    y
  );
  doc.text(
    `Oldest Due Date: ${customer.oldestDueDate}${
      customer.maxDaysOverdue > 0 ? ` (${customer.maxDaysOverdue} days overdue)` : ""
    }`,
    pageW - margin,
    y,
    { align: "right" }
  );

  y += 24;

  // Table Header
  doc.setFillColor(247, 248, 250);
  doc.rect(margin, y, pageW - margin * 2, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(23, 32, 51);
  doc.text("Invoice No", margin + 8, y + 14);
  doc.text("Bill Date", margin + 125, y + 14);
  doc.text("Due Date", margin + 205, y + 14);
  doc.text("Total", margin + 295, y + 14);
  doc.text("Paid", margin + 370, y + 14);
  doc.text("Balance Due", pageW - margin - 8, y + 14, { align: "right" });
  y += 28;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  if (customer.invoices.length === 0) {
    doc.text("Opening / Account Balance Due", margin + 8, y + 10);
    doc.text(money(customer.totalDueAmount), pageW - margin - 8, y + 10, {
      align: "right",
    });
    y += 24;
  } else {
    for (const inv of customer.invoices) {
      if (y > 740) {
        doc.addPage();
        y = 48;
      }
      doc.setTextColor(23, 32, 51);
      doc.text(inv.invoice_no, margin + 8, y + 10);
      doc.text(inv.invoice_date, margin + 125, y + 10);
      doc.text(
        `${inv.due_date}${inv.daysOverdue > 0 ? ` (+${inv.daysOverdue}d)` : ""}`,
        margin + 205,
        y + 10
      );
      doc.text(money(inv.total_amount), margin + 295, y + 10);
      doc.text(money(inv.paid_amount), margin + 370, y + 10);
      doc.setFont("helvetica", "bold");
      doc.text(money(inv.balance_due), pageW - margin - 8, y + 10, {
        align: "right",
      });
      doc.setFont("helvetica", "normal");
      y += 20;
      doc.setDrawColor(242, 244, 247);
      doc.line(margin, y - 4, pageW - margin, y - 4);
    }
  }

  y += 14;
  doc.setDrawColor(23, 32, 51);
  doc.line(margin, y, pageW - margin, y);
  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Total Outstanding Amount:", margin + 8, y);
  doc.text(money(customer.totalDueAmount), pageW - margin - 8, y, {
    align: "right",
  });

  y += 28;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(102, 112, 133);
  doc.text(
    `Generated on ${new Date().toISOString().slice(0, 10)} • Please settle your due balance at the earliest.`,
    margin,
    y
  );

  const safeName = customer.customerName.replace(/[^a-zA-Z0-9_-]+/g, "_");
  doc.save(`${safeName}_Due_Bill.pdf`);
}

export function normalizeWhatsAppNumber(rawPhone: string | null | undefined): string {
  const digits = String(rawPhone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppReminderUrl(
  customer: DueCustomerRow,
  businessName: string
): string | null {
  const waNum = normalizeWhatsAppNumber(customer.whatsapp || customer.phone);
  if (!waNum) return null;

  const invList =
    customer.invoices.length > 0
      ? customer.invoices
          .slice(0, 5)
          .map(
            (i) =>
              `• ${i.invoice_no} (Due: ${i.due_date}) — ₹${i.balance_due.toLocaleString("en-IN")}`
          )
          .join("\n")
      : `• Account Balance Due — ₹${customer.totalDueAmount.toLocaleString("en-IN")}`;

  const statusLine =
    customer.stage === "defaulter"
      ? `⚠️ *URGENT OVERDUE NOTICE (${customer.maxDaysOverdue} days overdue)*`
      : customer.stage === "overdue"
        ? `⏰ *Payment Overdue Reminder (${customer.maxDaysOverdue} days overdue)*`
        : `📄 *Payment Due Reminder*`;

  const msg = [
    `Namaste *${customer.customerName}*,`,
    "",
    statusLine,
    `From: *${businessName}*`,
    "",
    `Total Pending Amount: *₹${customer.totalDueAmount.toLocaleString("en-IN")}*`,
    `Oldest Due Date: ${customer.oldestDueDate}`,
    "",
    "*Pending Bills:*",
    invList,
    "",
    "Please find your detailed PDF bill attached. Kindly clear the payment at the earliest. Thank you!",
  ].join("\n");

  return `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
}
