export type InvoiceTemplateId =
  | "classic_business"
  | "modern_minimal"
  | "premium_corporate"
  | "gst_detailed"
  | "retail_pos"
  | "wholesale_invoice"
  | "construction_material"
  | "elegant_border"
  | "compact_thermal"
  | "professional_blue"
  | "professional_dark"
  | "clean_monochrome";

export type InvoicePaperSize = "A4" | "A5" | "Thermal";

export interface InvoiceTemplateMeta {
  id: InvoiceTemplateId;
  name: string;
  tagline: string;
  defaultPrimary: string;
  defaultSecondary: string;
  recommendedPaper: InvoicePaperSize;
  layoutStyle:
    | "two_col"
    | "minimal"
    | "banner"
    | "gst_grid"
    | "pos_receipt"
    | "wholesale"
    | "construction"
    | "framed"
    | "thermal"
    | "banded"
    | "dark_header"
    | "monochrome";
}

export const INVOICE_TEMPLATES: InvoiceTemplateMeta[] = [
  {
    id: "classic_business",
    name: "Classic Business",
    tagline: "Traditional two-column header with crisp bordered item table",
    defaultPrimary: "#172033",
    defaultSecondary: "#3478F6",
    recommendedPaper: "A4",
    layoutStyle: "two_col",
  },
  {
    id: "modern_minimal",
    name: "Modern Minimal",
    tagline: "Airy whitespace, clean typography & subtle left accent bar",
    defaultPrimary: "#0F172A",
    defaultSecondary: "#6366F1",
    recommendedPaper: "A4",
    layoutStyle: "minimal",
  },
  {
    id: "premium_corporate",
    name: "Premium Corporate",
    tagline: "Full-width executive header banner & structured summary card",
    defaultPrimary: "#1E293B",
    defaultSecondary: "#0EA5E9",
    recommendedPaper: "A4",
    layoutStyle: "banner",
  },
  {
    id: "gst_detailed",
    name: "GST Detailed",
    tagline: "Dedicated HSN, CGST, SGST & IGST columns for B2B compliance",
    defaultPrimary: "#172033",
    defaultSecondary: "#059669",
    recommendedPaper: "A4",
    layoutStyle: "gst_grid",
  },
  {
    id: "retail_pos",
    name: "Retail POS",
    tagline: "Fast counter bill with bold Grand Total & payment badge",
    defaultPrimary: "#111827",
    defaultSecondary: "#F59E0B",
    recommendedPaper: "A5",
    layoutStyle: "pos_receipt",
  },
  {
    id: "wholesale_invoice",
    name: "Wholesale Invoice",
    tagline: "Bulk B2B dispatch format with SKU, unit & quantity breakdown",
    defaultPrimary: "#1E3A8A",
    defaultSecondary: "#2563EB",
    recommendedPaper: "A4",
    layoutStyle: "wholesale",
  },
  {
    id: "construction_material",
    name: "Construction Material",
    tagline: "Site supply & building materials layout with unit totals",
    defaultPrimary: "#7C2D12",
    defaultSecondary: "#EA580C",
    recommendedPaper: "A4",
    layoutStyle: "construction",
  },
  {
    id: "elegant_border",
    name: "Elegant Border",
    tagline: "Framed double-border print layout with classic centered seal",
    defaultPrimary: "#312E81",
    defaultSecondary: "#4F46E5",
    recommendedPaper: "A4",
    layoutStyle: "framed",
  },
  {
    id: "compact_thermal",
    name: "Compact Thermal",
    tagline: "80mm narrow receipt format for thermal POS printers",
    defaultPrimary: "#000000",
    defaultSecondary: "#374151",
    recommendedPaper: "Thermal",
    layoutStyle: "thermal",
  },
  {
    id: "professional_blue",
    name: "Professional Blue",
    tagline: "Blue-accented alternating rows & highlighted totals box",
    defaultPrimary: "#1D4ED8",
    defaultSecondary: "#3B82F6",
    recommendedPaper: "A4",
    layoutStyle: "banded",
  },
  {
    id: "professional_dark",
    name: "Professional Dark",
    tagline: "Charcoal header block with high-contrast monochrome table",
    defaultPrimary: "#09090B",
    defaultSecondary: "#52525B",
    recommendedPaper: "A4",
    layoutStyle: "dark_header",
  },
  {
    id: "clean_monochrome",
    name: "Clean Monochrome",
    tagline: "Ink-saving pure black & white layout for laser printers",
    defaultPrimary: "#111111",
    defaultSecondary: "#555555",
    recommendedPaper: "A4",
    layoutStyle: "monochrome",
  },
];

export function getInvoiceTemplateMeta(id?: string | null): InvoiceTemplateMeta {
  return (
    INVOICE_TEMPLATES.find((t) => t.id === id) || INVOICE_TEMPLATES[0]
  );
}
