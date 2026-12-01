"use client";

import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import { CustomButton } from "@/components/ui/primitives";

interface ParsedRow {
  name: string;
  sku?: string;
  barcode?: string;
  category?: string;
  brand?: string;
  unit?: string;
  salePrice: number;
  costPrice?: number;
  openingStock?: number;
  lowStockThreshold?: number;
  gstRate?: number;
  hsnCode?: string;
}

interface ImportReport {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  importedRows: number;
  updatedRows: number;
  skippedRows: number;
  failures: Array<{ row: number; error: string }>;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function ImportProductsModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [strategy, setStrategy] = useState<"skip" | "update">("skip");
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  function downloadTemplate() {
    const template =
      "name,sku,barcode,category,brand,unit,salePrice,costPrice,openingStock,lowStockThreshold,gstRate,hsnCode\n" +
      "Blue Ball Pen,BP-100,890123456001,Stationery,Cello,pcs,10,6,100,15,12,9608\n";
    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mera-vyapar-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setReport(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      setError("CSV file must include a header row and at least one data row.");
      setRows([]);
      return;
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (key: string) => headers.indexOf(key.toLowerCase());

    const parsed: ParsedRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const get = (k: string) => {
        const pos = idx(k);
        return pos >= 0 ? cols[pos] ?? "" : "";
      };

      parsed.push({
        name: get("name") || get("product name"),
        sku: get("sku") || undefined,
        barcode: get("barcode") || undefined,
        category: get("category") || "General",
        brand: get("brand") || undefined,
        unit: get("unit") || "pcs",
        salePrice: Number(get("saleprice") || get("selling price") || 0),
        costPrice: Number(get("costprice") || get("purchase price") || 0),
        openingStock: Number(get("openingstock") || get("stock") || 0),
        lowStockThreshold: Number(get("lowstockthreshold") || 10),
        gstRate: Number(get("gstrate") || 18),
        hsnCode: get("hsncode") || undefined,
      });
    }
    setRows(parsed);
  }

  async function runImport() {
    if (rows.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, conflictStrategy: strategy }),
      });
      const data = (await res.json()) as ImportReport & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Import failed.");
        return;
      }
      setReport(data);
      showToast(
        `Import finished: ${data.importedRows} added, ${data.updatedRows} updated.`,
        data.failures.length > 0 ? "info" : "success"
      );
      onSuccess();
    } catch {
      setError("Network error during import.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title="Import Products (CSV)"
      subtitle="Upload a CSV file, preview rows, and choose duplicate handling."
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3">
          <div className="text-[12px]">
            <p className="font-semibold text-[#172033]">Need a CSV template?</p>
            <p className="text-[#667085]">
              Download the formatted header &amp; sample row.
            </p>
          </div>
          <CustomButton variant="secondary" size="sm" onClick={downloadTemplate}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Template</span>
          </CustomButton>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D0D5DD] bg-[#FAFBFD] px-4 py-6 text-center hover:border-[#3478F6]">
          <Upload className="h-6 w-6 text-[#3478F6]" aria-hidden="true" />
          <p className="mt-2 text-[13px] font-semibold text-[#172033]">
            {fileName || "Click to choose a .csv file"}
          </p>
          <p className="text-[11px] text-[#667085]">
            Columns: name, sku, barcode, category, unit, salePrice, costPrice, openingStock
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {error && (
          <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2] px-3.5 py-2.5 text-[12px] font-medium text-[#EF4444]">
            {error}
          </div>
        )}

        {rows.length > 0 && !report && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-[#172033]">
                Preview: {rows.length} row(s) detected
              </p>
              <CustomDropdown
                value={strategy}
                onChange={setStrategy}
                options={[
                  { value: "skip", label: "Skip duplicate SKU" },
                  { value: "update", label: "Update existing SKU" },
                ]}
              />
            </div>

            <div className="max-h-40 overflow-y-auto rounded-xl border border-[#EAECF0] text-[12px]">
              <table className="w-full text-left">
                <thead className="bg-[#F7F8FA] text-[11px] text-[#667085]">
                  <tr>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {rows.slice(0, 8).map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-1.5 font-medium">{r.name || "—"}</td>
                      <td className="px-3 py-1.5 text-[#667085]">{r.sku || "Auto"}</td>
                      <td className="px-3 py-1.5">₹{r.salePrice}</td>
                      <td className="px-3 py-1.5">{r.openingStock ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {report && (
          <div className="rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] p-4 space-y-2 text-[12px]">
            <p className="font-bold text-[#172033]">Import Results</p>
            <div className="grid grid-cols-3 gap-2">
              <div>Total: <strong>{report.totalRows}</strong></div>
              <div>Imported: <strong className="text-[#10B981]">{report.importedRows}</strong></div>
              <div>Updated: <strong className="text-[#3478F6]">{report.updatedRows}</strong></div>
              <div>Skipped: <strong>{report.skippedRows}</strong></div>
              <div>Invalid: <strong className="text-[#EF4444]">{report.invalidRows}</strong></div>
              <div>Failed: <strong className="text-[#EF4444]">{report.failures.length}</strong></div>
            </div>
            {report.failures.length > 0 && (
              <ul className="mt-2 max-h-28 overflow-y-auto space-y-1 text-[11px] text-[#EF4444]">
                {report.failures.map((f, idx) => (
                  <li key={idx}>
                    Row {f.row}: {f.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <CustomButton variant="secondary" onClick={onClose}>
            Close
          </CustomButton>
          {!report && (
            <CustomButton
              disabled={rows.length === 0 || submitting}
              onClick={runImport}
            >
              {submitting ? "Importing..." : `Import ${rows.length} Rows`}
            </CustomButton>
          )}
        </div>
      </div>
    </CustomModal>
  );
}
