export interface SeoLandingSpec {
  slug: string;
  navLabel: string;
  category: "product" | "industry" | "company" | "resource";
  focusKeyword: string;
  secondaryKeywords: string;
  title: string;
  description: string;
  h1: string;
  subtitle: string;
  badge: string;
  highlights: string[];
  workflows: Array<{ step: string; title: string; detail: string }>;
  useCases: string[];
  faqs: Array<{ q: string; a: string }>;
  relatedSlugs: string[];
  ctaLabel: string;
  ctaHref: string;
}

export const SEO_LANDING_PAGES: Record<string, SeoLandingSpec> = {
  "/billing-software": {
    slug: "/billing-software",
    navLabel: "Billing Software",
    category: "product",
    focusKeyword: "Billing Software",
    secondaryKeywords: "Online Billing Software, Business Billing Software, Fast Billing India",
    title: "Billing Software for Indian Shops & Businesses | Mera Vyapar",
    description:
      "Create fast, accurate bills with Cash, UPI, Card, and Credit tracking. Mera Vyapar is cloud-based billing software built for Indian retailers and wholesalers.",
    h1: "Fast & Accurate Billing Software for Indian Businesses",
    subtitle:
      "Generate customer bills in seconds with barcode scanning, automatic stock deduction, multi-mode payments, and PDF invoice downloads.",
    badge: "Cloud Billing Software",
    highlights: [
      "Create bills with product search, SKU, or barcode scanner",
      "Accept Cash, UPI, Card, Bank Transfer, or split credit payments",
      "Automatic stock deduction and customer ledger balance updates",
      "Download clean PDF invoices or print thermal receipts anytime",
    ],
    workflows: [
      {
        step: "01",
        title: "Add Items or Scan Barcode",
        detail: "Pick products from quick-select chips or scan barcodes directly into the bill cart.",
      },
      {
        step: "02",
        title: "Select Customer & Payment Mode",
        detail: "Choose Walk-in or saved customer, apply discounts, and record Cash, UPI, Card, or Bank payment.",
      },
      {
        step: "03",
        title: "Confirm & Download PDF",
        detail: "Confirming updates inventory, cash/bank balances, and accounting ledgers automatically.",
      },
    ],
    useCases: [
      "Retail counters needing fast keyboard-first billing (F2 shortcut)",
      "Wholesalers tracking partial payments and customer credit limits",
      "Multi-branch shops syncing bills to a central dashboard",
    ],
    faqs: [
      {
        q: "Can I use Mera Vyapar billing software without GST?",
        a: "Yes. You can toggle GST billing on or off from Settings, or use the ₹499/month Starter Plan designed specifically for non-GST businesses.",
      },
      {
        q: "Does creating a bill automatically update stock and accounts?",
        a: "Yes. Every confirmed sale deducts inventory, updates customer balances, credits Cash/Bank accounts, and posts balanced double-entry accounting vouchers.",
      },
    ],
    relatedSlugs: ["/gst-billing-software", "/invoice-management-software", "/pos-billing-software"],
    ctaLabel: "Start Free 7-Day Trial",
    ctaHref: "/signup",
  },
  "/gst-billing-software": {
    slug: "/gst-billing-software",
    navLabel: "GST Billing Software",
    category: "product",
    focusKeyword: "GST Billing Software",
    secondaryKeywords: "GST billing software for small businesses, GSTR-1, GSTR-3B, HSN Billing",
    title: "GST Billing Software in India — CGST, SGST, IGST & GSTR Reports",
    description:
      "Generate GST-compliant invoices with HSN/SAC codes, automatic CGST/SGST/IGST calculation, ITC tracking, and GSTR-1 & GSTR-3B export.",
    h1: "GST Billing Software Built for Indian Tax Compliance",
    subtitle:
      "Automate intra-state CGST/SGST and inter-state IGST calculations, manage HSN/SAC codes, and prepare GSTR-1 & GSTR-3B summaries effortlessly.",
    badge: "GST & Tax Ready",
    highlights: [
      "Supports Regular and Composition GST schemes",
      "Automatic CGST + SGST vs IGST split based on customer state",
      "HSN/SAC code management and tax-inclusive or tax-exclusive pricing",
      "Purchase ITC review, GSTR-1/3B preparation, and PDF tax reports",
    ],
    workflows: [
      {
        step: "01",
        title: "Configure GSTIN & Scheme",
        detail: "Set your GSTIN, state code, and Regular or Composition mode in GST & Tax Settings.",
      },
      {
        step: "02",
        title: "Bill with HSN & Tax Slabs",
        detail: "Each product carries its GST rate and HSN/SAC code so invoices compute accurate tax breakdowns.",
      },
      {
        step: "03",
        title: "Export GSTR-1 & GSTR-3B",
        detail: "Review B2B, B2C, and purchase ITC registers and export structured GST reports.",
      },
    ],
    useCases: [
      "GST-registered retailers and B2B distributors",
      "Businesses needing clean HSN-wise tax summaries for their CA",
      "Shops switching between tax-inclusive and tax-exclusive billing",
    ],
    faqs: [
      {
        q: "Does Mera Vyapar calculate CGST, SGST, and IGST automatically?",
        a: "Yes. Based on your business state and the customer or supplier state, Mera Vyapar automatically applies CGST+SGST for intra-state and IGST for inter-state transactions.",
      },
      {
        q: "Can I track Input Tax Credit (ITC) on purchases?",
        a: "Yes. Purchase invoices record GST input tax and appear in the GST & Tax ITC review workspace.",
      },
    ],
    relatedSlugs: ["/billing-software", "/invoice-management-software", "/purchase-management-software"],
    ctaLabel: "Try GST Billing Free",
    ctaHref: "/signup",
  },
  "/inventory-management-software": {
    slug: "/inventory-management-software",
    navLabel: "Inventory Management",
    category: "product",
    focusKeyword: "Inventory Management Software",
    secondaryKeywords: "Inventory management software for retail shops, Stock Ledger, Warehouse",
    title: "Inventory Management Software with Real-Time Stock & Warehouses",
    description:
      "Track real-time stock quantities, opening stock valuation, low-stock alerts, warehouses, and stock movements with Mera Vyapar.",
    h1: "Real-Time Inventory Management Software for Retail & Wholesale",
    subtitle:
      "Never run out of fast-moving items or lose track of stock value. Every sale, purchase, return, and physical adjustment updates your stock ledger.",
    badge: "Inventory Control",
    highlights: [
      "Real-time stock ledger with every in/out movement logged",
      "Opening stock valuation synced to Inventory Asset accounts",
      "Low-stock alerts, out-of-stock indicators, and physical count adjustments",
      "Stock Groups, Units, and multi-warehouse transfer support",
    ],
    workflows: [
      {
        step: "01",
        title: "Add Products & Opening Stock",
        detail: "Create items with SKU, barcode, unit, stock group, cost price, and selling price.",
      },
      {
        step: "02",
        title: "Automatic Sale & Purchase Sync",
        detail: "Purchases increase stock and sales deduct stock atomically — preventing overselling.",
      },
      {
        step: "03",
        title: "Monitor Alerts & Valuation",
        detail: "View live inventory valuation (qty × cost price) and restock low-inventory items.",
      },
    ],
    useCases: [
      "Retailers managing hundreds of SKUs across categories",
      "Wholesalers tracking warehouse dispatches and branch stock receipts",
      "Shop owners reconciling physical shelf counts against system stock",
    ],
    faqs: [
      {
        q: "Does Mera Vyapar prevent selling out-of-stock items?",
        a: "Yes, by default negative stock is blocked so a sale cannot exceed available quantity unless you explicitly allow negative stock in Settings.",
      },
    ],
    relatedSlugs: ["/stock-management-software", "/barcode-billing-software", "/purchase-management-software"],
    ctaLabel: "Manage Inventory Free",
    ctaHref: "/signup",
  },
  "/pos-billing-software": {
    slug: "/pos-billing-software",
    navLabel: "POS Billing Software",
    category: "product",
    focusKeyword: "POS Billing Software",
    secondaryKeywords: "Retail POS Software, Retail POS software for small businesses",
    title: "Retail POS Billing Software for Fast Counter Checkout | Mera Vyapar",
    description:
      "Speed up counter billing with Mera Vyapar Retail POS software. Barcode scan, quick-pick items, split payments, and thermal receipts.",
    h1: "Modern Retail POS Billing Software for Fast Counter Checkout",
    subtitle:
      "Built for busy Indian shop counters with keyboard shortcuts, instant product search, barcode scanning, and thermal or A4 PDF bills.",
    badge: "Retail POS",
    highlights: [
      "Quick-pick product grid filtered by Stock Group",
      "Keyboard shortcuts (F2 search, F4 payment amount) for rapid billing",
      "Instant Walk-in or saved Customer selection",
      "Cash, UPI, Card, and Bank Transfer payment recording",
    ],
    workflows: [
      {
        step: "01",
        title: "Search or Tap Quick-Pick",
        detail: "Tap fast-moving items or press F2 to scan or search by name or SKU.",
      },
      {
        step: "02",
        title: "Set Payment Method",
        detail: "Select Cash, UPI, Card, or Bank Transfer and enter received amount.",
      },
      {
        step: "03",
        title: "Complete & Print",
        detail: "Generate the bill in one click and print or download PDF immediately.",
      },
    ],
    useCases: [
      "Supermarkets, kirana stores, and electronics counters",
      "Mobile & accessories shops handling high daily bill volumes",
      "Cashiers operating with role-based permissions",
    ],
    faqs: [
      {
        q: "Does the POS work on standard laptops and desktops?",
        a: "Yes. Mera Vyapar runs in any modern web browser on Windows, Mac, or Linux without installing heavy local software.",
      },
    ],
    relatedSlugs: ["/barcode-billing-software", "/thermal-printer-billing-software", "/kirana-store-billing-software"],
    ctaLabel: "Try Retail POS Free",
    ctaHref: "/signup",
  },
  "/retail-erp-software": {
    slug: "/retail-erp-software",
    navLabel: "Retail ERP Software",
    category: "product",
    focusKeyword: "ERP Software for Small Business",
    secondaryKeywords: "Retail ERP Software, Multi-Branch Business Management",
    title: "Retail ERP Software for Small & Multi-Branch Businesses | Mera Vyapar",
    description:
      "Unify Sales, Purchases, Inventory, Double-Entry Accounting, Cash & Bank, and Multi-Branch Warehouses in one cloud Retail ERP.",
    h1: "All-in-One Retail ERP Software for Growing Indian Businesses",
    subtitle:
      "Connect your billing counter, purchase department, warehouse stock, and financial accounting in one unified cloud platform.",
    badge: "Unified Retail ERP",
    highlights: [
      "Double-entry accounting engine with Trial Balance, P&L, and Balance Sheet",
      "Multi-branch company admin with central warehouse & stock transfers",
      "Role-based access control for Owners, Managers, Accountants, and Cashiers",
      "Unified Transactions ledger with full reversal on deletion",
    ],
    workflows: [
      {
        step: "01",
        title: "Centralize Master Catalog & Warehouses",
        detail: "Manage central stock and dispatch transfers to branch shops.",
      },
      {
        step: "02",
        title: "Automate Double-Entry Accounting",
        detail: "Every sale, purchase, expense, and receipt posts balanced debit/credit vouchers.",
      },
      {
        step: "03",
        title: "Monitor Real-Time P&L & Cash Flow",
        detail: "Track live profit, bank balances, receivables, and payables across branches.",
      },
    ],
    useCases: [
      "Factories and distributors supplying multiple retail shops",
      "Growing retail chains replacing disconnected Excel sheets",
    ],
    faqs: [
      {
        q: "Does Mera Vyapar include double-entry accounting?",
        a: "Yes. Mera Vyapar includes Account Groups, Ledgers, Cash & Bank accounts, Journal/Contra/Receipt/Payment vouchers, Trial Balance, P&L, and Balance Sheet.",
      },
    ],
    relatedSlugs: ["/cloud-billing-software", "/inventory-management-software", "/compare"],
    ctaLabel: "Explore Retail ERP",
    ctaHref: "/signup",
  },
  "/kirana-store-billing-software": {
    slug: "/kirana-store-billing-software",
    navLabel: "Kirana Store Software",
    category: "industry",
    focusKeyword: "Best billing software for kirana stores",
    secondaryKeywords: "Grocery billing software, Kirana dukaan app India",
    title: "Best Billing Software for Kirana Stores & Supermarkets | Mera Vyapar",
    description:
      "Simple, fast billing and stock management software for kirana stores and grocery shops in India. Track udhaar, barcode items, and daily profit.",
    h1: "Simple & Fast Billing Software for Kirana Stores",
    subtitle:
      "Manage loose items, packaged groceries, customer udhaar (credit), supplier bills, and daily profit without any accounting complexity.",
    badge: "Kirana & Grocery",
    highlights: [
      "Support for kg, gm, litre, pcs, box, and custom units",
      "Track customer udhaar / credit balance and partial repayments",
      "Low-stock alerts for fast-moving daily essentials",
      "Optional GST toggle — works smoothly for both non-GST and GST stores",
    ],
    workflows: [
      {
        step: "01",
        title: "Set Up Units & Grocery Items",
        detail: "Add items in kg, litre, or pieces with selling and purchase prices.",
      },
      {
        step: "02",
        title: "Bill Customers in Seconds",
        detail: "Accept Cash or UPI, or record partial/credit sales to customer khata.",
      },
      {
        step: "03",
        title: "Check Daily Sales & Profit",
        detail: "See exact revenue, purchases, and net profit at day close.",
      },
    ],
    useCases: [
      "Neighborhood kirana and general stores",
      "Mini-supermarkets and provision stores",
    ],
    faqs: [
      {
        q: "Can I track customer credit (udhaar) in Mera Vyapar?",
        a: "Yes. Any unpaid balance on a customer bill is automatically added to their ledger and can be collected later via Cash, UPI, or Bank.",
      },
    ],
    relatedSlugs: ["/pos-billing-software", "/barcode-billing-software", "/billing-software"],
    ctaLabel: "Start Kirana Billing Free",
    ctaHref: "/signup",
  },
  "/invoice-management-software": {
    slug: "/invoice-management-software",
    navLabel: "Invoice Management",
    category: "product",
    focusKeyword: "Invoice Management Software",
    secondaryKeywords: "Online invoice software for Indian businesses, PDF Invoice",
    title: "Online Invoice Management Software with PDF Export | Mera Vyapar",
    description:
      "Create, track, and download professional PDF invoices, manage partial payments, and handle sales returns with Mera Vyapar.",
    h1: "Professional Invoice Management Software for Indian Businesses",
    subtitle:
      "Generate sequential invoices, download clean PDF bills, track paid vs balance due status, and process returns with full ledger reconciliation.",
    badge: "Invoice & PDF Billing",
    highlights: [
      "Automatic sequential invoice numbering (customizable prefix)",
      "One-click PDF invoice generation for sharing or printing",
      "Partial payment tracking and sales return credit notes",
      "Unified Transactions view across all sales, purchases, and receipts",
    ],
    workflows: [
      {
        step: "01",
        title: "Create & Customize Invoice",
        detail: "Add line items, discounts, and applicable GST with live total calculation.",
      },
      {
        step: "02",
        title: "Download PDF Bill",
        detail: "Export crisp A4/receipt PDF invoices directly from Sales or Transactions.",
      },
      {
        step: "03",
        title: "Track Due Payments",
        detail: "Collect pending invoice balances anytime and auto-update Cash/Bank ledgers.",
      },
    ],
    useCases: ["B2B traders, wholesalers, and service providers"],
    faqs: [
      {
        q: "Does Mera Vyapar generate downloadable PDF invoices?",
        a: "Yes. Every sales bill can be downloaded directly as a formatted PDF document.",
      },
    ],
    relatedSlugs: ["/billing-software", "/gst-billing-software", "/thermal-printer-billing-software"],
    ctaLabel: "Create Invoices Free",
    ctaHref: "/signup",
  },
  "/barcode-billing-software": {
    slug: "/barcode-billing-software",
    navLabel: "Barcode Billing",
    category: "product",
    focusKeyword: "Barcode Billing Software",
    secondaryKeywords: "Billing software with barcode scanner, SKU billing",
    title: "Billing Software with Barcode Scanner Support | Mera Vyapar",
    description:
      "Scan product barcodes directly at checkout to add items, calculate totals, and deduct stock automatically with Mera Vyapar.",
    h1: "Fast Billing Software with Barcode Scanner Support",
    subtitle:
      "Connect any standard USB or wireless HID barcode scanner and bill items instantly without manual typing.",
    badge: "Barcode Ready",
    highlights: [
      "Unique SKU and barcode assignment per product",
      "Instant barcode lookup in the Sales billing screen",
      "Automatic quantity increment on repeat scans",
      "Prevents duplicate barcodes within the same business",
    ],
    workflows: [
      {
        step: "01",
        title: "Assign Barcodes to Products",
        detail: "Save manufacturer or custom barcodes when adding inventory items.",
      },
      {
        step: "02",
        title: "Scan at Billing Counter",
        detail: "Focus the barcode scanner input and scan products straight into the cart.",
      },
    ],
    useCases: ["Supermarkets, pharmacies, garment stores, and mobile accessory shops"],
    faqs: [
      {
        q: "Do I need special drivers for barcode scanners?",
        a: "No. Any standard USB/Bluetooth barcode scanner in keyboard-wedge (HID) mode works out of the box.",
      },
    ],
    relatedSlugs: ["/pos-billing-software", "/thermal-printer-billing-software", "/inventory-management-software"],
    ctaLabel: "Try Barcode Billing",
    ctaHref: "/signup",
  },
  "/purchase-management-software": {
    slug: "/purchase-management-software",
    navLabel: "Purchase Management",
    category: "product",
    focusKeyword: "Purchase Management Software",
    secondaryKeywords: "Supplier Management Software, Purchase Order Software India",
    title: "Purchase & Supplier Management Software | Mera Vyapar",
    description:
      "Record supplier purchases, create Purchase Orders (PO), track payables, and auto-update stock & Cash/Bank balances.",
    h1: "Purchase & Supplier Management Software Built for Control",
    subtitle:
      "Streamline Purchase Orders, partial/full goods receipt, supplier ledgers, purchase returns, and bank/cash payouts.",
    badge: "Purchase & Suppliers",
    highlights: [
      "Purchase Order creation, approval, and partial/full stock receiving",
      "Automatic inventory addition and supplier payable ledger updates",
      "Cash, UPI, Card, and Bank payout deduction from selected accounts",
      "Purchase Return & ITC tracking built in",
    ],
    workflows: [
      {
        step: "01",
        title: "Create PO or Purchase Bill",
        detail: "Select supplier, add purchased items with cost price and GST.",
      },
      {
        step: "02",
        title: "Receive Stock & Deduct Payout",
        detail: "Stock increases immediately and paid amount deducts from Cash or Bank.",
      },
    ],
    useCases: ["Retailers and wholesalers managing regular vendor restocking"],
    faqs: [
      {
        q: "When I pay a supplier via Bank/UPI, does my bank balance update?",
        a: "Yes. Paying via Bank/UPI/Card automatically deducts the amount from your selected Cash/Bank account in Accounts.",
      },
    ],
    relatedSlugs: ["/inventory-management-software", "/gst-billing-software", "/stock-management-software"],
    ctaLabel: "Manage Purchases Free",
    ctaHref: "/signup",
  },
  "/stock-management-software": {
    slug: "/stock-management-software",
    navLabel: "Stock Management",
    category: "product",
    focusKeyword: "Stock Management Software",
    secondaryKeywords: "Stock Ledger Software, Warehouse Stock Control",
    title: "Stock Management Software with Stock Ledger & Alerts | Mera Vyapar",
    description:
      "Maintain accurate stock levels, opening stock valuation, Stock Groups, Units, and physical count adjustments with Mera Vyapar.",
    h1: "Accurate Stock Management Software for Retail & Warehouses",
    subtitle:
      "Every stock movement is recorded in an auditable stock ledger with real-time cost valuation and low-stock thresholds.",
    badge: "Stock Ledger",
    highlights: [
      "Auditable stock movement history (opening, purchase, sale, return, adjustment)",
      "Custom Stock Groups and Units created inline",
      "Real-time stock valuation synced to Balance Sheet Inventory Asset",
    ],
    workflows: [
      {
        step: "01",
        title: "Organize Groups & Units",
        detail: "Group items by category and unit for clean reporting.",
      },
      {
        step: "02",
        title: "Audit Every Movement",
        detail: "Inspect opening stock, sales deductions, purchases, and manual counts.",
      },
    ],
    useCases: ["Businesses needing strict stock accountability and valuation"],
    faqs: [
      {
        q: "Does opening stock add to my Inventory Asset value in Accounts?",
        a: "Yes. Opening stock quantity × cost price is reflected in your Inventory Asset valuation and Trial Balance.",
      },
    ],
    relatedSlugs: ["/inventory-management-software", "/purchase-management-software", "/retail-erp-software"],
    ctaLabel: "Track Stock Free",
    ctaHref: "/signup",
  },
  "/cloud-billing-software": {
    slug: "/cloud-billing-software",
    navLabel: "Cloud Billing Software",
    category: "product",
    focusKeyword: "Cloud Billing Software",
    secondaryKeywords: "Cloud-based billing software for retailers, Online Billing",
    title: "Cloud-Based Billing Software — Access Anywhere | Mera Vyapar",
    description:
      "Run your billing, inventory, and accounting from any browser on desktop, laptop, or tablet with Mera Vyapar Cloud Billing Software.",
    h1: "Cloud-Based Billing Software Built for Anytime Access",
    subtitle:
      "No local server headaches or manual pen-drive backups. Access live sales, stock, and profit from your shop or home securely.",
    badge: "100% Cloud",
    highlights: [
      "Access live business data from any modern browser",
      "Multi-user role-based access for staff and accountants",
      "JSON data backup export available anytime in Settings",
    ],
    workflows: [
      {
        step: "01",
        title: "Sign Up in 60 Seconds",
        detail: "Create your workspace and start a 7-day free trial immediately.",
      },
      {
        step: "02",
        title: "Invite Staff & Branches",
        detail: "Give cashiers, managers, and branch shops scoped logins.",
      },
    ],
    useCases: ["Owners monitoring shop performance remotely"],
    faqs: [
      {
        q: "Can multiple staff members use Mera Vyapar at the same time?",
        a: "Yes. Owners can invite staff with role-based permissions (Manager, Accountant, Cashier).",
      },
    ],
    relatedSlugs: ["/billing-software", "/retail-erp-software", "/compare"],
    ctaLabel: "Start Cloud Trial",
    ctaHref: "/signup",
  },
  "/thermal-printer-billing-software": {
    slug: "/thermal-printer-billing-software",
    navLabel: "Thermal Printing",
    category: "product",
    focusKeyword: "Thermal Printer Billing Software",
    secondaryKeywords: "Billing software with thermal printer, POS Receipt PDF",
    title: "Billing Software with Thermal & PDF Receipt Printing | Mera Vyapar",
    description:
      "Print crisp customer bills on thermal printers or download clean PDF invoices from Mera Vyapar.",
    h1: "Thermal Printer & PDF Receipt Billing Software",
    subtitle:
      "Generate clean, legible receipts and A4 PDF tax invoices straight from your browser for any thermal or laser printer.",
    badge: "Receipt & PDF",
    highlights: [
      "Clean PDF bill generation with itemization, discounts, and GST breakdown",
      "Works with standard browser-connected thermal and A4 printers",
      "Includes shop name, GSTIN, invoice number, and payment status",
    ],
    workflows: [
      {
        step: "01",
        title: "Confirm Customer Bill",
        detail: "Finalize items and payment in the Sales screen.",
      },
      {
        step: "02",
        title: "Download PDF or Print",
        detail: "Click Download PDF or print directly to your connected counter printer.",
      },
    ],
    useCases: ["Retail counters, cafes, pharmacies, and kirana shops"],
    faqs: [
      {
        q: "Can I download bills as PDF instead of printing immediately?",
        a: "Yes. Mera Vyapar generates a clean PDF bill that you can save, WhatsApp, or print anytime.",
      },
    ],
    relatedSlugs: ["/pos-billing-software", "/invoice-management-software", "/barcode-billing-software"],
    ctaLabel: "Try Receipt Billing",
    ctaHref: "/signup",
  },
  "/pricing": {
    slug: "/pricing",
    navLabel: "Pricing",
    category: "company",
    focusKeyword: "Mera Vyapar Pricing",
    secondaryKeywords: "Billing software price India, GST software plans",
    title: "Pricing — Simple Plans Starting ₹499/month | Mera Vyapar",
    description:
      "Start with a 7-Day Free Trial. Choose ₹499/month Starter Plan (Without GST) or ₹999/month Pro Plan (With GST & All Reports).",
    h1: "Transparent Pricing Built for Every Indian Business",
    subtitle:
      "Begin with a full-featured 7-Day Free Trial. Upgrade only when you are ready — no hidden setup fees.",
    badge: "Simple SaaS Pricing",
    highlights: [
      "Free 7-Day Trial — full access to billing, inventory, accounting & GST",
      "Starter Plan (₹499/month) — ideal for non-GST retail shops & traders",
      "Pro Plan (₹999/month) — full GST billing, GSTR-1/3B, ITC & multi-branch",
    ],
    workflows: [
      {
        step: "01",
        title: "Activate 7-Day Free Trial",
        detail: "Test your real shop items, bills, and reports with zero commitment.",
      },
      {
        step: "02",
        title: "Choose Starter or Pro",
        detail: "Pay securely via Razorpay (UPI, Card, NetBanking) with coupon support.",
      },
    ],
    useCases: ["Small shops on Starter ₹499/mo", "GST & multi-branch businesses on Pro ₹999/mo"],
    faqs: [
      {
        q: "What happens after my 7-day free trial ends?",
        a: "Your data stays completely safe. You can choose either the ₹499/month Starter Plan or ₹999/month Pro Plan to continue.",
      },
    ],
    relatedSlugs: ["/billing-software", "/gst-billing-software", "/compare"],
    ctaLabel: "Start 7-Day Free Trial",
    ctaHref: "/signup",
  },
  "/industries": {
    slug: "/industries",
    navLabel: "Industries",
    category: "industry",
    focusKeyword: "Retail Business Software",
    secondaryKeywords: "Billing software for mobile shops, wholesalers, supermarkets",
    title: "Industries We Serve — Retail, Wholesale, Kirana & Factories | Mera Vyapar",
    description:
      "Explore how Mera Vyapar adapts to kirana stores, supermarkets, electronics & mobile shops, wholesalers, and multi-branch factories.",
    h1: "Business Management Software Tailored for Indian Industries",
    subtitle:
      "Whether you run a single retail counter or a factory supplying 20 branch shops, Mera Vyapar adapts to your daily workflow.",
    badge: "Industry Solutions",
    highlights: [
      "Kirana & Grocery Stores — fast unit-based billing and udhaar tracking",
      "Electronics & Mobile Shops — barcode billing, GST invoices, and profit tracking",
      "Wholesalers & Distributors — Purchase Orders, credit limits, and party ledgers",
      "Factories & Multi-Branch — central warehouse transfers and branch monitoring",
    ],
    workflows: [
      {
        step: "01",
        title: "Pick Your Workspace Mode",
        detail: "Start as an Independent Shop or register a Multi-Branch Factory/Company.",
      },
      {
        step: "02",
        title: "Configure Units, Tax & Staff",
        detail: "Tailor GST on/off, stock groups, and staff roles to your trade.",
      },
    ],
    useCases: ["Retailers, Wholesalers, Distributors, Supermarkets, and Factories"],
    faqs: [
      {
        q: "Can one company manage multiple branch shops?",
        a: "Yes. Factory/Company registration lets you create branch shops, assign separate logins, and dispatch warehouse stock.",
      },
    ],
    relatedSlugs: ["/kirana-store-billing-software", "/retail-erp-software", "/solutions"],
    ctaLabel: "Get Started Free",
    ctaHref: "/signup",
  },
  "/compare": {
    slug: "/compare",
    navLabel: "Compare",
    category: "resource",
    focusKeyword: "Billing software comparison",
    secondaryKeywords: "Vyapar alternative, Cloud billing software vs desktop billing software",
    title: "Billing Software Comparison — Cloud vs Desktop & Alternatives | Mera Vyapar",
    description:
      "An honest, fact-based comparison of cloud billing software vs traditional desktop billing tools for Indian businesses.",
    h1: "Honest Billing Software Comparison: Cloud vs Desktop",
    subtitle:
      "Understand the real trade-offs between browser-based cloud billing like Mera Vyapar and traditional desktop-installed billing software.",
    badge: "Comparison Guide (Updated 2026)",
    highlights: [
      "Browser Cloud Access vs single-PC installation lock-in",
      "Integrated Double-Entry Accounting + Inventory + POS in one database",
      "Built-in multi-branch warehouse transfers without paid third-party sync",
      "Transparent ₹499 / ₹999 monthly plans with 7-day free trial",
    ],
    workflows: [
      {
        step: "01",
        title: "Compare Deployment & Access",
        detail: "Cloud billing works from any browser; desktop software ties data to one local machine unless synced.",
      },
      {
        step: "02",
        title: "Compare Accounting Depth",
        detail: "Mera Vyapar posts real double-entry vouchers automatically on every sale, purchase, and payment.",
      },
    ],
    useCases: [
      "Businesses outgrowing Excel or single-PC desktop billing",
      "Owners wanting remote visibility without complex server setups",
    ],
    faqs: [
      {
        q: "When is desktop billing better vs cloud billing?",
        a: "Desktop tools suit locations with zero internet connectivity. Cloud billing like Mera Vyapar is ideal when you have standard broadband/4G and want multi-device access, instant updates, and central branch control.",
      },
    ],
    relatedSlugs: ["/cloud-billing-software", "/pricing", "/features"],
    ctaLabel: "Try Mera Vyapar Free",
    ctaHref: "/signup",
  },
  "/about": {
    slug: "/about",
    navLabel: "About Us",
    category: "company",
    focusKeyword: "Mera Vyapar",
    secondaryKeywords: "Mera Vyapar Software, About Mera Vyapar",
    title: "About Mera Vyapar — Built for Indian Shopkeepers & Businesses",
    description:
      "Learn about Mera Vyapar's mission to simplify billing, GST compliance, inventory control, and double-entry accounting for Indian MSMEs.",
    h1: "Built to Simplify Every Indian Business — Sab Kuch, Ek Software Mein",
    subtitle:
      "Mera Vyapar combines fast retail billing, real-time inventory, GST compliance, and double-entry accounting in a clean, approachable cloud platform.",
    badge: "About Mera Vyapar",
    highlights: [
      "Designed specifically for Indian retail shops, wholesalers, and multi-branch companies",
      "Zero dummy accounting — every bill and payment updates real financial ledgers",
      "Supports both Non-GST (₹499/mo) and Full GST (₹999/mo) workflows",
    ],
    workflows: [
      {
        step: "01",
        title: "Simple for Daily Staff",
        detail: "Cashiers can create bills in seconds without knowing accounting debits and credits.",
      },
      {
        step: "02",
        title: "Accurate for Owners & CAs",
        detail: "Accountants get balanced Trial Balance, P&L, Balance Sheet, and GSTR summaries.",
      },
    ],
    useCases: ["Indian MSMEs modernizing daily shop operations"],
    faqs: [
      {
        q: "Who is Mera Vyapar built for?",
        a: "Retailers, kirana stores, electronics shops, wholesalers, distributors, and multi-branch factories across India.",
      },
    ],
    relatedSlugs: ["/features", "/pricing", "/contact"],
    ctaLabel: "Create Your Workspace",
    ctaHref: "/signup",
  },
  "/contact": {
    slug: "/contact",
    navLabel: "Contact",
    category: "company",
    focusKeyword: "Mera Vyapar Contact",
    secondaryKeywords: "Mera Vyapar Demo, Billing software support India",
    title: "Contact Mera Vyapar — Sales, Demo & Support",
    description:
      "Get in touch with the Mera Vyapar team for product demos, onboarding help, multi-branch setup, or billing support.",
    h1: "Contact Mera Vyapar Support & Sales",
    subtitle:
      "Need help migrating your items, setting up GST, or configuring a multi-branch factory workspace? Reach out to our team.",
    badge: "Contact & Demo",
    highlights: [
      "Onboarding assistance for product catalog & opening stock setup",
      "Multi-branch factory and warehouse workflow guidance",
      "Dedicated support for Starter & Pro subscribers",
    ],
    workflows: [
      {
        step: "01",
        title: "Write to Support",
        detail: "Email us at support@meravyapar.in or visit our Help Center.",
      },
      {
        step: "02",
        title: "Start Self-Serve Trial",
        detail: "Sign up directly in under a minute and explore with your 7-day free trial.",
      },
    ],
    useCases: ["Demo requests, onboarding queries, and technical help"],
    faqs: [
      {
        q: "How quickly can I get started?",
        a: "You can sign up immediately and activate a 7-day free trial without waiting for manual approval.",
      },
    ],
    relatedSlugs: ["/help", "/support", "/pricing"],
    ctaLabel: "Start Free Trial",
    ctaHref: "/signup",
  },
  "/help": {
    slug: "/help",
    navLabel: "Help Center",
    category: "resource",
    focusKeyword: "Mera Vyapar Help",
    secondaryKeywords: "How to create GST bills, How to manage inventory",
    title: "Help Center & Product Guides | Mera Vyapar",
    description:
      "Step-by-step guides on creating GST bills, managing inventory, recording purchases, connecting thermal printers, and managing branches.",
    h1: "Mera Vyapar Help Center & Step-by-Step Guides",
    subtitle:
      "Practical guides covering every workflow inside Mera Vyapar — from your first bill to GSTR-1 export and multi-branch transfers.",
    badge: "Documentation & Guides",
    highlights: [
      "How to Create GST & Non-GST Bills",
      "How to Add Opening Stock & Manage Inventory",
      "How to Track Daily Sales, Purchases & Cash/Bank Accounts",
      "How to Manage Multiple Branches & Warehouse Dispatches",
    ],
    workflows: [
      {
        step: "01",
        title: "Billing & POS Setup",
        detail: "Add items, configure GST on/off in Settings, and start billing with F2.",
      },
      {
        step: "02",
        title: "Accounting & Reports",
        detail: "Review unified Transactions, Cash & Bank balances, and P&L reports.",
      },
    ],
    useCases: ["New shop owners, cashiers, and accountants onboarding to Mera Vyapar"],
    faqs: [
      {
        q: "How do I delete or reverse an incorrect bill?",
        a: "Open the Transactions page, click the menu on any entry, and confirm deletion — Mera Vyapar automatically reverses stock, party balances, Cash/Bank, and accounting vouchers.",
      },
    ],
    relatedSlugs: ["/blog", "/support", "/gst-billing-software"],
    ctaLabel: "Read Full Blog Guides",
    ctaHref: "/blog",
  },
  "/retail-pos-software": {
    slug: "/retail-pos-software",
    navLabel: "Retail POS Software",
    category: "product",
    badge: "Fast Counter POS Billing",
    focusKeyword: "Retail POS Software",
    secondaryKeywords:
      "Retail Billing Software, Counter POS India, Barcode POS, Thermal Receipt Billing",
    title: "Retail POS Software for Indian Shops & Supermarkets | Mera Vyapar",
    description:
      "Speed up retail counter checkout with barcode scanning, quick item search, Cash/UPI/Card split payments, thermal PDF bills, and live stock sync in Mera Vyapar.",
    h1: "Fast Retail POS Software for Indian Counters",
    subtitle:
      "Bill walk-in and repeat customers in seconds with keyboard-driven search, barcode scanning, automatic GST calculation, and instant stock deduction.",
    highlights: [
      "F2 quick-billing shortcut and barcode/SKU search for busy counters",
      "Support for Cash, UPI, Card, and Bank Transfer payment recording",
      "Thermal (58mm/80mm) and A4 GST/non-GST invoice PDF printing",
      "Automatic stock deduction and Cash-in-Hand ledger posting",
    ],
    workflows: [
      {
        step: "01",
        title: "Scan or Search Products",
        detail: "Look up items by name, SKU, or barcode with live available stock and selling price.",
      },
      {
        step: "02",
        title: "Apply Discounts & GST",
        detail: "Apply item-level or bill-level discounts with automatic CGST/SGST or IGST calculation.",
      },
      {
        step: "03",
        title: "Collect Payment & Print",
        detail: "Record full or partial payment, update customer udhar if needed, and print receipt.",
      },
    ],
    useCases: [
      "Kirana stores, supermarkets, electronics counters, hardware shops, and garment outlets",
      "Multi-counter retail stores needing staff role permissions and cash closing",
    ],
    faqs: [
      {
        q: "Does Mera Vyapar Retail POS work with barcode scanners?",
        a: "Yes. USB and Bluetooth barcode scanners work directly in the billing search field to add items instantly.",
      },
      {
        q: "Can I bill without GST for exempt or composition items?",
        a: "Yes. You can toggle GST settings or bill 0% / non-GST items cleanly.",
      },
    ],
    relatedSlugs: [
      "/billing-software",
      "/barcode-billing-software",
      "/inventory-management-software",
      "/kirana-store-billing-software",
    ],
    ctaLabel: "Start Free POS Trial",
    ctaHref: "/signup",
  },
  "/business-reports": {
    slug: "/business-reports",
    navLabel: "Business Reports",
    category: "product",
    badge: "CA-Ready Financial & Stock Reports",
    focusKeyword: "Business Reports Software",
    secondaryKeywords:
      "Profit and Loss Software, Balance Sheet Report, GST Reports India, Stock Valuation Report",
    title: "Business Reports Software — P&L, Balance Sheet & GST | Mera Vyapar",
    description:
      "Generate live Profit & Loss, Balance Sheet, Trial Balance, Day Book, Customer/Supplier Aging, Stock Valuation, and GSTR-1/3B reports in Excel and PDF.",
    h1: "Real-Time Business Reports for Owners & Accountants",
    subtitle:
      "Track daily sales, COGS, Gross Profit, Net Profit, Cash & Bank balances, receivables, payables, and GST summaries without manual Excel work.",
    highlights: [
      "Profit & Loss statement with weighted-average COGS and operating expenses",
      "Balanced Assets = Liabilities + Equity Balance Sheet and Trial Balance",
      "Sales Register, Purchase Register, Stock Valuation, and Low-Stock reports",
      "One-click export to Excel (.xlsx) and PDF for CA filing and audits",
    ],
    workflows: [
      {
        step: "01",
        title: "Pick Report & Date Range",
        detail: "Choose from General, Financial, Receivable, Payable, Inventory, or Statutory GST reports.",
      },
      {
        step: "02",
        title: "Inspect Bill-Level Drilldowns",
        detail: "Click any KPI or party row to inspect underlying invoices, payments, and journal entries.",
      },
      {
        step: "03",
        title: "Export to Excel or PDF",
        detail: "Download formatted reports for monthly review or share directly with your CA.",
      },
    ],
    useCases: [
      "Shopkeepers checking daily profit, cash position, and stock investment",
      "Accountants and CAs reviewing Trial Balance, Balance Sheet, and GST returns",
    ],
    faqs: [
      {
        q: "How is Net Profit calculated in Mera Vyapar reports?",
        a: "Net Profit is calculated from confirmed double-entry vouchers: Ex-Tax Sales Revenue minus Cost of Goods Sold (COGS) equals Gross Profit, minus Operating Expenses equals Net Profit.",
      },
      {
        q: "Can I export reports for my Chartered Accountant?",
        a: "Yes. Reports export to clean Excel (.xlsx) and PDF formats, including Trial Balance, P&L, Balance Sheet, Day Book, and GSTR summaries.",
      },
    ],
    relatedSlugs: [
      "/gst-billing-software",
      "/inventory-management-software",
      "/purchase-management-software",
      "/pricing",
    ],
    ctaLabel: "Explore Live Reports",
    ctaHref: "/signup",
  },
};

