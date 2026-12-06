export function formatWhatsAppNumber(
  rawPhone: string,
  defaultCountryCode = "91"
): { valid: boolean; e164Digits: string; display: string; error?: string } {
  const trimmed = (rawPhone || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) {
    return { valid: false, e164Digits: "", display: "", error: "Mobile number is required." };
  }
  let normalized = digits;
  if (digits.length === 10) {
    normalized = `${defaultCountryCode}${digits}`;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    normalized = `${defaultCountryCode}${digits.slice(1)}`;
  }
  if (normalized.length < 11 || normalized.length > 15) {
    return {
      valid: false,
      e164Digits: normalized,
      display: `+${normalized}`,
      error: "Enter a valid 10-digit mobile number or international number with country code.",
    };
  }
  return {
    valid: true,
    e164Digits: normalized,
    display: `+${normalized}`,
  };
}

export function buildWhatsAppClickToChatUrl(e164Digits: string, message: string): string {
  return `https://wa.me/${encodeURIComponent(e164Digits)}?text=${encodeURIComponent(message)}`;
}

export function buildDefaultQuotationWhatsAppMessage(params: {
  businessName: string;
  customerName: string;
  quotationNo: string;
  quotationDate: string;
  validUntil?: string | null;
  totalAmount: number;
}): string {
  const lines = [
    `Hello ${params.customerName},`,
    ``,
    `Please find your quotation details from *${params.businessName}*:`,
    `• Quotation No: *${params.quotationNo}*`,
    `• Date: ${params.quotationDate}`,
    ...(params.validUntil ? [`• Valid Until: ${params.validUntil}`] : []),
    `• Grand Total: *₹${Number(params.totalAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*`,
    ``,
    `Kindly review and confirm. Thank you!`,
  ];
  return lines.join("\n");
}
