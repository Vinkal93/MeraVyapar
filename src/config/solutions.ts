export interface BusinessSolution {
  slug: string;
  title: string;
  shortLabel: string;
  tagline: string;
  description: string;
  highlights: string[];
  workflows: Array<{ title: string; detail: string }>;
}

export const BUSINESS_SOLUTIONS: BusinessSolution[] = [
  {
    slug: "retail-billing",
    title: "Retail & Kirana Billing Software",
    shortLabel: "Retail & Kirana",
    tagline: "Fast barcode POS billing, thermal receipts, and daily khata tracking.",
    description:
      "Built for high-counter Indian retail stores that need instant barcode scanning, GST/non-GST bills, UPI collection tracking, and real-time stock alerts.",
    highlights: [
      "58mm & 80mm thermal printer + A4 GST tax invoice support",
      "Walk-in billing and customer udhar/credit ledger management",
      "Low-stock & out-of-stock alerts with instant reorder visibility",
      "Automatic double-entry Cash & Sales Revenue posting",
    ],
    workflows: [
      { title: "10-Second Counter Billing", detail: "Scan SKU/barcode, apply item or bill discount, accept Cash/UPI/Card, and print immediately." },
      { title: "Udhar & Credit Control", detail: "Track customer credit limits, partial payments, and WhatsApp/SMS-ready payment statements." },
      { title: "Daily Cash Closing", detail: "Reconcile counter cash, UPI receipts, and shop expenses in the Accounts module." },
    ],
  },
  {
    slug: "wholesale-distribution",
    title: "Wholesale & Distribution Management",
    shortLabel: "Wholesale & Distribution",
    tagline: "Bulk B2B GST invoicing, purchase orders, and party-wise ledgers.",
    description:
      "Streamline multi-item B2B orders, supplier purchase orders, inter-state IGST billing, credit periods, and GSTR-1 / GSTR-2B reconciliation.",
    highlights: [
      "B2B GSTIN validation, Place of Supply, and CGST/SGST/IGST automation",
      "Purchase Order -> Approval -> Partial/Full Goods Receipt workflow",
      "Party-wise receivables, payables, and aging statements",
      "E-Invoice & E-Way Bill payload preparation for high-value dispatches",
    ],
    workflows: [
      { title: "B2B Tax Invoicing", detail: "Generate HSN-compliant tax invoices with transport details, due dates, and bank info." },
      { title: "Supplier PO & Payables", detail: "Issue POs, receive partial stock without duplication, and track supplier credit." },
      { title: "GST Return Preparation", detail: "Export GSTR-1 B2B JSON and reconcile GSTR-2B ITC in minutes." },
    ],
  },
  {
    slug: "pharmacy-healthcare",
    title: "Pharmacy & Medical Store Billing",
    shortLabel: "Pharmacy & Healthcare",
    tagline: "Accurate HSN-wise GST billing, fast search, and stock movement audit.",
    description:
      "Manage thousands of medical SKUs with fast search, tax-inclusive MRP billing, purchase returns, and complete stock ledger traceability.",
    highlights: [
      "Tax-inclusive MRP & rate calculation with zero rounding drift",
      "Purchase returns & credit/debit note tracking with suppliers",
      "HSN-wise GST summary & 12% / 5% / 0% exempt slab support",
      "Role-based staff access for counter pharmacists and store owners",
    ],
    workflows: [
      { title: "MRP-Inclusive Billing", detail: "Automatically back-calculates taxable value and CGST/SGST from MRP." },
      { title: "Supplier Return & Debit Notes", detail: "Return stock to distributors and adjust payable ledgers cleanly." },
      { title: "Audit-Ready Stock History", detail: "Every sale, purchase, and stock adjustment is logged with user & timestamp." },
    ],
  },
  {
    slug: "grocery-supermarkets",
    title: "Grocery & Supermarket POS",
    shortLabel: "Grocery & Supermarkets",
    tagline: "Multi-rate GST carts, unit flexibility, and high-volume inventory control.",
    description:
      "Handle mixed tax slabs (0% essentials, 5%, 12%, 18%) in a single cart with bulk CSV product import and instant stock alerts.",
    highlights: [
      "Mixed GST rates (0%, 5%, 12%, 18%, 28%) on the same invoice",
      "Bulk CSV/Excel product & customer import",
      "Fast keyboard-friendly billing and split payment tracking",
      "Real-time Profit & Loss and top-selling item analytics",
    ],
    workflows: [
      { title: "Multi-Slab Tax Calculation", detail: "Line-level GST calculation ensures accurate 0% and 18% items on one bill." },
      { title: "Bulk Catalog Import", detail: "Upload hundreds of grocery SKUs with opening stock and HSN codes." },
      { title: "Margin & Expense Tracking", detail: "Monitor COGS-based Gross Profit and store overheads in Reports & Accounts." },
    ],
  },
  {
    slug: "electronics-mobile",
    title: "Electronics & Mobile Store Software",
    shortLabel: "Electronics & Mobile",
    tagline: "High-value GST invoicing, warranty-ready bills, and supplier ledgers.",
    description:
      "Built for mobile, appliance, and electronics dealers who need detailed A4 tax invoices, custom item notes, and strict staff permissions.",
    highlights: [
      "Detailed A4 GST tax invoices with HSN, SKU, and bank details",
      "Permission-gated discounts & price overrides for counter staff",
      "UPI, Card, Bank Transfer & partial credit tracking",
      "E-Way Bill preparation for inter-city/inter-state deliveries",
    ],
    workflows: [
      { title: "Controlled Pricing", detail: "Restrict unauthorized discounts or price overrides via RBAC permissions." },
      { title: "High-Value Split Payments", detail: "Accept booking advance + balance via UPI/Card/Bank and track due amounts." },
      { title: "HSN & GST Compliance", detail: "Generate HSN-wise summaries and GSTR-1 B2B/B2C exports." },
    ],
  },
  {
    slug: "hardware-traders",
    title: "Hardware, Sanitary & Building Traders",
    shortLabel: "Hardware & Traders",
    tagline: "Bulk quantity billing, credit limits, and transporter E-Way Bill prep.",
    description:
      "Manage large SKU catalogs, contractor credit limits, supplier purchase orders, and freight/loading charges cleanly.",
    highlights: [
      "Shipping, freight & loading charges on sales and purchase bills",
      "Contractor & dealer credit limit enforcement",
      "E-Way Bill consignment preparation with vehicle & distance details",
      "Cost centre & branch-wise expense tracking",
    ],
    workflows: [
      { title: "Contractor Credit Ledger", detail: "Set credit limits and view running debit/credit statements per party." },
      { title: "Dispatch & E-Way Bill", detail: "Prepare NIC E-Way Bill payloads directly for consignments above threshold." },
      { title: "Trial Balance & Balance Sheet", detail: "Complete Tally-inspired double-entry accounts for CA review." },
    ],
  },
  {
    slug: "garments-footwear",
    title: "Garments, Apparel & Footwear",
    shortLabel: "Garments & Footwear",
    tagline: "Fast seasonal billing, category filters, and festive discount control.",
    description:
      "Run smooth counter billing with category tabs, percentage or fixed bill discounts, and instant exchange/sales return handling.",
    highlights: [
      "Item-level & bill-level percentage/fixed discounts",
      "Smooth sales returns with automatic stock & customer ledger reversal",
      "Category-wise sales & inventory valuation reports",
      "Multi-user counter billing with activity audit logs",
    ],
    workflows: [
      { title: "Seasonal Discounting", detail: "Apply proportional GST-compliant discounts without manual recalculation." },
      { title: "Easy Exchanges & Returns", detail: "Process sales returns and restock items accurately in one step." },
      { title: "Stock Valuation", detail: "Track inventory value and slow-moving stock across categories." },
    ],
  },
  {
    slug: "services-agencies",
    title: "Services, Consultants & Agencies",
    shortLabel: "Services & Agencies",
    tagline: "SAC-based GST invoicing, recurring expenses, and client receivables.",
    description:
      "Tailored for service businesses, freelancers, and agencies billing with SAC codes, tracking client retainers, and managing P&L.",
    highlights: [
      "SAC (99xxxx) code master & service GST invoicing",
      "Service income & operating expense double-entry vouchers",
      "Client receivable tracking & bank reconciliation",
      "Professional A4 PDF invoices with bank & UPI details",
    ],
    workflows: [
      { title: "SAC Tax Invoicing", detail: "Create clean service invoices with SAC codes, GST breakdown, and payment terms." },
      { title: "Bank Reconciliation", detail: "Match bank statement deposits against client receipts and expenses." },
      { title: "CA-Ready Financials", detail: "Export Trial Balance, P&L, Balance Sheet, and GSTR-1/3B drafts." },
    ],
  },
];
