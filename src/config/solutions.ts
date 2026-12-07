export interface BusinessSolution {
  slug: string;
  title: string;
  shortLabel: string;
  tagline: string;
  description: string;
  highlights: string[];
  workflows: Array<{ title: string; detail: string }>;
  faqs?: Array<{ q: string; a: string }>;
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
  {
    slug: "retail",
    title: "Retail Billing & Store Management Software",
    shortLabel: "Retail",
    tagline: "Fast counter billing, barcode lookup, and real-time stock control for retail shops.",
    description:
      "Built for Indian retail counters to issue GST or non-GST bills quickly, track daily cash and UPI collections, and monitor stock value at weighted average cost.",
    highlights: [
      "Quick counter checkout with SKU, item name, and barcode search",
      "Customer credit limits, partial payments, and due follow-ups",
      "Real-time stock deduction and low-stock alerts",
      "Daily Gross Profit, Net Profit, and Cash/Bank closing summary",
    ],
    workflows: [
      { title: "Fast Counter Invoicing", detail: "Create thermal or A4 bills in seconds with F2 shortcut and split payment modes." },
      { title: "Customer Udhar Ledger", detail: "Record credit sales and partial receipts with automatic balance calculation." },
      { title: "Daily Profit Visibility", detail: "Compare ex-tax sales against COGS and shop expenses at the end of every day." },
    ],
  },
  {
    slug: "kirana-store",
    title: "Kirana Store Billing & Stock Software",
    shortLabel: "Kirana Store",
    tagline: "Manage grocery units, multi-rate purchases, and customer khata effortlessly.",
    description:
      "Designed for Indian kirana and general stores handling loose and packed items, unit conversions (kg, gram, bag, piece), frequent price changes, and regular customer khata.",
    highlights: [
      "Unit conversions (e.g. 1 bag = 50 kg) with automatic stock deduction",
      "Weighted average cost tracking when wholesale mandi rates fluctuate",
      "Customer khata with payment reminders and due date tracking",
      "Mixed 0%, 5%, 12%, and 18% GST support on a single bill",
    ],
    workflows: [
      { title: "Bulk Purchase Entry", detail: "Enter supplier bills in bags or cartons and sell in retail units automatically." },
      { title: "Repeat Customer Khata", detail: "Track monthly household credit balances and settle part-payments cleanly." },
      { title: "Reorder Alerts", detail: "Spot fast-moving staples before they hit zero stock." },
    ],
  },
  {
    slug: "wholesale",
    title: "Wholesale Billing & B2B Accounting Software",
    shortLabel: "Wholesale",
    tagline: "B2B GST invoices, supplier payables, bulk stock, and party statements.",
    description:
      "Purpose-built for Indian wholesalers managing B2B GST invoicing, multi-line purchase bills, supplier credit, and party-wise aging.",
    highlights: [
      "B2B tax invoices with buyer GSTIN, HSN summary, and CGST/SGST/IGST",
      "Purchase orders, partial receipts, and supplier payable ledgers",
      "Customer credit limit enforcement and overdue bill tracking",
      "GSTR-1 B2B export and CA-ready Trial Balance & Balance Sheet",
    ],
    workflows: [
      { title: "B2B GST Billing", detail: "Issue interstate or intrastate tax invoices with automatic tax split." },
      { title: "Supplier Payable Control", detail: "Track original bill, partial payments, and remaining dues per supplier." },
      { title: "Receivables & Aging", detail: "Follow up on pending party invoices with ledger statements." },
    ],
  },
  {
    slug: "distribution",
    title: "Distribution & Multi-Branch ERP Software",
    shortLabel: "Distribution",
    tagline: "Centralize warehouses, inter-branch transfers, and distributor receivables.",
    description:
      "Built for distributors and multi-branch traders managing godown stock, branch transfers, supplier bills, and E-Way Bill preparation.",
    highlights: [
      "Warehouse-wise stock visibility and inter-branch stock transfers",
      "E-Way Bill JSON preparation for high-value dispatches",
      "Distributor purchase returns, debit notes, and credit notes",
      "Role-based access control for billing staff, managers, and accountants",
    ],
    workflows: [
      { title: "Godown & Branch Sync", detail: "Transfer stock between main warehouse and retail branches with full audit trail." },
      { title: "Credit & Dispatch Control", detail: "Check customer outstanding before confirming new credit dispatches." },
      { title: "GST & ITC Reconciliation", detail: "Match supplier bills against GSTR-2B input tax credit records." },
    ],
  },
  {
    slug: "pharmacy",
    title: "Pharmacy & Chemist Billing Software",
    shortLabel: "Pharmacy",
    tagline: "Tax-inclusive MRP billing, distributor returns, and clean stock logs.",
    description:
      "Built for medical stores and chemists needing fast MRP-inclusive GST billing, supplier purchase tracking, and audit-ready stock movement history.",
    highlights: [
      "Automatic MRP-inclusive GST back-calculation per line item",
      "Fast item lookup by product name, SKU, or barcode",
      "Supplier purchase returns and debit note ledger adjustments",
      "Complete movement ledger showing every sale, purchase, and adjustment",
    ],
    workflows: [
      { title: "MRP-Inclusive Counter Bills", detail: "Enter MRP and let Mera Vyapar calculate taxable value and CGST/SGST automatically." },
      { title: "Distributor Purchase Entry", detail: "Record medicine distributor bills, partial payments, and input GST." },
      { title: "Stock Audit Trail", detail: "Track every quantity change with user attribution and timestamp." },
    ],
  },
  {
    slug: "grocery",
    title: "Grocery & Supermarket Billing Software",
    shortLabel: "Grocery",
    tagline: "High-speed barcode checkout, bulk SKU import, and category profit tracking.",
    description:
      "Ideal for grocery stores and mini-supermarkets handling hundreds of daily bills, mixed GST slabs, and frequent restocking.",
    highlights: [
      "Bulk CSV/Excel product import with opening stock and HSN codes",
      "Line-level GST calculation for 0% essentials and 5%–18% packaged goods",
      "Barcode counter billing with thermal and A4 invoice PDFs",
      "Category-wise stock investment and expected profit visibility",
    ],
    workflows: [
      { title: "Catalog Import", detail: "Import hundreds of grocery SKUs with opening quantities and thresholds." },
      { title: "Fast Checkout", detail: "Scan items, accept UPI/Cash/Card, and print bills without queue delays." },
      { title: "Margin & Overhead Control", detail: "Review daily Gross Profit minus store rent, staff salary, and electricity." },
    ],
  },
  {
    slug: "electronics",
    title: "Electronics & Mobile Store Billing Software",
    shortLabel: "Electronics",
    tagline: "Controlled staff pricing, split payments, and HSN-compliant GST invoices.",
    description:
      "Tailored for mobile, laptop, and appliance dealers who need strict price-override permissions, advance/balance tracking, and clean GST reporting.",
    highlights: [
      "RBAC permissions to control staff discounts and price overrides",
      "Record booking advances and balance due on high-value items",
      "HSN-wise GST summary and GSTR-1 export for B2B & B2C sales",
      "Weighted average purchase costing across supplier rate changes",
    ],
    workflows: [
      { title: "Protected Counter Pricing", detail: "Prevent unauthorized discounts while letting cashiers bill approved rates." },
      { title: "Advance & Balance Tracking", detail: "Accept partial UPI/card payments and track remaining customer balance." },
      { title: "Warranty-Ready Invoices", detail: "Include detailed item descriptions and SKU/model info on PDF bills." },
    ],
  },
  {
    slug: "hardware",
    title: "Hardware, Cement & Sanitary Store Software",
    shortLabel: "Hardware",
    tagline: "Contractor credit ledgers, bag/kg conversions, and E-Way Bill readiness.",
    description:
      "Built for hardware, cement, steel, and sanitaryware traders managing contractor credit accounts, multi-unit stock, and bulk supplier bills.",
    highlights: [
      "Unit conversions (bag, kg, box, piece) with weighted average cost",
      "Contractor credit limits, due dates, and payment follow-up reminders",
      "Quotation-to-invoice conversion for builder and contractor estimates",
      "E-Way Bill preparation and double-entry Balance Sheet reporting",
    ],
    workflows: [
      { title: "Quotation to Bill", detail: "Send estimates to contractors and convert approved quotes into GST invoices in one click." },
      { title: "Multi-Rate Purchase Costing", detail: "Automatically average cement and steel purchase costs across shipments." },
      { title: "Contractor Receivable Tracking", detail: "Monitor overdue balances and send payment reminders." },
    ],
  },
  {
    slug: "garments",
    title: "Garments & Footwear Store Billing Software",
    shortLabel: "Garments",
    tagline: "Seasonal discounts, easy sales returns, and category stock valuation.",
    description:
      "Designed for apparel, boutique, and footwear stores managing seasonal markdowns, customer exchanges, and inventory investment tracking.",
    highlights: [
      "Item and bill-level discounts with automatic GST recalculation",
      "One-step sales return processing that restores sellable stock and adjusts COGS",
      "SKU/barcode tagging for fast trial-room to counter billing",
      "Expected sales value and expected gross profit per product",
    ],
    workflows: [
      { title: "Seasonal Sale Billing", detail: "Run percentage or fixed discounts without manual tax errors." },
      { title: "Clean Exchanges & Returns", detail: "Process size/color returns while keeping stock and P&L accurate." },
      { title: "Stock Investment View", detail: "See capital tied up in unsold stock and projected margin." },
    ],
  },
];
