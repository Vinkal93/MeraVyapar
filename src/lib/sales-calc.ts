export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export interface CalcLineInput {
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  gstRate: number;
  taxInclusive?: boolean;
}

export interface CalcInvoiceInput {
  items: CalcLineInput[];
  discountType?: "fixed" | "percent";
  discountValue?: number;
  shippingCharges?: number;
  isInterstate?: boolean;
  roundOffEnabled?: boolean;
}

export interface CalcLineResult {
  taxableValue: number;
  taxAmount: number;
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
  igstAmount: number;
  taxTotal: number;
  roundOff: number;
  totalAmount: number;
  lines: CalcLineResult[];
}

export function calculateInvoiceTotals(input: CalcInvoiceInput): CalcInvoiceResult {
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let rawTaxTotal = 0;
  let taxableTotal = 0;

  const lines: CalcLineResult[] = input.items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const rate = Math.max(0, Number(item.gstRate) || 0);
    const itemDisc = Math.max(0, Number(item.discountAmount) || 0);

    const gross = roundMoney(qty * price);
    const netAfterItemDisc = Math.max(0, roundMoney(gross - itemDisc));

    let taxable = netAfterItemDisc;
    let tax = 0;

    if (item.taxInclusive && rate > 0) {
      taxable = roundMoney(netAfterItemDisc / (1 + rate / 100));
      tax = roundMoney(netAfterItemDisc - taxable);
    } else if (rate > 0) {
      tax = roundMoney(netAfterItemDisc * (rate / 100));
    }

    subtotal = roundMoney(subtotal + gross);
    itemDiscountTotal = roundMoney(itemDiscountTotal + itemDisc);
    taxableTotal = roundMoney(taxableTotal + taxable);
    rawTaxTotal = roundMoney(rawTaxTotal + tax);

    return {
      taxableValue: taxable,
      taxAmount: tax,
      lineTotal: roundMoney(taxable + tax),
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
  const adjustedTaxableTotal = roundMoney(taxableTotal * discountRatio);
  const shippingCharges = Math.max(0, roundMoney(Number(input.shippingCharges) || 0));

  const cgstAmount = input.isInterstate ? 0 : roundMoney(adjustedTaxTotal / 2);
  const sgstAmount = input.isInterstate
    ? 0
    : roundMoney(adjustedTaxTotal - cgstAmount);
  const igstAmount = input.isInterstate ? adjustedTaxTotal : 0;

  const preRoundTotal = roundMoney(
    adjustedTaxableTotal + adjustedTaxTotal + shippingCharges
  );
  const roundedTotal = input.roundOffEnabled
    ? Math.round(preRoundTotal)
    : preRoundTotal;
  const roundOff = roundMoney(roundedTotal - preRoundTotal);

  return {
    subtotal,
    itemDiscountTotal,
    billDiscountAmount,
    shippingCharges,
    taxableTotal: adjustedTaxableTotal,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxTotal: adjustedTaxTotal,
    roundOff,
    totalAmount: roundedTotal,
    lines,
  };
}
