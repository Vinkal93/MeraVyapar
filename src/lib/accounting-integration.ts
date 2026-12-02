import type { DatabaseSync } from "node:sqlite";
import {
  fromPaise,
  getSystemLedgerId,
  initializeBusinessAccounting,
  postVoucher,
  reverseVoucher,
  toPaise,
  type VoucherLineInput,
} from "./accounting-engine";

export interface ResolvedPaymentAccount {
  accountId: string;
  accountName: string;
  accountKind: "cash" | "bank";
  ledgerId: string;
  currentBalance: number;
}

export function resolvePaymentAccountLedger(
  db: DatabaseSync,
  businessId: string,
  paymentMethod?: string,
  paymentAccountId?: string | null
): ResolvedPaymentAccount {
  initializeBusinessAccounting(db, businessId);

  let row:
    | {
        id: string;
        account_name: string;
        account_kind: "cash" | "bank";
        ledger_id: string;
        opening_balance: number;
        opening_type: string;
      }
    | undefined;

  if (paymentAccountId) {
    row = db
      .prepare(
        `SELECT cb.id, cb.account_name, cb.account_kind, cb.ledger_id,
                l.opening_balance, l.opening_type
         FROM cash_bank_accounts cb
         JOIN account_ledgers l ON l.id = cb.ledger_id
         WHERE cb.id = ? AND cb.business_id = ? AND cb.is_active = 1`
      )
      .get(paymentAccountId, businessId) as typeof row;
    if (!row) {
      throw new Error("Selected Cash/Bank account not found or inactive.");
    }
  } else {
    const preferBank =
      paymentMethod === "bank_transfer" ||
      paymentMethod === "upi" ||
      paymentMethod === "card";
    if (preferBank) {
      row = db
        .prepare(
          `SELECT cb.id, cb.account_name, cb.account_kind, cb.ledger_id,
                  l.opening_balance, l.opening_type
           FROM cash_bank_accounts cb
           JOIN account_ledgers l ON l.id = cb.ledger_id
           WHERE cb.business_id = ? AND cb.account_kind = 'bank' AND cb.is_active = 1
           ORDER BY cb.is_default DESC, cb.created_at ASC LIMIT 1`
        )
        .get(businessId) as typeof row;
    }
    if (!row) {
      row = db
        .prepare(
          `SELECT cb.id, cb.account_name, cb.account_kind, cb.ledger_id,
                  l.opening_balance, l.opening_type
           FROM cash_bank_accounts cb
           JOIN account_ledgers l ON l.id = cb.ledger_id
           WHERE cb.business_id = ? AND cb.account_kind = 'cash' AND cb.is_active = 1
           ORDER BY cb.is_default DESC, cb.created_at ASC LIMIT 1`
        )
        .get(businessId) as typeof row;
    }
  }

  if (!row) {
    const cashLedgerId = getSystemLedgerId(db, businessId, "cash_in_hand");
    return {
      accountId: "",
      accountName: "Cash Account",
      accountKind: "cash",
      ledgerId: cashLedgerId,
      currentBalance: 0,
    };
  }

  const sums = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.debit_paise ELSE 0 END), 0) as d,
         COALESCE(SUM(CASE WHEN v.status IN ('posted', 'reversed') THEN e.credit_paise ELSE 0 END), 0) as c
       FROM accounting_entries e
       JOIN accounting_vouchers v ON v.id = e.voucher_id
       WHERE e.business_id = ? AND e.ledger_id = ?`
    )
    .get(businessId, row.ledger_id) as { d: number; c: number };

  const openP = toPaise(Math.abs(Number(row.opening_balance || 0)));
  const signedOpen = row.opening_type === "credit" ? -openP : openP;
  const netPaise = signedOpen + Number(sums?.d || 0) - Number(sums?.c || 0);

  return {
    accountId: row.id,
    accountName: row.account_name,
    accountKind: row.account_kind,
    ledgerId: row.ledger_id,
    currentBalance: fromPaise(netPaise),
  };
}

export function postSaleAccounting(
  db: DatabaseSync,
  params: {
    businessId: string;
    invoiceId: string;
    invoiceNo: string;
    invoiceDate: string;
    totalAmount: number;
    taxAmount: number;
    paidAmount: number;
    balanceDue: number;
    totalCogs: number;
    paymentMethod?: string;
    paymentAccountId?: string | null;
    userId: string;
    userName: string;
    userRole?: string;
  }
) {
  const totalP = toPaise(params.totalAmount);
  if (totalP <= 0) return;

  const taxP = Math.min(totalP, Math.max(0, toPaise(params.taxAmount)));
  const revenueP = totalP - taxP;
  const paidP = Math.min(totalP, Math.max(0, toPaise(params.paidAmount)));
  const dueP = totalP - paidP;

  const lines: VoucherLineInput[] = [];
  if (paidP > 0) {
    const acc = resolvePaymentAccountLedger(
      db,
      params.businessId,
      params.paymentMethod,
      params.paymentAccountId
    );
    lines.push({
      ledgerId: acc.ledgerId,
      debit: fromPaise(paidP),
      narration: `Receipt on ${params.invoiceNo} (${acc.accountName})`,
    });
  }
  if (dueP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "accounts_receivable"),
      debit: fromPaise(dueP),
      narration: `Receivable on ${params.invoiceNo}`,
    });
  }
  if (revenueP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "sales_revenue"),
      credit: fromPaise(revenueP),
      narration: `Sales revenue ${params.invoiceNo}`,
    });
  }
  if (taxP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "output_gst"),
      credit: fromPaise(taxP),
      narration: `Output GST on ${params.invoiceNo}`,
    });
  }

  postVoucher(db, {
    businessId: params.businessId,
    voucherType: "sales",
    voucherDate: params.invoiceDate,
    lines,
    narration: `Sales Invoice ${params.invoiceNo}`,
    referenceNo: params.invoiceNo,
    sourceType: "sales_invoice",
    sourceId: params.invoiceId,
    status: "posted",
    idempotencyKey: `acc:sale:${params.invoiceId}`,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole || "owner",
  });

  const cogsP = toPaise(Math.max(0, params.totalCogs));
  if (cogsP > 0) {
    postVoucher(db, {
      businessId: params.businessId,
      voucherType: "journal",
      voucherDate: params.invoiceDate,
      lines: [
        {
          ledgerId: getSystemLedgerId(db, params.businessId, "cogs"),
          debit: fromPaise(cogsP),
          narration: `COGS for ${params.invoiceNo}`,
        },
        {
          ledgerId: getSystemLedgerId(db, params.businessId, "inventory_asset"),
          credit: fromPaise(cogsP),
          narration: `Inventory issued for ${params.invoiceNo}`,
        },
      ],
      narration: `COGS & Inventory reduction for ${params.invoiceNo}`,
      referenceNo: params.invoiceNo,
      sourceType: "sales_invoice_cogs",
      sourceId: params.invoiceId,
      status: "posted",
      idempotencyKey: `acc:sale_cogs:${params.invoiceId}`,
      userId: params.userId,
      userName: params.userName,
      userRole: params.userRole || "owner",
    });
  }
}

export function postPurchaseAccounting(
  db: DatabaseSync,
  params: {
    businessId: string;
    purchaseId: string;
    billNo: string;
    billDate: string;
    totalAmount: number;
    taxAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentMethod?: string;
    paymentAccountId?: string | null;
    userId: string;
    userName: string;
    userRole?: string;
  }
) {
  const totalP = toPaise(params.totalAmount);
  if (totalP <= 0) return;

  const taxP = Math.min(totalP, Math.max(0, toPaise(params.taxAmount)));
  const invP = totalP - taxP;
  const paidP = Math.min(totalP, Math.max(0, toPaise(params.amountPaid)));
  const dueP = totalP - paidP;

  const lines: VoucherLineInput[] = [];
  if (invP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "inventory_asset"),
      debit: fromPaise(invP),
      narration: `Inventory purchased ${params.billNo}`,
    });
  }
  if (taxP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "input_gst"),
      debit: fromPaise(taxP),
      narration: `Input GST on ${params.billNo}`,
    });
  }
  if (paidP > 0) {
    const acc = resolvePaymentAccountLedger(
      db,
      params.businessId,
      params.paymentMethod,
      params.paymentAccountId
    );
    if (params.paymentAccountId && toPaise(acc.currentBalance) < paidP) {
      throw new Error(
        `Insufficient balance in ${acc.accountName} (Available: ₹${acc.currentBalance.toLocaleString("en-IN")}, Required: ₹${fromPaise(paidP).toLocaleString("en-IN")}).`
      );
    }
    lines.push({
      ledgerId: acc.ledgerId,
      credit: fromPaise(paidP),
      narration: `Paid via ${acc.accountName} for ${params.billNo}`,
    });
  }
  if (dueP > 0) {
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "accounts_payable"),
      credit: fromPaise(dueP),
      narration: `Payable on ${params.billNo}`,
    });
  }

  postVoucher(db, {
    businessId: params.businessId,
    voucherType: "purchase",
    voucherDate: params.billDate,
    lines,
    narration: `Purchase Bill ${params.billNo}`,
    referenceNo: params.billNo,
    sourceType: "purchase_invoice",
    sourceId: params.purchaseId,
    status: "posted",
    idempotencyKey: `acc:pur:${params.purchaseId}`,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole || "owner",
  });
}

export function postInventoryAssetDelta(
  db: DatabaseSync,
  params: {
    businessId: string;
    sourceType: "opening_stock" | "stock_adjustment";
    sourceId: string;
    referenceNo: string;
    qtyDelta: number;
    costPrice: number;
    date?: string;
    userId: string;
    userName: string;
    narration: string;
  }
) {
  const valueP = toPaise(Math.abs(params.qtyDelta) * Math.max(0, params.costPrice));
  if (valueP <= 0) return;

  const amount = fromPaise(valueP);
  const invLedger = getSystemLedgerId(db, params.businessId, "inventory_asset");
  const counterLedger =
    params.qtyDelta > 0
      ? getSystemLedgerId(db, params.businessId, "owners_capital")
      : getSystemLedgerId(db, params.businessId, "cogs");

  const lines: VoucherLineInput[] =
    params.qtyDelta > 0
      ? [
          { ledgerId: invLedger, debit: amount, narration: params.narration },
          { ledgerId: counterLedger, credit: amount, narration: params.narration },
        ]
      : [
          { ledgerId: counterLedger, debit: amount, narration: params.narration },
          { ledgerId: invLedger, credit: amount, narration: params.narration },
        ];

  postVoucher(db, {
    businessId: params.businessId,
    voucherType: "journal",
    voucherDate: params.date || new Date().toISOString().slice(0, 10),
    lines,
    narration: params.narration,
    referenceNo: params.referenceNo,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    status: "posted",
    idempotencyKey: `acc:inv:${params.sourceId}`,
    userId: params.userId,
    userName: params.userName,
    userRole: "owner",
  });
}

export function postPaymentReceiptVoucher(
  db: DatabaseSync,
  params: {
    businessId: string;
    kind: "receipt" | "payment";
    sourceType: string;
    sourceId: string;
    referenceNo: string;
    amount: number;
    date?: string;
    paymentMethod?: string;
    paymentAccountId?: string | null;
    userId: string;
    userName: string;
    narration: string;
  }
) {
  const amtP = toPaise(params.amount);
  if (amtP <= 0) return;
  const amt = fromPaise(amtP);

  const acc = resolvePaymentAccountLedger(
    db,
    params.businessId,
    params.paymentMethod,
    params.paymentAccountId
  );

  if (
    params.kind === "payment" &&
    params.paymentAccountId &&
    toPaise(acc.currentBalance) < amtP
  ) {
    throw new Error(
      `Insufficient balance in ${acc.accountName} (Available: ₹${acc.currentBalance.toLocaleString("en-IN")}, Required: ₹${amt.toLocaleString("en-IN")}).`
    );
  }

  const partyLedger =
    params.kind === "receipt"
      ? getSystemLedgerId(db, params.businessId, "accounts_receivable")
      : getSystemLedgerId(db, params.businessId, "accounts_payable");

  const lines: VoucherLineInput[] =
    params.kind === "receipt"
      ? [
          { ledgerId: acc.ledgerId, debit: amt, narration: params.narration },
          { ledgerId: partyLedger, credit: amt, narration: params.narration },
        ]
      : [
          { ledgerId: partyLedger, debit: amt, narration: params.narration },
          { ledgerId: acc.ledgerId, credit: amt, narration: params.narration },
        ];

  postVoucher(db, {
    businessId: params.businessId,
    voucherType: params.kind,
    voucherDate: params.date || new Date().toISOString().slice(0, 10),
    lines,
    narration: params.narration,
    referenceNo: params.referenceNo,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    status: "posted",
    idempotencyKey: `acc:${params.sourceType}:${params.sourceId}`,
    userId: params.userId,
    userName: params.userName,
    userRole: "owner",
  });
}

export function postReturnAccounting(
  db: DatabaseSync,
  params: {
    businessId: string;
    kind: "sales_return" | "purchase_return";
    returnId: string;
    returnNo: string;
    returnDate: string;
    totalReturn: number;
    taxReturn: number;
    cogsReturn?: number;
    userId: string;
    userName: string;
  }
) {
  const totalP = toPaise(params.totalReturn);
  if (totalP <= 0) return;
  const taxP = Math.min(totalP, Math.max(0, toPaise(params.taxReturn)));
  const exTaxP = totalP - taxP;

  if (params.kind === "sales_return") {
    const lines: VoucherLineInput[] = [];
    if (exTaxP > 0) {
      lines.push({
        ledgerId: getSystemLedgerId(db, params.businessId, "sales_revenue"),
        debit: fromPaise(exTaxP),
        narration: `Sales Return ${params.returnNo}`,
      });
    }
    if (taxP > 0) {
      lines.push({
        ledgerId: getSystemLedgerId(db, params.businessId, "output_gst"),
        debit: fromPaise(taxP),
        narration: `Output GST reversal ${params.returnNo}`,
      });
    }
    lines.push({
      ledgerId: getSystemLedgerId(db, params.businessId, "accounts_receivable"),
      credit: fromPaise(totalP),
      narration: `Customer credit ${params.returnNo}`,
    });

    postVoucher(db, {
      businessId: params.businessId,
      voucherType: "credit_note",
      voucherDate: params.returnDate,
      lines,
      narration: `Sales Return ${params.returnNo}`,
      referenceNo: params.returnNo,
      sourceType: "sales_return",
      sourceId: params.returnId,
      status: "posted",
      idempotencyKey: `acc:sret:${params.returnId}`,
      userId: params.userId,
      userName: params.userName,
      userRole: "owner",
    });

    const cogsP = toPaise(Math.max(0, params.cogsReturn ?? 0));
    if (cogsP > 0) {
      postVoucher(db, {
        businessId: params.businessId,
        voucherType: "journal",
        voucherDate: params.returnDate,
        lines: [
          {
            ledgerId: getSystemLedgerId(db, params.businessId, "inventory_asset"),
            debit: fromPaise(cogsP),
            narration: `Inventory returned ${params.returnNo}`,
          },
          {
            ledgerId: getSystemLedgerId(db, params.businessId, "cogs"),
            credit: fromPaise(cogsP),
            narration: `COGS reversal ${params.returnNo}`,
          },
        ],
        narration: `Inventory restock for ${params.returnNo}`,
        referenceNo: params.returnNo,
        sourceType: "sales_return_cogs",
        sourceId: params.returnId,
        status: "posted",
        idempotencyKey: `acc:sret_cogs:${params.returnId}`,
        userId: params.userId,
        userName: params.userName,
        userRole: "owner",
      });
    }
  } else {
    const lines: VoucherLineInput[] = [
      {
        ledgerId: getSystemLedgerId(db, params.businessId, "accounts_payable"),
        debit: fromPaise(totalP),
        narration: `Supplier debit ${params.returnNo}`,
      },
    ];
    if (exTaxP > 0) {
      lines.push({
        ledgerId: getSystemLedgerId(db, params.businessId, "inventory_asset"),
        credit: fromPaise(exTaxP),
        narration: `Inventory returned ${params.returnNo}`,
      });
    }
    if (taxP > 0) {
      lines.push({
        ledgerId: getSystemLedgerId(db, params.businessId, "input_gst"),
        credit: fromPaise(taxP),
        narration: `Input GST reversal ${params.returnNo}`,
      });
    }

    postVoucher(db, {
      businessId: params.businessId,
      voucherType: "debit_note",
      voucherDate: params.returnDate,
      lines,
      narration: `Purchase Return ${params.returnNo}`,
      referenceNo: params.returnNo,
      sourceType: "purchase_return",
      sourceId: params.returnId,
      status: "posted",
      idempotencyKey: `acc:pret:${params.returnId}`,
      userId: params.userId,
      userName: params.userName,
      userRole: "owner",
    });
  }
}

export function reverseLinkedVouchers(
  db: DatabaseSync,
  params: {
    businessId: string;
    sourceTypes: string[];
    sourceId: string;
    reason: string;
    userId: string;
    userName: string;
    userRole?: string;
  }
) {
  if (params.sourceTypes.length === 0) return;
  const placeholders = params.sourceTypes.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT id FROM accounting_vouchers
       WHERE business_id = ? AND status = 'posted'
         AND source_type IN (${placeholders}) AND source_id = ?`
    )
    .all(params.businessId, ...params.sourceTypes, params.sourceId) as Array<{
    id: string;
  }>;

  for (const r of rows) {
    reverseVoucher(db, {
      businessId: params.businessId,
      voucherId: r.id,
      reason: params.reason,
      userId: params.userId,
      userName: params.userName,
      userRole: params.userRole || "owner",
    });
  }
}
