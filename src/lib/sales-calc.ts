export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export type SupplyCategory = "taxable" | "exempt" | "nil_rated" | "zero_rated";
export type GstDocumentType =
  | "tax_invoice"
  | "bill_of_supply"
  | "export_invoice"
  | "credit_note"
  | "debit_note"
  | "delivery_challan";
export type TaxRoundingRule = "nearest" | "floor" | "ceil" | "none";

export interface CalcLineInput {
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  gstRate: number;
  cessRate?: number;
  taxInclusive?: boolean;
  supplyType?: SupplyCategory;
}

export interface CalcInvoiceInput {
  items: CalcLineInput[];
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  isInterstate?: boolean;
  isUtgst?: boolean;
  isComposition?: boolean;
  documentType?: GstDocumentType;
  reverseCharge?: boolean;
  roundOffEnabled?: boolean;
  roundingRule?: TaxRoundingRule;
}

export interface CalcLineResult {
  taxableValue: number;
  taxAmount: number;
  cessAmount: number;
  lineTotal: number;
}

export interface CalcInvoiceResult {
  subtotal: number;
  itemDiscountTotal: number;
  billDiscountAmount: number;
  shippingCharges: number;
  taxableTotal: number;
  cgstAmount: number;
  sgstAmount: number;
  utgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  taxTotal: number;
  roundOff: number;
  totalAmount: number;
  lines: CalcLineResult[];
}

export function calculateInvoiceTotals(input: CalcInvoiceInput): CalcInvoiceResult {
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let rawTaxTotal = 0;
  let rawCessTotal = 0;
  let taxableTotal = 0;

  const noTaxDocument =
    Boolean(input.isComposition) ||
    input.documentType === "bill_of_supply" ||
    input.documentType === "delivery_challan";

  const lines: CalcLineResult[] = input.items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const supplyType = item.supplyType ?? "taxable";
    const isNonTaxableLine =
      noTaxDocument ||
      supplyType === "exempt" ||
      supplyType === "nil_rated" ||
      supplyType === "zero_rated";

    const rate = isNonTaxableLine ? 0 : Math.max(0, Number(item.gstRate) || 0);
    const cessRate = isNonTaxableLine ? 0 : Math.max(0, Number(item.cessRate) || 0);
    const itemDisc = Math.max(0, Number(item.discountAmount) || 0);

    const gross = roundMoney(qty * price);
    const netAfterItemDisc = Math.max(0, roundMoney(gross - itemDisc));

    let taxable = netAfterItemDisc;
    let tax = 0;
    let cess = 0;

    if (item.taxInclusive && rate + cessRate > 0) {
      taxable = roundMoney(netAfterItemDisc / (1 + (rate + cessRate) / 100));
      const totalLineTax = roundMoney(netAfterItemDisc - taxable);
      if (cessRate > 0) {
        tax = roundMoney(totalLineTax * (rate / (rate + cessRate)));
        cess = roundMoney(totalLineTax - tax);
      } else {
        tax = totalLineTax;
      }
    } else if (rate + cessRate > 0) {
      tax = roundMoney(netAfterItemDisc * (rate / 100));
      cess = roundMoney(netAfterItemDisc * (cessRate / 100));
    }

    subtotal = roundMoney(subtotal + gross);
    itemDiscountTotal = roundMoney(itemDiscountTotal + itemDisc);
    taxableTotal = roundMoney(taxableTotal + taxable);
    rawTaxTotal = roundMoney(rawTaxTotal + tax);
    rawCessTotal = roundMoney(rawCessTotal + cess);

    return {
      taxableValue: taxable,
      taxAmount: tax,
      cessAmount: cess,
      lineTotal: roundMoney(taxable + tax + cess),
    };
  });

  const eligibleForBillDisc = Math.max(0, roundMoney(subtotal - itemDiscountTotal));
  const discVal = Math.max(0, Number(input.discountValue) || 0);
  let billDiscountAmount =
    input.discountType === "percent"
      ? roundMoney((eligibleForBillDisc * Math.min(100, discVal)) / 100)
      : roundMoney(discVal);

  billDiscountAmount = Math.min(eligibleForBillDisc, billDiscountAmount);

  // Proportionally reduce tax if a bill-level discount is applied
  const discountRatio =
    eligibleForBillDisc > 0
      ? (eligibleForBillDisc - billDiscountAmount) / eligibleForBillDisc
      : 1;

  const adjustedTaxTotal = roundMoney(rawTaxTotal * discountRatio);
  const adjustedCessTotal = roundMoney(rawCessTotal * discountRatio);
  const adjustedTaxableTotal = roundMoney(taxableTotal * discountRatio);
  const shippingCharges = Math.max(0, roundMoney(Number(input.shippingCharges) || 0));

  const cgstAmount = input.isInterstate ? 0 : roundMoney(adjustedTaxTotal / 2);
  const stateHalf = input.isInterstate ? 0 : roundMoney(adjustedTaxTotal - cgstAmount);
  const sgstAmount = input.isUtgst ? 0 : stateHalf;
  const utgstAmount = input.isUtgst ? stateHalf : 0;
  const igstAmount = input.isInterstate ? adjustedTaxTotal : 0;

  const preRoundTotal = roundMoney(
    adjustedTaxableTotal + adjustedTaxTotal + adjustedCessTotal + shippingCharges
  );

  let roundedTotal = preRoundTotal;
  if (input.roundOffEnabled) {
    const rule = input.roundingRule ?? "nearest";
    if (rule === "floor") roundedTotal = Math.floor(preRoundTotal);
    else if (rule === "ceil") roundedTotal = Math.ceil(preRoundTotal);
    else if (rule === "nearest") roundedTotal = Math.round(preRoundTotal);
  }
  const roundOff = roundMoney(roundedTotal - preRoundTotal);

  return {
    subtotal,
    itemDiscountTotal,
    billDiscountAmount,
    shippingCharges,
    taxableTotal: adjustedTaxableTotal,
    cgstAmount,
    sgstAmount,
    utgstAmount,
    igstAmount,
    cessAmount: adjustedCessTotal,
    taxTotal: adjustedTaxTotal,
    roundOff,
    totalAmount: roundedTotal,
    lines,
  };
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "NineTeen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n] === "NineTeen" ? "Nineteen" : ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o] === "NineTeen" ? "Nineteen" : ONES[o]}` : ""}`.trim();
}

function intToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(Math.abs(num));
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  const hundred = Math.floor(n / 100);
  const rest = n % 100;

  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitWords(rest));
  return parts.join(" ").trim();
}

export function numberToIndianWords(amount: number): string {
  const safe = Math.max(0, roundMoney(Number(amount) || 0));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeeText = `${intToIndianWords(rupees)} Rupee${rupees === 1 ? "" : "s"}`;
  if (paise > 0) {
    return `${rupeeText} and ${twoDigitWords(paise)} Paise Only`;
  }
  return `${rupeeText} Only`;
}
