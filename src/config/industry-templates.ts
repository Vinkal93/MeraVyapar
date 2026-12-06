export type BusinessNatureCode =
  | "general_retail"
  | "grocery_kirana"
  | "building_materials"
  | "hardware_store"
  | "electrical_store"
  | "plumbing_sanitary"
  | "paint_finishing"
  | "garments_fashion"
  | "electronics"
  | "medical_pharmacy"
  | "wholesale_distribution"
  | "manufacturing"
  | "custom";

export type MeasurementType =
  | "count"
  | "weight"
  | "volume"
  | "length"
  | "area"
  | "pack";

export interface TemplateStockGroup {
  name: string;
  description: string;
  subgroups?: string[];
}

export interface TemplateStockCategory {
  name: string;
  classificationType:
    | "material_type"
    | "brand"
    | "grade_quality"
    | "size_dimension"
    | "application"
    | "condition"
    | "general";
  description: string;
}

export interface TemplateUnit {
  name: string;
  shortName: string;
  measurementType: MeasurementType;
  decimalPlaces: number;
  baseUnitCode?: string;
  conversionFactor?: number;
  isConfigurable?: boolean;
}

export interface TemplateUnitConversion {
  fromUnit: string;
  toUnit: string;
  factor: number;
  measurementType: MeasurementType;
  isConfigurable: boolean;
}

export interface IndustryTemplate {
  code: BusinessNatureCode;
  version: string;
  label: string;
  shortDescription: string;
  recommendedTradeMode: "retail" | "wholesale" | "both";
  defaultInventoryPreferences: {
    allowNegativeStock: boolean;
    defaultGstRate: number;
    enableLowStockAlerts: boolean;
  };
  productAttributes: string[];
  stockGroups: TemplateStockGroup[];
  stockCategories: TemplateStockCategory[];
  units: TemplateUnit[];
  unitConversions: TemplateUnitConversion[];
}

const COMMON_COUNT_UNITS: TemplateUnit[] = [
  { name: "Piece", shortName: "pcs", measurementType: "count", decimalPlaces: 0 },
  { name: "Box", shortName: "box", measurementType: "pack", decimalPlaces: 0 },
  { name: "Packet", shortName: "pkt", measurementType: "pack", decimalPlaces: 0 },
  { name: "Set", shortName: "set", measurementType: "count", decimalPlaces: 0 },
  { name: "Pair", shortName: "pair", measurementType: "count", decimalPlaces: 0 },
];

const COMMON_WEIGHT_UNITS: TemplateUnit[] = [
  { name: "Gram", shortName: "g", measurementType: "weight", decimalPlaces: 2, baseUnitCode: "kg", conversionFactor: 0.001 },
  { name: "Kilogram", shortName: "kg", measurementType: "weight", decimalPlaces: 3 },
  { name: "Quintal", shortName: "qtl", measurementType: "weight", decimalPlaces: 3, baseUnitCode: "kg", conversionFactor: 100 },
  { name: "Ton", shortName: "ton", measurementType: "weight", decimalPlaces: 3, baseUnitCode: "kg", conversionFactor: 1000 },
];

