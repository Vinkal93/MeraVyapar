import { NextRequest, NextResponse } from "next/server";
import { assertPermission, getSessionContext } from "@/lib/auth";
import type { DateRangePreset } from "@/lib/dashboard-service";
import { getReportData, type ReportKey } from "@/lib/reports-service";

const VALID_REPORT_KEYS = new Set<ReportKey>([
  "sales_summary",
  "purchase_summary",
  "profit_loss",
  "inventory_valuation",
  "customer_summary",
  "supplier_summary",
  "payment_summary",
  "expense_summary",
  "gst_summary",
]);

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(val: string | number): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!assertPermission(ctx, "reports:export")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const keyParam = (sp.get("type") ?? "sales_summary") as ReportKey;
  const reportKey: ReportKey = VALID_REPORT_KEYS.has(keyParam)
    ? keyParam
    : "sales_summary";

  if (reportKey === "profit_loss" && !assertPermission(ctx, "reports:financial")) {
    return NextResponse.json(
      { error: "Financial report permission required" },
      { status: 403 }
    );
  }

  const format = sp.get("format") === "excel" ? "excel" : "csv";
  const preset = (sp.get("preset") ?? "thisMonth") as DateRangePreset;
  const customStart = sp.get("start") ?? undefined;
  const customEnd = sp.get("end") ?? undefined;

  const report = getReportData(
    ctx.activeBusiness.id,
    reportKey,
    preset,
    customStart,
    customEnd,
    1,
    5000
  );

  const generatedAt = new Date().toISOString();
  const dateLabel =
    preset === "custom" && customStart && customEnd
      ? `${customStart} to ${customEnd}`
      : preset;

  if (format === "excel") {
    const headerRows = `
      <tr><th colspan="${report.columns.length}" style="text-align:left;font-size:15px;">${escapeHtml(ctx.activeBusiness.name)} — ${escapeHtml(report.title)}</th></tr>
      <tr><td colspan="${report.columns.length}">Date Range: ${escapeHtml(dateLabel)} | Generated: ${escapeHtml(generatedAt)}</td></tr>
      <tr><td colspan="${report.columns.length}"></td></tr>
    `;
    const colHeader = `<tr>${report.columns
      .map((c) => `<th style="background:#f3f4f6;font-weight:bold;">${escapeHtml(c)}</th>`)
      .join("")}</tr>`;
    const bodyRows = report.rows
      .map(
        (r) =>
          `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
      )
      .join("");
    const totalsHtml =
      report.totalsRow.length > 0
        ? `<tr>${report.totalsRow
            .map((cell) => `<td style="font-weight:bold;background:#f9fafb;">${escapeHtml(cell)}</td>`)
            .join("")}</tr>`
        : "";

    const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body>
<table border="1" cellspacing="0" cellpadding="4">
${headerRows}
${colHeader}
${bodyRows}
${totalsHtml}
</table>
</body>
</html>`;

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="${reportKey}-${preset}.xls"`,
      },
    });
  }

  const lines: string[] = [
    [escapeCsvCell(ctx.activeBusiness.name), escapeCsvCell(report.title)].join(","),
    [escapeCsvCell(`Date Range: ${dateLabel}`), escapeCsvCell(`Generated: ${generatedAt}`)].join(","),
    "",
    report.columns.map(escapeCsvCell).join(","),
    ...report.rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  if (report.totalsRow.length > 0) {
    lines.push(report.totalsRow.map(escapeCsvCell).join(","));
  }

  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${reportKey}-${preset}.csv"`,
    },
  });
}