export interface SeedBlogPost {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  contentMd: string;
}

export const INITIAL_BLOG_POSTS: SeedBlogPost[] = [
  {
    slug: "how-to-create-gst-bills-in-mera-vyapar",
    title: "How to Create GST Bills Easily for Your Small Business",
    excerpt:
      "A step-by-step guide to configuring GSTIN, HSN codes, CGST/SGST vs IGST, and downloading compliant PDF invoices.",
    category: "GST and Tax Guides",
    tags: ["GST Billing", "HSN Codes", "PDF Invoice"],
    seoTitle: "How to Create GST Bills Easily — Step-by-Step Guide | Mera Vyapar",
    seoDescription:
      "Learn how to set up GSTIN, assign HSN codes, calculate CGST/SGST/IGST automatically, and export PDF GST bills in Mera Vyapar.",
    contentMd: `## Why Accurate GST Billing Matters
For GST-registered shops and distributors in India, every sales invoice must clearly display your GSTIN, invoice number, HSN/SAC codes, taxable value, and CGST/SGST or IGST breakdown.

## Step 1: Enable GST in Settings
Open **Settings → Business & Tax** (or **GST & Tax**) and enter your 15-digit GSTIN, business state, and choose Regular or Composition scheme. If you are a non-GST trader, you can keep GST toggled off.

## Step 2: Add Products with HSN & GST Rate
When creating items in **Inventory**, set the HSN/SAC code and applicable GST rate (0%, 5%, 12%, 18%, or 28%).

## Step 3: Create the Bill & Download PDF
In **Sales**, search or scan items, select your customer, choose Cash/UPI/Card/Bank, and confirm. Mera Vyapar automatically splits intra-state CGST+SGST or inter-state IGST, deducts stock, and lets you download a clean PDF invoice.`,
  },
  {
    slug: "inventory-management-best-practices-retail-shops",
    title: "Inventory Management Guide for Indian Retail Shops",
    excerpt:
      "Learn how opening stock valuation, low-stock alerts, and unified stock ledgers prevent stockouts and margin leaks.",
    category: "Inventory Management",
    tags: ["Inventory", "Stock Ledger", "Retail"],
    seoTitle: "Inventory Management Guide for Indian Retail Shops | Mera Vyapar",
    seoDescription:
      "Practical inventory management practices for Indian retailers: opening stock valuation, low-stock thresholds, and stock adjustments.",
    contentMd: `## Track Every Unit from Opening Stock to Sale
Accurate inventory starts with entering your opening stock quantity and purchase cost price. In Mera Vyapar, opening stock immediately updates your **Inventory Asset** valuation in Accounts.

## Prevent Overselling with Real-Time Deductions
Every confirmed sale deducts stock atomically, while confirmed purchases add stock and update supplier payables.

## Reconcile Physical Counts Cleanly
Use the **Inventory Adjust** workflow to record physical shelf counts, damaged goods, or returns with a complete audit trail.`,
  },
  {
    slug: "cloud-billing-vs-desktop-billing-india",
    title: "Cloud Billing Software vs Desktop Billing Software: Which Fits Your Shop?",
    excerpt:
      "An objective comparison of browser-based cloud billing and traditional desktop billing software for Indian MSMEs.",
    category: "Business Technology",
    tags: ["Cloud Billing", "Comparison", "MSME"],
    seoTitle: "Cloud Billing vs Desktop Billing Software in India | Mera Vyapar",
    seoDescription:
      "Compare cloud billing software and desktop billing software across accessibility, multi-branch sync, backups, and cost.",
    contentMd: `## Accessibility & Device Freedom
Desktop billing ties your business data to one counter computer. Cloud billing like **Mera Vyapar** runs in any modern browser so owners can check live sales, stock, and cash balances from anywhere.

## Multi-Branch & Warehouse Control
If you operate a central warehouse and multiple branch shops, cloud software keeps stock dispatches and branch receipts synchronized in real time.

## Making the Right Choice
Choose desktop software only if your counter has no internet access at all. For most retail shops, wholesalers, and growing companies, cloud billing delivers better reliability and lower maintenance.`,
  },
  {
    slug: "what-is-gst-billing-software",
    title: "What Is GST Billing Software? Complete Guide for Indian Businesses",
    excerpt:
      "Understand how GST billing software automates CGST, SGST, IGST, HSN codes, e-way bills, and GSTR-1/3B summaries for Indian shops and traders.",
    category: "GST Compliance",
    tags: ["gst billing software", "gst invoice", "hsn code", "gstr-1"],
    seoTitle: "What Is GST Billing Software? Guide for Indian Shops | Mera Vyapar",
    seoDescription:
      "Learn what GST billing software does, how CGST/SGST/IGST and HSN codes work on invoices, and how it simplifies GSTR-1 and GSTR-3B filing.",
    contentMd: `## What Does GST Billing Software Do?
GST billing software is an invoicing and accounting tool built for Indian Goods and Services Tax rules. Instead of calculating tax slabs manually on paper or spreadsheets, it applies the right CGST, SGST, or IGST rate per item and generates compliant tax invoices.

## Key Features Every Shopkeeper Needs
- Automatic intra-state (CGST + SGST) and inter-state (IGST) tax splitting
- Support for tax-inclusive (MRP) and tax-exclusive pricing
- HSN and SAC code storage per product or service
- GSTR-1 B2B/B2C summaries, HSN summaries, and GSTR-3B tax liability reports

## Why Manual GST Billing Creates Risk
Manual tax calculation often causes rounding errors, mismatched invoice totals, and missing HSN summaries at month-end. Using GST billing software like Mera Vyapar keeps every invoice, credit note, and input tax credit (ITC) record organized from day one.`,
  },
  {
    slug: "how-to-choose-billing-software-small-business",
    title: "How to Choose Billing Software for a Small Business in India",
    excerpt:
      "A practical checklist for Indian shopkeepers to evaluate billing speed, inventory costing, party ledgers, GST flexibility, and total cost.",
    category: "Business Guides",
    tags: ["billing software", "small business", "pos", "accounting"],
    seoTitle: "How to Choose Billing Software for a Small Business | Mera Vyapar",
    seoDescription:
      "Compare billing speed, weighted-average stock tracking, udhar ledgers, GST support, and pricing before picking billing software for your shop.",
    contentMd: `## 1. Check Counter Speed & Ease of Use
Your billing counter staff should be able to search items by name, SKU, or barcode and complete a bill in seconds. Keyboard shortcuts and clean invoice PDFs save time during peak hours.

## 2. Verify Real Inventory & Profit Tracking
Many basic billing apps only print bills without tracking true cost. Look for software that calculates Cost of Goods Sold (COGS) using weighted average purchase cost so your Gross Profit and Net Profit reflect reality.

## 3. Look for Party Ledgers & Payment Follow-Ups
Small businesses sell on credit. Make sure your billing software tracks customer receivables, supplier payables, partial payments, and due dates automatically.

## 4. Flexible GST & Transparent Pricing
Whether you are GST-registered today or starting without GST, choose software that lets you toggle GST settings cleanly and offers transparent monthly pricing with a free trial.`,
  },
  {
    slug: "how-to-manage-stock-in-kirana-store",
    title: "How to Manage Stock in a Kirana Store Without Missing Items",
    excerpt:
      "Practical steps for kirana and general stores to organize loose and packed items, unit conversions, reorder alerts, and daily stock checks.",
    category: "Inventory Management",
    tags: ["kirana store", "stock management", "unit conversion", "low stock"],
    seoTitle: "How to Manage Stock in a Kirana Store | Mera Vyapar",
    seoDescription:
      "Learn how kirana store owners manage bulk-to-loose unit conversions, track daily stock value, and prevent out-of-stock losses.",
    contentMd: `## Separate Bulk Purchases from Retail Units
Kirana stores often buy staples like rice, flour, sugar, or oil in bags or cartons (for example, 1 bag = 50 kg) and sell them in smaller retail units. Configuring unit conversions ensures every retail sale deducts the right quantity from your main stock.

## Track Fluctuating Mandi & Distributor Rates
Wholesale prices change weekly. Weighted average costing automatically blends older stock cost with new purchase rates so you always know your true margin before setting shelf prices.

## Use Low-Stock Thresholds on Fast Movers
Set reorder alerts on top-selling daily essentials like milk, atta, tea, and cooking oil. Reviewing low-stock items every morning prevents lost sales.`,
  },
  {
    slug: "purchase-and-sales-management-explained",
    title: "Purchase and Sales Management Explained for Growing Businesses",
    excerpt:
      "See how purchase bills, sales invoices, returns, and inventory valuation connect in a clean double-entry workflow.",
    category: "Accounting & Finance",
    tags: ["purchase management", "sales management", "cogs", "double entry"],
    seoTitle: "Purchase and Sales Management Explained | Mera Vyapar",
    seoDescription:
      "Understand how purchase bills increase inventory asset value, how sales record revenue and COGS, and how returns stay balanced.",
    contentMd: `## Why Purchase Is Not an Instant Expense
When you buy goods for resale, your money turns into Inventory Asset on your shelves — not an immediate loss. Only when you sell those items does their purchase cost move into Cost of Goods Sold (COGS).

## How Sales Drive Revenue and Profit
Each confirmed sales invoice records Sales Revenue (ex-tax), Output GST (if applicable), Cash/Bank or Accounts Receivable, and reduces Inventory Asset by the COGS of the sold quantity.

## Handling Returns Cleanly
When a customer returns sellable goods, stock is restored, revenue is reversed proportionally, and COGS is credited back. Connecting purchase and sales in one system keeps your Balance Sheet balanced at all times.`,
  },
  {
    slug: "retail-vs-wholesale-billing-software",
    title: "Retail vs Wholesale Billing Software: Key Differences Explained",
    excerpt:
      "Understand how counter speed, barcode POS, B2B GSTIN invoicing, credit limits, and bulk units differ between retail and wholesale workflows.",
    category: "Business Guides",
    tags: ["retail billing", "wholesale billing", "b2b invoicing", "pos"],
    seoTitle: "Retail vs Wholesale Billing Software — Key Differences | Mera Vyapar",
    seoDescription:
      "Compare retail counter POS needs with wholesale B2B billing requirements like credit limits, party ledgers, and GSTR-1 B2B exports.",
    contentMd: `## Speed at the Counter vs B2B Detail
Retail counters prioritize fast barcode/SKU lookup, MRP-inclusive pricing, Cash/UPI receipts, and thermal receipt printing. Wholesale billing prioritizes buyer GSTIN, HSN summaries, interstate IGST, and payment due dates.

## Credit Control & Party Ledgers
While retail stores mostly serve walk-in customers and local khata accounts, wholesalers extend multi-week credit to retailers and contractors. Enforcing credit limits and tracking overdue bills is essential in wholesale trade.

## Using One Flexible System
Mera Vyapar supports both workflows in one workspace — fast F2 retail billing as well as B2B GST invoices, purchase orders, and party statements.`,
  },
  {
    slug: "how-to-maintain-customer-outstanding-balances",
    title: "How to Maintain Customer Outstanding Balances & Reduce Overdue Dues",
    excerpt:
      "Learn how to record credit sales, partial receipts, due dates, and structured follow-ups to keep cash flow healthy.",
    category: "Accounting & Finance",
    tags: ["customer receivables", "udhar", "payment follow-up", "cash flow"],
    seoTitle: "How to Maintain Customer Outstanding Balances | Mera Vyapar",
    seoDescription:
      "Keep customer udhar accurate with invoice-linked ledgers, partial payment tracking, due date alerts, and payment follow-up logs.",
    contentMd: `## Always Link Credit Sales to a Customer Profile
Avoid writing udhar in rough notebooks. Recording every credit invoice under a customer profile creates a running debit/credit ledger with exact invoice numbers and due dates.

## Record Partial Payments Immediately
When a customer pays ₹4,000 against a ₹10,000 bill, log the receipt against that invoice right away. The remaining ₹6,000 stays visible in both the Customer Ledger and Accounts Receivable.

## Use Scheduled Payment Follow-Ups
Review today's dues and overdue balances daily, log follow-up notes, and share clear invoice balances so collections stay polite and predictable.`,
  },
  {
    slug: "how-to-track-supplier-payments",
    title: "How to Track Supplier Payments and Pending Purchase Bills",
    excerpt:
      "Keep supplier payables accurate by tracking original bill amounts, partial payments, payment dates, and purchase returns.",
    category: "Accounting & Finance",
    tags: ["supplier payables", "purchase bills", "accounts payable", "cash flow"],
    seoTitle: "How to Track Supplier Payments & Pending Bills | Mera Vyapar",
    seoDescription:
      "Track original purchase bills, partial payments made, remaining supplier payables, and debit notes cleanly in Mera Vyapar.",
    contentMd: `## Record Every Supplier Bill When Goods Arrive
Enter the full supplier invoice (including GST and transport charges) as soon as stock is received. Even if you pay only part of the bill upfront, the remaining balance is tracked automatically under Supplier Payables.

## Reconcile Partial Payments & Dates
Recording each payment with its method (Cash or Bank/UPI) and date prevents duplicate payments and makes month-end supplier reconciliation fast.

## Adjust Purchase Returns on Time
Whenever damaged or excess items are sent back to a supplier, log a Purchase Return so both your inventory stock and supplier payable balance decrease accurately.`,
  },
  {
    slug: "how-to-reduce-inventory-errors",
    title: "How to Reduce Inventory Errors in Retail and Wholesale Shops",
    excerpt:
      "Prevent negative stock, missed purchase entries, and valuation mismatches with perpetual stock ledgers and regular audits.",
    category: "Inventory Management",
    tags: ["inventory errors", "stock audit", "negative stock", "weighted average"],
    seoTitle: "How to Reduce Inventory Errors in Retail Shops | Mera Vyapar",
    seoDescription:
      "Eliminate stock mismatches and negative inventory using barcode SKUs, mandatory movement logs, and periodic cycle counts.",
    contentMd: `## Block Accidental Negative Stock
Selling items before entering purchase bills is the #1 cause of broken stock counts. Keeping negative stock disabled ensures every sale matches real on-shelf inventory.

## Audit Every Stock Adjustment with Reasons
Never overwrite stock numbers silently. Record stock increases or decreases with a clear reason (damage, expiry, or physical count) so your stock ledger stays traceable.

## Perform Weekly Cycle Counts on High-Value Items
Instead of counting the entire shop once a year, verify 15–20 fast-moving or high-value SKUs every week against your system's Stock Ledger.`,
  },
];