export const INDUSTRY_TEMPLATES: Record<BusinessNatureCode, IndustryTemplate> = {
  building_materials: {
    code: "building_materials",
    version: "1.0.0",
    label: "Building Materials",
    shortDescription:
      "Cement, steel TMT bars, sand/aggregates, bricks, pipes, tiles, paints, and construction hardware with Bag/Ton/Brass/Sq Ft conversions.",
    recommendedTradeMode: "both",
    defaultInventoryPreferences: {
      allowNegativeStock: false,
      defaultGstRate: 18,
      enableLowStockAlerts: true,
    },
    productAttributes: [
      "Brand",
      "Grade / Quality",
      "Size / Thickness / Diameter",
      "Color / Finish",
      "Weight per Unit",
      "Packaging Size",
    ],
    stockGroups: [
      {
        name: "Cement & Construction Chemicals",
        description: "OPC, PPC, white cement, waterproofing, and tile adhesives",
        subgroups: ["OPC & PPC Cement", "White Cement & Putty", "Waterproofing & Adhesives"],
      },
      {
        name: "Steel & Iron",
        description: "TMT bars, structural steel, binding wire, and MS sections",
        subgroups: ["TMT Rebars", "MS Angles & Channels", "Binding Wire & Mesh"],
      },
      {
        name: "Sand & Aggregates",
        description: "River sand, M-Sand, crushed stone, and grit",
        subgroups: ["River & M-Sand", "Crushed Aggregate (10mm/20mm)"],
      },
      {
        name: "Bricks & Blocks",
        description: "Clay bricks, fly-ash bricks, AAC blocks, and pavers",
        subgroups: ["Red & Fly-Ash Bricks", "AAC & Concrete Blocks"],
      },
      {
        name: "Pipes & Plumbing",
        description: "CPVC, UPVC, SWR, GI pipes, and sanitary fittings",
        subgroups: ["CPVC & UPVC Pipes", "SWR Drainage Pipes", "Pipe Fittings & Valves"],
      },
      {
        name: "Electrical Materials",
        description: "Wires, conduits, switches, MCBs, and lighting",
        subgroups: ["Wires & Cables", "Conduits & Accessories", "Switchgear & MCB"],
      },
      {
        name: "Paints & Finishing",
        description: "Interior/exterior emulsions, primers, enamels, and thinners",
        subgroups: ["Interior & Exterior Paints", "Primers & Enamels"],
      },
      {
        name: "Roofing & Sheets",
        description: "Color-coated GI sheets, polycarbonate, and asbestos/fiber sheets",
        subgroups: ["GI & Color-Coated Sheets", "Polycarbonate & Fiber Sheets"],
      },
      {
        name: "Hardware & Fasteners",
        description: "Nails, screws, hinges, locks, and construction tools",
        subgroups: ["Nails, Bolts & Fasteners", "Door & Window Hardware"],
      },
      {
        name: "Tiles & Stone",
        description: "Ceramic, vitrified tiles, granite, marble, and kota stone",
        subgroups: ["Wall & Floor Tiles", "Granite & Marble Slabs"],
      },
    ],
    stockCategories: [
      {
        name: "Material Type",
        classificationType: "material_type",
        description: "Raw material or composition classification (e.g., Cement, Steel, PVC, Ceramic)",
      },
      {
        name: "Brand",
        classificationType: "brand",
        description: "Manufacturer brand classification",
      },
      {
        name: "Grade / Quality",
        classificationType: "grade_quality",
        description: "Grade or standard (e.g., Fe-550D, OPC 53, Premium, Commercial)",
      },
      {
        name: "Size / Dimension",
        classificationType: "size_dimension",
        description: "Dimensional classification (e.g., 8mm, 12mm, 2x2 ft, 1 inch)",
      },
      {
        name: "Application",
        classificationType: "application",
        description: "Usage area (e.g., Structural, Exterior, Plumbing, Flooring)",
      },
      {
        name: "Product Condition",
        classificationType: "condition",
        description: "Fresh stock, seconds, or project-grade material",
      },
    ],
    units: [
      { name: "Bag", shortName: "bag", measurementType: "weight", decimalPlaces: 2, baseUnitCode: "kg", conversionFactor: 50, isConfigurable: true },
      ...COMMON_WEIGHT_UNITS,
      { name: "CFT (Cubic Feet)", shortName: "cft", measurementType: "volume", decimalPlaces: 2 },
      { name: "Brass", shortName: "brass", measurementType: "volume", decimalPlaces: 2, baseUnitCode: "cft", conversionFactor: 100, isConfigurable: true },
      ...COMMON_COUNT_UNITS,
      { name: "Bundle", shortName: "bundle", measurementType: "pack", decimalPlaces: 2, isConfigurable: true },
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
      { name: "Centimeter", shortName: "cm", measurementType: "length", decimalPlaces: 2, baseUnitCode: "mtr", conversionFactor: 0.01 },
      { name: "Square Feet", shortName: "sqft", measurementType: "area", decimalPlaces: 2 },
      { name: "Square Meter", shortName: "sqm", measurementType: "area", decimalPlaces: 2, baseUnitCode: "sqft", conversionFactor: 10.7639 },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
      { name: "Roll", shortName: "roll", measurementType: "length", decimalPlaces: 2, isConfigurable: true },
      { name: "Drum", shortName: "drum", measurementType: "volume", decimalPlaces: 2, isConfigurable: true },
    ],
    unitConversions: [
      { fromUnit: "ton", toUnit: "kg", factor: 1000, measurementType: "weight", isConfigurable: false },
      { fromUnit: "qtl", toUnit: "kg", factor: 100, measurementType: "weight", isConfigurable: false },
      { fromUnit: "bag", toUnit: "kg", factor: 50, measurementType: "weight", isConfigurable: true },
      { fromUnit: "mtr", toUnit: "cm", factor: 100, measurementType: "length", isConfigurable: false },
      { fromUnit: "sqm", toUnit: "sqft", factor: 10.7639, measurementType: "area", isConfigurable: false },
      { fromUnit: "brass", toUnit: "cft", factor: 100, measurementType: "volume", isConfigurable: true },
    ],
  },

  general_retail: {
    code: "general_retail",
    version: "1.0.0",
    label: "General Retail",
    shortDescription: "Balanced stock groups, categories, and units for general retail stores.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Variant", "Pack Size"],
    stockGroups: [
      { name: "Fast Moving Consumer Goods", description: "Daily retail products" },
      { name: "Home & Lifestyle", description: "Household utility items" },
      { name: "Stationery & Office", description: "Notebooks, pens, and office supplies" },
      { name: "Seasonal & Gift Items", description: "Festive and promotional merchandise" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Product brand" },
      { name: "Grade / Quality", classificationType: "grade_quality", description: "Standard vs Premium" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      { name: "Kilogram", shortName: "kg", measurementType: "weight", decimalPlaces: 3 },
      { name: "Gram", shortName: "g", measurementType: "weight", decimalPlaces: 2, baseUnitCode: "kg", conversionFactor: 0.001 },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
      { name: "Dozen", shortName: "dozen", measurementType: "count", decimalPlaces: 0, baseUnitCode: "pcs", conversionFactor: 12 },
    ],
    unitConversions: [
      { fromUnit: "dozen", toUnit: "pcs", factor: 12, measurementType: "count", isConfigurable: false },
      { fromUnit: "kg", toUnit: "g", factor: 1000, measurementType: "weight", isConfigurable: false },
    ],
  },

  grocery_kirana: {
    code: "grocery_kirana",
    version: "1.0.0",
    label: "Grocery / Kirana",
    shortDescription: "Grains, pulses, dairy, beverages, packaged food, and loose weight conversions.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 5, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Pack Weight", "Shelf Life / Batch"],
    stockGroups: [
      { name: "Grains, Pulses & Flour", description: "Rice, atta, dal, and loose staples", subgroups: ["Rice & Grains", "Pulses & Lentils", "Atta & Flours"] },
      { name: "Cooking Oil & Ghee", description: "Edible oils, vanaspati, and pure ghee" },
      { name: "Spices & Condiments", description: "Whole spices, masala packs, salt, sugar" },
      { name: "Dairy & Bakery", description: "Milk, curd, paneer, bread, biscuits" },
      { name: "Beverages & Snacks", description: "Tea, coffee, soft drinks, namkeen" },
      { name: "Personal & Home Care", description: "Soaps, detergents, cleaners" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "FMCG Brand" },
      { name: "Grade / Quality", classificationType: "grade_quality", description: "Loose vs Branded Pack" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "Pack weight or volume" },
    ],
    units: [
      ...COMMON_WEIGHT_UNITS,
      { name: "Bag", shortName: "bag", measurementType: "weight", decimalPlaces: 2, baseUnitCode: "kg", conversionFactor: 25, isConfigurable: true },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
      { name: "Milliliter", shortName: "ml", measurementType: "volume", decimalPlaces: 0, baseUnitCode: "ltr", conversionFactor: 0.001 },
      ...COMMON_COUNT_UNITS,
      { name: "Dozen", shortName: "dozen", measurementType: "count", decimalPlaces: 0, baseUnitCode: "pcs", conversionFactor: 12 },
    ],
    unitConversions: [
      { fromUnit: "qtl", toUnit: "kg", factor: 100, measurementType: "weight", isConfigurable: false },
      { fromUnit: "bag", toUnit: "kg", factor: 25, measurementType: "weight", isConfigurable: true },
      { fromUnit: "dozen", toUnit: "pcs", factor: 12, measurementType: "count", isConfigurable: false },
    ],
  },

  hardware_store: {
    code: "hardware_store",
    version: "1.0.0",
    label: "Hardware Store",
    shortDescription: "Fasteners, hand/power tools, door fittings, adhesives, and workshop consumables.",
    recommendedTradeMode: "both",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Size / Gauge", "Material", "Finish"],
    stockGroups: [
      { name: "Nuts, Bolts & Fasteners", description: "Screws, nails, anchors, washers", subgroups: ["Wood & Drywall Screws", "Hex Bolts & Nuts"] },
      { name: "Door & Window Fittings", description: "Hinges, tower bolts, handles, locks" },
      { name: "Hand & Power Tools", description: "Drills, grinders, wrenches, blades" },
      { name: "Adhesives, Tapes & Abrasives", description: "Glue, sandpaper, masking tape" },
    ],
    stockCategories: [
      { name: "Material Type", classificationType: "material_type", description: "SS, Brass, Iron, Alloy" },
      { name: "Brand", classificationType: "brand", description: "Tool & hardware brand" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "Length / Diameter" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      ...COMMON_WEIGHT_UNITS,
      { name: "Dozen", shortName: "dozen", measurementType: "count", decimalPlaces: 0, baseUnitCode: "pcs", conversionFactor: 12 },
      { name: "Roll", shortName: "roll", measurementType: "length", decimalPlaces: 2, isConfigurable: true },
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
    ],
    unitConversions: [
      { fromUnit: "dozen", toUnit: "pcs", factor: 12, measurementType: "count", isConfigurable: false },
    ],
  },

  electrical_store: {
    code: "electrical_store",
    version: "1.0.0",
    label: "Electrical Store",
    shortDescription: "Cables, modular switches, MCB/DBs, LED lighting, fans, and conduits.",
    recommendedTradeMode: "both",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Wattage / Rating", "Wire Gauge (sq mm)", "Color"],
    stockGroups: [
      { name: "Wires & Cables", description: "House wires, armoured cables, coil rolls", subgroups: ["FR/FRLS House Wires", "Armoured & Submersible Cables"] },
      { name: "Switches & Accessories", description: "Modular plates, sockets, regulators" },
      { name: "Switchgear & Protection", description: "MCB, RCCB, DB boxes, stabilizers" },
      { name: "LED Lighting & Fans", description: "Bulbs, panels, floodlights, ceiling fans" },
      { name: "Conduits & Bends", description: "PVC pipes, junction boxes, casing-capping" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Electrical manufacturer" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "Gauge / Ampere / Wattage" },
      { name: "Application", classificationType: "application", description: "Domestic vs Industrial" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
      { name: "Roll", shortName: "roll", measurementType: "length", decimalPlaces: 2, baseUnitCode: "mtr", conversionFactor: 90, isConfigurable: true },
      { name: "Bundle", shortName: "bundle", measurementType: "pack", decimalPlaces: 0, isConfigurable: true },
    ],
    unitConversions: [
      { fromUnit: "roll", toUnit: "mtr", factor: 90, measurementType: "length", isConfigurable: true },
    ],
  },

  plumbing_sanitary: {
    code: "plumbing_sanitary",
    version: "1.0.0",
    label: "Plumbing & Sanitary",
    shortDescription: "CPVC/UPVC/SWR pipes, brass valves, bathware, taps, and water tanks.",
    recommendedTradeMode: "both",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Diameter (mm/inch)", "Material", "Pressure Class"],
    stockGroups: [
      { name: "CPVC & UPVC Pipes", description: "Hot and cold water supply pipes" },
      { name: "SWR & Drainage", description: "Soil, waste, and rainwater pipes" },
      { name: "Pipe Fittings & Valves", description: "Elbows, tees, couplers, ball valves" },
      { name: "Taps, Mixers & Sanitaryware", description: "Basins, closets, showers, faucets" },
      { name: "Water Storage Tanks", description: "Multi-layer overhead tanks" },
    ],
    stockCategories: [
      { name: "Material Type", classificationType: "material_type", description: "CPVC, UPVC, Brass, Ceramic" },
      { name: "Brand", classificationType: "brand", description: "Pipe & sanitary brand" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "Pipe diameter / Tank capacity" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
      { name: "Bundle", shortName: "bundle", measurementType: "pack", decimalPlaces: 0, isConfigurable: true },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
    ],
    unitConversions: [],
  },

  paint_finishing: {
    code: "paint_finishing",
    version: "1.0.0",
    label: "Paint & Finishing",
    shortDescription: "Emulsions, enamels, wood finishes, primers, putty, and painting tools.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Shade / Color", "Finish (Matte/Gloss)", "Container Size"],
    stockGroups: [
      { name: "Interior & Exterior Emulsions", description: "Water-based wall paints" },
      { name: "Enamels & Wood Finishes", description: "Oil-based gloss, PU, and polish" },
      { name: "Primers, Putty & Thinners", description: "Surface preparation & solvents" },
      { name: "Brushes, Rollers & Tools", description: "Applicators and masking supplies" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Paint company" },
      { name: "Application", classificationType: "application", description: "Interior, Exterior, Metal, Wood" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "1L, 4L, 10L, 20L buckets" },
    ],
    units: [
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
      { name: "Milliliter", shortName: "ml", measurementType: "volume", decimalPlaces: 0, baseUnitCode: "ltr", conversionFactor: 0.001 },
      { name: "Drum", shortName: "drum", measurementType: "volume", decimalPlaces: 2, baseUnitCode: "ltr", conversionFactor: 20, isConfigurable: true },
      { name: "Bag", shortName: "bag", measurementType: "weight", decimalPlaces: 2, baseUnitCode: "kg", conversionFactor: 40, isConfigurable: true },
      { name: "Kilogram", shortName: "kg", measurementType: "weight", decimalPlaces: 2 },
      ...COMMON_COUNT_UNITS,
    ],
    unitConversions: [
      { fromUnit: "drum", toUnit: "ltr", factor: 20, measurementType: "volume", isConfigurable: true },
    ],
  },

  garments_fashion: {
    code: "garments_fashion",
    version: "1.0.0",
    label: "Garments & Fashion",
    shortDescription: "Men's, women's, kids' apparel, footwear, and size/color variant attributes.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 12, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Size (S/M/L/XL)", "Color", "Fabric"],
    stockGroups: [
      { name: "Men's Wear", description: "Shirts, trousers, t-shirts, ethnic" },
      { name: "Women's Wear", description: "Kurtis, sarees, western wear" },
      { name: "Kids Wear", description: "Boys & girls apparel" },
      { name: "Footwear & Accessories", description: "Shoes, belts, socks" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Apparel brand" },
      { name: "Material Type", classificationType: "material_type", description: "Cotton, Denim, Silk, Synthetic" },
      { name: "Size / Dimension", classificationType: "size_dimension", description: "Size range" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      { name: "Dozen", shortName: "dozen", measurementType: "count", decimalPlaces: 0, baseUnitCode: "pcs", conversionFactor: 12 },
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
    ],
    unitConversions: [
      { fromUnit: "dozen", toUnit: "pcs", factor: 12, measurementType: "count", isConfigurable: false },
    ],
  },

  electronics: {
    code: "electronics",
    version: "1.0.0",
    label: "Electronics",
    shortDescription: "Mobiles, accessories, home appliances, computers, and warranty tracking.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Model / Variant", "Warranty Period", "Serial / IMEI"],
    stockGroups: [
      { name: "Mobile & Accessories", description: "Smartphones, chargers, covers, earphones" },
      { name: "Computers & Peripherals", description: "Laptops, monitors, keyboards, cables" },
      { name: "Home Appliances", description: "TVs, refrigerators, mixers, irons" },
      { name: "Audio & Smart Devices", description: "Speakers, smartwatches, power banks" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "OEM Brand" },
      { name: "Product Condition", classificationType: "condition", description: "New, Open-Box, Refurbished" },
    ],
    units: [...COMMON_COUNT_UNITS],
    unitConversions: [],
  },

  medical_pharmacy: {
    code: "medical_pharmacy",
    version: "1.0.0",
    label: "Medical / Pharmacy",
    shortDescription: "Tablets, syrups, surgical consumables, and strip/box conversions.",
    recommendedTradeMode: "retail",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 12, enableLowStockAlerts: true },
    productAttributes: ["Manufacturer", "Composition / Salt", "Schedule", "Pack Size"],
    stockGroups: [
      { name: "Tablets & Capsules", description: "Oral solid dosage strips" },
      { name: "Syrups & Liquids", description: "Bottled suspensions & tonics" },
      { name: "Injections & IV Fluids", description: "Vials, ampoules, infusions" },
      { name: "Surgical & Wellness", description: "Bandages, gloves, OTC care" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Pharma company" },
      { name: "Application", classificationType: "application", description: "Prescription vs OTC" },
    ],
    units: [
      { name: "Strip", shortName: "strip", measurementType: "pack", decimalPlaces: 0 },
      { name: "Tablet / Unit", shortName: "pcs", measurementType: "count", decimalPlaces: 0 },
      { name: "Box", shortName: "box", measurementType: "pack", decimalPlaces: 0, baseUnitCode: "strip", conversionFactor: 10, isConfigurable: true },
      { name: "Bottle", shortName: "btl", measurementType: "count", decimalPlaces: 0 },
      { name: "Packet", shortName: "pkt", measurementType: "pack", decimalPlaces: 0 },
    ],
    unitConversions: [
      { fromUnit: "box", toUnit: "strip", factor: 10, measurementType: "pack", isConfigurable: true },
    ],
  },

  wholesale_distribution: {
    code: "wholesale_distribution",
    version: "1.0.0",
    label: "Wholesale / Distribution",
    shortDescription: "Bulk cartons, cases, bundles, and multi-tier purchase/sales conversions.",
    recommendedTradeMode: "wholesale",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Case Pack Qty", "Origin / Supplier"],
    stockGroups: [
      { name: "Bulk Trade Goods", description: "Primary wholesale inventory" },
      { name: "Institutional & B2B", description: "Bulk commercial supplies" },
      { name: "Packaging & Cartons", description: "Outer cartons and strapping" },
    ],
    stockCategories: [
      { name: "Brand", classificationType: "brand", description: "Supplier Brand" },
      { name: "Grade / Quality", classificationType: "grade_quality", description: "Export / Commercial Grade" },
    ],
    units: [
      ...COMMON_COUNT_UNITS,
      ...COMMON_WEIGHT_UNITS,
      { name: "Bundle", shortName: "bundle", measurementType: "pack", decimalPlaces: 0, isConfigurable: true },
      { name: "Dozen", shortName: "dozen", measurementType: "count", decimalPlaces: 0, baseUnitCode: "pcs", conversionFactor: 12 },
    ],
    unitConversions: [
      { fromUnit: "ton", toUnit: "kg", factor: 1000, measurementType: "weight", isConfigurable: false },
      { fromUnit: "qtl", toUnit: "kg", factor: 100, measurementType: "weight", isConfigurable: false },
    ],
  },

  manufacturing: {
    code: "manufacturing",
    version: "1.0.0",
    label: "Manufacturing",
    shortDescription: "Raw materials, work-in-progress, finished goods, and industrial consumables.",
    recommendedTradeMode: "wholesale",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Material Grade", "Specification", "Batch / Lot"],
    stockGroups: [
      { name: "Raw Materials", description: "Base inputs for production" },
      { name: "Semi-Finished / WIP", description: "Components in production" },
      { name: "Finished Goods", description: "Completed sellable products" },
      { name: "Packaging & Consumables", description: "Labels, boxes, lubricants" },
    ],
    stockCategories: [
      { name: "Material Type", classificationType: "material_type", description: "Input vs Output Material" },
      { name: "Grade / Quality", classificationType: "grade_quality", description: "QC Passed / Grade A" },
    ],
    units: [
      ...COMMON_WEIGHT_UNITS,
      ...COMMON_COUNT_UNITS,
      { name: "Meter", shortName: "mtr", measurementType: "length", decimalPlaces: 2 },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
      { name: "Drum", shortName: "drum", measurementType: "volume", decimalPlaces: 2, isConfigurable: true },
    ],
    unitConversions: [
      { fromUnit: "ton", toUnit: "kg", factor: 1000, measurementType: "weight", isConfigurable: false },
      { fromUnit: "qtl", toUnit: "kg", factor: 100, measurementType: "weight", isConfigurable: false },
    ],
  },

  custom: {
    code: "custom",
    version: "1.0.0",
    label: "Other / Custom Business",
    shortDescription: "Clean minimal units and flexible groups ready to customize for any trade.",
    recommendedTradeMode: "both",
    defaultInventoryPreferences: { allowNegativeStock: false, defaultGstRate: 18, enableLowStockAlerts: true },
    productAttributes: ["Brand", "Specification"],
    stockGroups: [{ name: "General", description: "Default product group" }],
    stockCategories: [{ name: "Standard", classificationType: "general", description: "General category" }],
    units: [
      ...COMMON_COUNT_UNITS,
      { name: "Kilogram", shortName: "kg", measurementType: "weight", decimalPlaces: 3 },
      { name: "Liter", shortName: "ltr", measurementType: "volume", decimalPlaces: 2 },
    ],
    unitConversions: [],
  },
};

export const BUSINESS_NATURE_OPTIONS = Object.values(INDUSTRY_TEMPLATES).map((t) => ({
  code: t.code,
  label: t.label,
  shortDescription: t.shortDescription,
  version: t.version,
}));
