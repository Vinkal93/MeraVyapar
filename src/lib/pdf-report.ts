import { jsPDF } from "jspdf";
import type { UniversalReportResponse } from "./reports-library";

export function downloadReportPdf(businessName: string, report: UniversalReportResponse) {
  const landscape = report.columns.length > 6;
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    orientation: landscape ? "landscape" : "portrait",
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 32;
  const usableW = pageW - margin * 2;
  const colW = usableW / Math.max(1, report.columns.length);

  let y = 36;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(23, 32, 51);
  doc.text(businessName || "Mera Vyapar", margin, y);

  doc.setFontSize(12);
  doc.setTextColor(52, 120, 246);
  doc.text(report.title, pageW - margin, y, { align: "right" });
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 84, 103);
  doc.text(
    `Period: ${report.bounds.label} (${report.bounds.start} to ${report.bounds.end})  •  Generated: ${report.generatedAt.slice(0, 16)}`,
    margin,
    y
  );
  y += 16;

  if (report.summaryCards.length > 0) {
    doc.setFillColor(246, 248, 252);
    doc.rect(margin, y, usableW, 24, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(23, 32, 51);
    const summaryText = report.summaryCards.map((c) => `${c.label}: ${c.value}`).join("   |   ");
    doc.text(summaryText.slice(0, 140), margin + 8, y + 15);
    y += 32;
  }

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(23, 32, 51);
    doc.rect(margin, topY, usableW, 20, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    report.columns.forEach((col, i) => {
      const x = col.align === "right" ? margin + (i + 1) * colW - 4 : margin + i * colW + 4;
      doc.text(col.label.slice(0, 20), x, topY + 13, {
        align: col.align === "right" ? "right" : "left",
      });
    });
    return topY + 20;
  };

  y = drawTableHeader(y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);

  report.rows.forEach((row, idx) => {
    if (y > pageH - 48) {
      doc.addPage();
      y = drawTableHeader(36);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, usableW, 18, "F");
    }
    doc.setTextColor(23, 32, 51);
    report.columns.forEach((col, i) => {
      const raw = row[col.key];
      const formatted =
        col.isCurrency && typeof raw === "number"
          ? `Rs. ${raw.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : String(raw ?? "");
      const x = col.align === "right" ? margin + (i + 1) * colW - 4 : margin + i * colW + 4;
      doc.text(formatted.slice(0, 24), x, y + 12, {
        align: col.align === "right" ? "right" : "left",
      });
    });
    y += 18;
  });

  if (report.totalsRow) {
    doc.setFillColor(219, 234, 254);
    doc.rect(margin, y, usableW, 20, "F");
    doc.setFont("helvetica", "bold");
    doc.setTextColor(23, 32, 51);
    report.columns.forEach((col, i) => {
      const raw = report.totalsRow?.[col.key];
      const formatted =
        col.isCurrency && typeof raw === "number"
          ? `Rs. ${raw.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : String(raw ?? "");
      const x = col.align === "right" ? margin + (i + 1) * colW - 4 : margin + i * colW + 4;
      doc.text(formatted.slice(0, 24), x, y + 13, {
        align: col.align === "right" ? "right" : "left",
      });
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(120, 120, 120);
    doc.text(`Page ${p} of ${totalPages}  •  Mera Vyapar ERP`, pageW / 2, pageH - 16, {
      align: "center",
    });
  }

  doc.save(`${report.key}-${report.bounds.start}.pdf`);
}