export const INITIAL_KEYWORD_MAP = [
  {
    cluster_name: "Brand & Core Hub",
    intent: "navigational",
    primary_keyword: "Mera Vyapar",
    secondary_keywords: "Mera Vyapar Software, Mera Vyapar Billing Software, Mera Vyapar App",
    target_url: "/",
  },
  {
    cluster_name: "General Billing",
    intent: "commercial",
    primary_keyword: "Billing Software",
    secondary_keywords: "Best Billing Software in India, Online Billing Software, Business Billing Software",
    target_url: "/billing-software",
  },
  {
    cluster_name: "GST Compliance",
    intent: "commercial",
    primary_keyword: "GST Billing Software",
    secondary_keywords: "GST billing software for small businesses, GSTR-1, GSTR-3B",
    target_url: "/gst-billing-software",
  },
  {
    cluster_name: "Inventory Control",
    intent: "commercial",
    primary_keyword: "Inventory Management Software",
    secondary_keywords: "Inventory management software for retail shops",
    target_url: "/inventory-management-software",
  },
  {
    cluster_name: "Retail POS",
    intent: "commercial",
    primary_keyword: "POS Billing Software",
    secondary_keywords: "Retail POS Software, Retail POS software for small businesses",
    target_url: "/pos-billing-software",
  },
  {
    cluster_name: "Retail ERP",
    intent: "commercial",
    primary_keyword: "ERP Software for Small Business",
    secondary_keywords: "Retail ERP Software, Retail Business Software",
    target_url: "/retail-erp-software",
  },
  {
    cluster_name: "Kirana & Grocery",
    intent: "commercial",
    primary_keyword: "Best billing software for kirana stores",
    secondary_keywords: "Grocery billing software, Kirana shop billing",
    target_url: "/kirana-store-billing-software",
  },
  {
    cluster_name: "Invoicing",
    intent: "commercial",
    primary_keyword: "Invoice Management Software",
    secondary_keywords: "Online invoice software for Indian businesses",
    target_url: "/invoice-management-software",
  },
  {
    cluster_name: "Barcode Scanning",
    intent: "commercial",
    primary_keyword: "Barcode Billing Software",
    secondary_keywords: "Billing software with barcode scanner",
    target_url: "/barcode-billing-software",
  },
  {
    cluster_name: "Purchase & Suppliers",
    intent: "commercial",
    primary_keyword: "Purchase Management Software",
    secondary_keywords: "Supplier Management Software, Sales Management Software",
    target_url: "/purchase-management-software",
  },
  {
    cluster_name: "Stock Ledger",
    intent: "commercial",
    primary_keyword: "Stock Management Software",
    secondary_keywords: "Warehouse stock ledger software",
    target_url: "/stock-management-software",
  },
  {
    cluster_name: "Cloud Access",
    intent: "commercial",
    primary_keyword: "Cloud Billing Software",
    secondary_keywords: "Cloud-based billing software for retailers",
    target_url: "/cloud-billing-software",
  },
  {
    cluster_name: "Thermal Printing",
    intent: "commercial",
    primary_keyword: "Thermal Printer Billing Software",
    secondary_keywords: "Billing software with thermal printer",
    target_url: "/thermal-printer-billing-software",
  },
  {
    cluster_name: "Comparison",
    intent: "investigational",
    primary_keyword: "Billing software comparison",
    secondary_keywords: "Vyapar alternative, Cloud billing software vs desktop billing software",
    target_url: "/compare",
  },
  {
    cluster_name: "Retail POS",
    intent: "commercial",
    primary_keyword: "Retail POS Software",
    secondary_keywords: "Counter POS India, Barcode POS, Retail Billing Software",
    target_url: "/retail-pos-software",
  },
  {
    cluster_name: "Business Reports",
    intent: "commercial",
    primary_keyword: "Business Reports Software",
    secondary_keywords: "Profit and Loss Software, Balance Sheet Report, GST Reports India",
    target_url: "/business-reports",
  },
];
