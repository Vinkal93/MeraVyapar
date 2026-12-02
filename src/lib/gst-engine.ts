export const INDIAN_STATE_CODES: Record<
  string,
  { name: string; isUnionTerritoryWithoutLegislature?: boolean }
> = {
  "01": { name: "Jammu and Kashmir" },
  "02": { name: "Himachal Pradesh" },
  "03": { name: "Punjab" },
  "04": { name: "Chandigarh", isUnionTerritoryWithoutLegislature: true },
  "05": { name: "Uttarakhand" },
  "06": { name: "Haryana" },
  "07": { name: "Delhi" },
  "08": { name: "Rajasthan" },
  "09": { name: "Uttar Pradesh" },
  "10": { name: "Bihar" },
  "11": { name: "Sikkim" },
  "12": { name: "Arunachal Pradesh" },
  "13": { name: "Nagaland" },
  "14": { name: "Manipur" },
  "15": { name: "Mizoram" },
  "16": { name: "Tripura" },
  "17": { name: "Meghalaya" },
  "18": { name: "Assam" },
  "19": { name: "West Bengal" },
  "20": { name: "Jharkhand" },
  "21": { name: "Odisha" },
  "22": { name: "Chhattisgarh" },
  "23": { name: "Madhya Pradesh" },
  "24": { name: "Gujarat" },
  "25": { name: "Daman and Diu", isUnionTerritoryWithoutLegislature: true },
  "26": { name: "Dadra and Nagar Haveli and Daman and Diu", isUnionTerritoryWithoutLegislature: true },
  "27": { name: "Maharashtra" },
  "29": { name: "Karnataka" },
  "30": { name: "Goa" },
  "31": { name: "Lakshadweep", isUnionTerritoryWithoutLegislature: true },
  "32": { name: "Kerala" },
  "33": { name: "Tamil Nadu" },
  "34": { name: "Puducherry" },
  "35": { name: "Andaman and Nicobar Islands", isUnionTerritoryWithoutLegislature: true },
  "36": { name: "Telangana" },
  "37": { name: "Andhra Pradesh" },
  "38": { name: "Ladakh", isUnionTerritoryWithoutLegislature: true },
  "97": { name: "Other Territory", isUnionTerritoryWithoutLegislature: true },
};

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export interface GstinValidationResult {
  validFormat: boolean;
  normalized: string;
  stateCode: string | null;
  stateName: string | null;
  pan: string | null;
  checksumValid: boolean;
  error?: string;
}

function computeGstinChecksum(gstin14: string): string {
  let factor = 2;
  let sum = 0;
  const mod = 36;
  for (let i = gstin14.length - 1; i >= 0; i--) {
    const codePoint = GSTIN_CHARS.indexOf(gstin14[i]);
    let addend = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / mod) + (addend % mod);
    sum += addend;
  }
  const remainder = sum % mod;
  const checkCodePoint = (mod - remainder) % mod;
  return GSTIN_CHARS[checkCodePoint];
}

export function validateGstinFormat(raw: string): GstinValidationResult {
  const normalized = (raw ?? "").trim().toUpperCase();
  if (!normalized) {
    return {
      validFormat: false,
      normalized: "",
      stateCode: null,
      stateName: null,
      pan: null,
      checksumValid: false,
      error: "GSTIN is required.",
    };
  }
  if (!GSTIN_REGEX.test(normalized)) {
    return {
      validFormat: false,
      normalized,
      stateCode: null,
      stateName: null,
      pan: null,
      checksumValid: false,
      error: "Invalid GSTIN structure (expected 15-character format e.g. 27AABCU9603R1ZM).",
    };
  }

  const stateCode = normalized.slice(0, 2);
  const stateInfo = INDIAN_STATE_CODES[stateCode];
  if (!stateInfo) {
    return {
      validFormat: false,
      normalized,
      stateCode,
      stateName: null,
      pan: normalized.slice(2, 12),
      checksumValid: false,
      error: `Unknown GST state code "${stateCode}".`,
    };
  }

  const expectedCheck = computeGstinChecksum(normalized.slice(0, 14));
  const checksumValid = expectedCheck === normalized[14];

  return {
    validFormat: true,
    normalized,
    stateCode,
    stateName: stateInfo.name,
    pan: normalized.slice(2, 12),
    checksumValid,
    error: checksumValid
      ? undefined
      : "GSTIN format matches pattern, but check-digit did not pass.",
  };
}

