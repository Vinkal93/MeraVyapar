import ExcelJS from "exceljs";
import type { UniversalReportResponse } from "./reports-library";

export async function buildReportXlsxBuffer(
  businessName: string,
  report: UniversalReportResponse
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Mera Vyapar ERP";
  wb.created = new Date();

  // Sheet 1: Summary
  const summarySheet = wb.addWorksheet("Summary");
  summarySheet.addRow([businessName]);
  summarySheet.getRow(1).font = { bold: true, size: 14 };
  summarySheet.addRow([report.title]);
  summarySheet.getRow(2).font = { bold: true, size: 12 };
  summarySheet.addRow([`Period: ${report.bounds.label} (${report.bounds.start} to ${report.bounds.end})`]);
  summarySheet.addRow([`Generated: ${report.generatedAt}`]);
  if (report.disclaimer) {
    summarySheet.addRow([report.disclaimer]);
  }
  summarySheet.addRow([]);
  if (report.summaryCards.length > 0) {
    summarySheet.addRow(["Metric", "Value"]);
    summarySheet.getRow(summarySheet.rowCount).font = { bold: true };
    for (const card of report.summaryCards) {
      summarySheet.addRow([card.label, card.numericValue ?? card.value]);
    }
  }
  summarySheet.columns = [{ width: 32 }, { width: 28 }];

  // Sheet 2: Report Data
  const dataSheet = wb.addWorksheet("Report Data");
  const headers = report.columns.map((c) => c.label);
  const headerRow = dataSheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF172033" },
    };
  });

  for (const row of report.rows) {
    const values = report.columns.map((c) => {
      const v = row[c.key];
      return v === undefined || v === null ? "" : v;
    });
    const r = dataSheet.addRow(values);
    report.columns.forEach((col, idx) => {
      if (col.isCurrency && typeof values[idx] === "number") {
        r.getCell(idx + 1).numFmt = "₹#,##0.00";
      }
    });
  }

  if (report.totalsRow) {
    const totValues = report.columns.map((c) => report.totalsRow?.[c.key] ?? "");
    const totRow = dataSheet.addRow(totValues);
    totRow.font = { bold: true };
    report.columns.forEach((col, idx) => {
      if (col.isCurrency && typeof totValues[idx] === "number") {
        totRow.getCell(idx + 1).numFmt = "₹#,##0.00";
      }
    });
  }

  dataSheet.columns = report.columns.map((c) => ({
    width: Math.max(14, c.label.length + 6),
  }));
  dataSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(1, report.columns.length) },
  };

  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf);
}