export function resolveStateCode(stateOrCode?: string | null): string | null {
  if (!stateOrCode) return null;
  const trimmed = stateOrCode.trim();
  if (/^\d{2}$/.test(trimmed) && INDIAN_STATE_CODES[trimmed]) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  for (const [code, info] of Object.entries(INDIAN_STATE_CODES)) {
    if (info.name.toLowerCase() === lower) {
      return code;
    }
  }
  return null;
}

export function determineSupplyTreatment(params: {
  supplierStateCode?: string | null;
  placeOfSupply?: string | null;
  recipientGstin?: string | null;
  isExport?: boolean;
  isSez?: boolean;
}): {
  isInterstate: boolean;
  isUtgst: boolean;
  placeOfSupplyCode: string | null;
  placeOfSupplyName: string | null;
} {
  if (params.isExport || params.isSez) {
    return {
      isInterstate: true,
      isUtgst: false,
      placeOfSupplyCode: "97",
      placeOfSupplyName: "Other Territory",
    };
  }

  const supCode = resolveStateCode(params.supplierStateCode);
  let posCode = resolveStateCode(params.placeOfSupply);
  if (!posCode && params.recipientGstin) {
    const g = validateGstinFormat(params.recipientGstin);
    if (g.stateCode) posCode = g.stateCode;
  }
  if (!posCode) posCode = supCode;

  const posInfo = posCode ? INDIAN_STATE_CODES[posCode] : undefined;
  const isInterstate = Boolean(supCode && posCode && supCode !== posCode);
  const isUtgst =
    !isInterstate && Boolean(posInfo?.isUnionTerritoryWithoutLegislature);

  return {
    isInterstate,
    isUtgst,
    placeOfSupplyCode: posCode ?? null,
    placeOfSupplyName: posInfo?.name ?? params.placeOfSupply ?? null,
  };
}

export function validateHsnSacCode(
  code: string,
  codeType: "HSN" | "SAC"
): { valid: boolean; error?: string } {
  const clean = (code ?? "").trim();
  if (!clean) return { valid: false, error: `${codeType} code is required.` };
  if (codeType === "HSN") {
    if (!/^\d{4}(\d{2})?(\d{2})?$/.test(clean)) {
      return {
        valid: false,
        error: "HSN code must be 4, 6, or 8 digits.",
      };
    }
    return { valid: true };
  }
  if (!/^99\d{4}$/.test(clean)) {
    return {
      valid: false,
      error: "SAC code must be 6 digits starting with 99.",
    };
  }
  return { valid: true };
}

export function getFinancialYearBounds(fy: string): {
  startDate: string;
  endDate: string;
} {
  const match = /^(\d{4})-(\d{2})$/.exec((fy ?? "").trim());
  if (!match) {
    const now = new Date();
    const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return { startDate: `${y}-04-01`, endDate: `${y + 1}-03-31` };
  }
  const startYear = Number(match[1]);
  return {
    startDate: `${startYear}-04-01`,
    endDate: `${startYear + 1}-03-31`,
  };
}

export function getTaxPeriodBounds(
  fy: string,
  period?: string | null
): { startDate: string; endDate: string; label: string } {
  if (!period || period === "full_year") {
    const b = getFinancialYearBounds(fy);
    return { ...b, label: `FY ${fy}` };
  }
  // period format: YYYY-MM
  const m = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const lastDay = new Date(year, month, 0).getDate();
    return {
      startDate: `${year}-${String(month).padStart(2, "0")}-01`,
      endDate: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
      label: `${year}-${String(month).padStart(2, "0")}`,
    };
  }
  const b = getFinancialYearBounds(fy);
  return { ...b, label: `FY ${fy}` };
}
