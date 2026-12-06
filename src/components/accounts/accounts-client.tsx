"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Building,
  ChevronDown,
  ChevronRight,
  Download,
  IndianRupee,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { TransactionDetailsModal } from "@/components/transactions/transaction-details-modal";
import { notifyDataChanged, useLiveSync } from "@/components/app/live-sync-provider";
import { computeLiveAccountsDashboard } from "@/lib/live-calc";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";

type AccountsTab =
  | "overview"
  | "day_book"
  | "coa"
  | "ledgers"
  | "cash_bank"
  | "income_expenses"
  | "vouchers"
  | "cost_centres"
  | "reports";

const TABS: Array<{ key: AccountsTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "day_book", label: "Day Book" },
  { key: "coa", label: "Chart of Accounts" },
  { key: "ledgers", label: "Ledgers" },
  { key: "cash_bank", label: "Cash & Bank" },
  { key: "income_expenses", label: "Income & Expenses" },
  { key: "vouchers", label: "Vouchers" },
  { key: "cost_centres", label: "Cost Centres" },
  { key: "reports", label: "Financial Reports" },
];

function fmtInr(v: unknown): string {
  const n = Number(v || 0);
  const abs = Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}₹${abs}`;
}

export function AccountsClient({
  businessName,
  initialDashboard,
  initialGroups,
  initialLedgers,
  canManageMasters,
  canCreateVoucher,
  canReverseVoucher,
  canViewReports,
}: {
  businessName: string;
  initialDashboard: {
    kpis: Record<string, number>;
    cashBankAccounts: Array<Record<string, unknown>>;
    recentVouchers: Array<Record<string, unknown>>;
  };
  initialGroups: Array<Record<string, unknown>>;
  initialLedgers: Array<Record<string, unknown>>;
  canManageMasters: boolean;
  canCreateVoucher: boolean;
  canReverseVoucher: boolean;
  canViewReports: boolean;
}) {
  const { showToast } = useToast();
  const { syncData, syncing, triggerSync } = useLiveSync();
  const [tab, setTab] = useState<AccountsTab>("overview");
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [groups, setGroups] = useState(initialGroups);
  const [ledgers, setLedgers] = useState(initialLedgers);
  const [vouchers, setVouchers] = useState(initialDashboard.recentVouchers);
  const [expenses, setExpenses] = useState<Array<Record<string, unknown>>>([]);
  const [costCentres, setCostCentres] = useState<Array<Record<string, unknown>>>([]);
  const [dayBook, setDayBook] = useState<{
    openingBalance: number;
    closingBalance: number;
    totalDebit: number;
    totalCredit: number;
    isBalanced: boolean;
    vouchers: Array<{
      id: string;
      voucherNo: string;
      voucherType: string;
      voucherDate: string;
      totalAmount: number;
      totalDebit: number;
      totalCredit: number;
      isBalanced: boolean;
      narration: string;
      sourceCategory: string;
      targetDetailId: string;
      status: string;
      debitLedgersSummary: string;
      creditLedgersSummary: string;
      entries: Array<{
        id: string;
        ledgerName: string;
        ledgerCode: string;
        debit: number;
        credit: number;
      }>;
    }>;
    totalCount: number;
  } | null>(null);
  const [dayBookStart, setDayBookStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [dayBookEnd, setDayBookEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [dayBookType, setDayBookType] = useState("all");
  const [dayBookSearch, setDayBookSearch] = useState("");
  const [expandedVouchers, setExpandedVouchers] = useState<Record<string, boolean>>({});
  const [txDetailTarget, setTxDetailTarget] = useState<{ id: string; category: string } | null>(
    null
  );

  useEffect(() => {
    if (!syncData) return;
    const liveDash = computeLiveAccountsDashboard(syncData);
    setDashboard(liveDash);
    if (syncData.accounts) {
      setGroups(syncData.accounts.groups);
      setLedgers(syncData.accounts.ledgers);
      setVouchers(syncData.accounts.dashboard.recentVouchers);
      setExpenses(syncData.accounts.expenses);
      setCostCentres(syncData.accounts.costCentres);
    }
  }, [syncData]);
  const [recons, setRecons] = useState<Array<Record<string, unknown>>>([]);
  const [reports, setReports] = useState<{
    trialBalance: { rows: Array<Record<string, unknown>>; totalClosingDebit: number; totalClosingCredit: number; isBalanced: boolean };
    profitAndLoss: Record<string, unknown>;
    balanceSheet: {
      totalAssets: number;
      totalLiabilities: number;
      retainedEarnings: number;
      totalEquity: number;
      totalLiabilitiesAndEquity: number;
      isBalanced: boolean;
      assets: Array<Record<string, unknown>>;
      liabilities: Array<Record<string, unknown>>;
      capital: Array<Record<string, unknown>>;
    };
    cashFlow: Record<string, number>;
  } | null>(null);

  // Modals
  const [ledgerModal, setLedgerModal] = useState(false);
  const [newLedger, setNewLedger] = useState({
    name: "",
    code: "",
    groupId: String(initialGroups[0]?.id || ""),
    openingBalance: "0",
  });

  const [groupModal, setGroupModal] = useState(false);
  const [newGroup, setNewGroup] = useState({
    name: "",
    code: "",
    primaryGroup: "expenses",
    nature: "debit",
  });

  const [bankModal, setBankModal] = useState(false);
  const [newBank, setNewBank] = useState({
    accountKind: "bank" as "cash" | "bank",
    accountName: "",
    bankName: "",
    accountNumber: "",
    ifsc: "",
    openingBalance: "0",
  });

  const [voucherModal, setVoucherModal] = useState(false);
  const [vForm, setVForm] = useState({
    voucherType: "payment",
    voucherDate: new Date().toISOString().slice(0, 10),
    debitLedgerId: String(initialLedgers[0]?.id || ""),
    creditLedgerId: String(initialLedgers[1]?.id || initialLedgers[0]?.id || ""),
    amount: "",
    narration: "",
  });

  const [ieModal, setIeModal] = useState<"income" | "expense" | null>(null);
  const [ieForm, setIeForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: "Rent",
    accountLedgerId: String(
      initialDashboard.cashBankAccounts[0]?.ledger_id || initialLedgers[0]?.id || ""
    ),
    amount: "",
    description: "",
  });

  const [statement, setStatement] = useState<{
    ledger: Record<string, unknown>;
    totalDebit: number;
    totalCredit: number;
    closingBalance: number;
    closingSide: string;
    entries: Array<Record<string, unknown>>;
  } | null>(null);

  const [ccForm, setCcForm] = useState({ name: "", code: "", category: "Department" });

  async function refreshTab(nextTab = tab) {
    const dRes = await fetch("/api/accounts?mode=dashboard");
    if (dRes.ok) {
      const d = await dRes.json();
      setDashboard(d.dashboard);
      setVouchers(d.dashboard.recentVouchers);
    }
    if (nextTab === "coa") {
      const r = await fetch("/api/accounts/groups");
      if (r.ok) setGroups((await r.json()).items);
    }
    if (nextTab === "ledgers") {
      const r = await fetch("/api/accounts/ledgers");
      if (r.ok) setLedgers((await r.json()).items);
    }
    if (nextTab === "cash_bank") {
      const r = await fetch("/api/accounts/cash-bank");
      if (r.ok) {
        const d = await r.json();
        setRecons(d.reconciliations || []);
      }
    }
    if (nextTab === "income_expenses" || nextTab === "cost_centres") {
      const r = await fetch("/api/accounts?mode=income_expenses");
      if (r.ok) {
        const d = await r.json();
        setExpenses(d.expenses || []);
        setCostCentres(d.costCentres || []);
      }
    }
    if (nextTab === "vouchers") {
      const r = await fetch("/api/accounts/vouchers");
      if (r.ok) setVouchers((await r.json()).items);
    }
    if (nextTab === "day_book") {
      const params = new URLSearchParams({
        mode: "day_book",
        start: dayBookStart,
        end: dayBookEnd,
        voucherType: dayBookType,
        search: dayBookSearch,
      });
      const r = await fetch(`/api/accounts?${params.toString()}`, { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        setDayBook(d.dayBook || null);
      }
    }
    if (nextTab === "reports" && canViewReports) {
      const r = await fetch("/api/accounts?mode=reports");
      if (r.ok) setReports(await r.json());
    }
    notifyDataChanged("accounts_refresh");
  }

  async function createNewLedger() {
    const res = await fetch("/api/accounts/ledgers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newLedger,
        openingBalance: Number(newLedger.openingBalance || 0),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to create ledger", "error");
      return;
    }
    setLedgers(d.items);
    setLedgerModal(false);
    setNewLedger({ ...newLedger, name: "", code: "", openingBalance: "0" });
    showToast("Ledger created.", "success");
    void refreshTab();
  }

  async function createNewGroup() {
    const res = await fetch("/api/accounts/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newGroup),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to create group", "error");
      return;
    }
    setGroups(d.items);
    setGroupModal(false);
    showToast("Account group created.", "success");
  }

  async function createNewBank() {
    const res = await fetch("/api/accounts/cash-bank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newBank,
        openingBalance: Number(newBank.openingBalance || 0),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to create account", "error");
      return;
    }
    setBankModal(false);
    showToast("Cash/Bank account created.", "success");
    void refreshTab();
  }

  async function submitVoucher() {
    const amt = Number(vForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast("Enter a valid voucher amount.", "error");
      return;
    }
    const res = await fetch("/api/accounts/vouchers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        voucherType: vForm.voucherType,
        voucherDate: vForm.voucherDate,
        narration: vForm.narration,
        lines: [
          { ledgerId: vForm.debitLedgerId, debit: amt },
          { ledgerId: vForm.creditLedgerId, credit: amt },
        ],
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to post voucher", "error");
      return;
    }
    setVoucherModal(false);
    setVForm({ ...vForm, amount: "", narration: "" });
    showToast(`Voucher ${d.voucher.voucher_no} posted.`, "success");
    void refreshTab();
  }

  async function submitIncomeOrExpense() {
    if (!ieModal) return;
    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        ieModal === "income"
          ? {
              action: "record_income",
              incomeDate: ieForm.date,
              category: ieForm.category,
              receiveLedgerId: ieForm.accountLedgerId,
              amount: Number(ieForm.amount),
              description: ieForm.description,
            }
          : {
              action: "record_expense",
              expenseDate: ieForm.date,
              category: ieForm.category,
              paymentLedgerId: ieForm.accountLedgerId,
              amount: Number(ieForm.amount),
              description: ieForm.description,
            }
      ),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to record entry", "error");
      return;
    }
    setIeModal(null);
    setIeForm({ ...ieForm, amount: "", description: "" });
    showToast(`${ieModal === "income" ? "Income" : "Expense"} recorded & posted.`, "success");
    void refreshTab();
  }

  async function handleReverseVoucher(voucherId: string) {
    const res = await fetch("/api/accounts/vouchers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voucherId, reason: "Authorized reversal" }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Reversal failed", "error");
      return;
    }
    showToast("Voucher reversed cleanly.", "success");
    void refreshTab();
  }

  async function openLedgerStatement(ledgerId: string) {
    const res = await fetch(`/api/accounts/ledgers?ledgerId=${encodeURIComponent(ledgerId)}`);
    if (!res.ok) return;
    const d = await res.json();
    setStatement(d.statement);
  }

  const ledgerOptions = ledgers.map((l) => ({
    value: String(l.id),
    label: `${String(l.name)} (${String(l.code)})`,
  }));

  const kpis = dashboard.kpis;

  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeading
          title="Accounts"
          subtitle={`${businessName} • Manage your business finances, accounts, transactions and financial performance.`}
          actions={
            <div className="flex flex-wrap gap-2">
              <CustomButton
                size="sm"
                variant="secondary"
                onClick={() => void triggerSync()}
                disabled={syncing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Live Sync"}
              </CustomButton>
              {canCreateVoucher && (
                <>
                  <CustomButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setIeForm({ ...ieForm, category: "Service Income" });
                    setIeModal("income");
                  }}
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  Add Income
                </CustomButton>
                <CustomButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setIeForm({ ...ieForm, category: "Rent" });
                    setIeModal("expense");
                  }}
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Add Expense
                </CustomButton>
                <CustomButton size="sm" onClick={() => setVoucherModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New Voucher
                </CustomButton>
              </>
              )}
            </div>
          }
        />

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#EAECF0] bg-white p-2">
          {TABS.filter((t) => t.key !== "reports" || canViewReports).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                void refreshTab(t.key);
              }}
              className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                tab === t.key
                  ? "bg-[#172033] text-white"
                  : "text-[#667085] hover:bg-[#F7F8FA] hover:text-[#172033]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "overview" ? (
          <div className="space-y-5">
            {/* 8 Account Overview Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Total Cash Balance"
                value={fmtInr(kpis.totalCashBalance)}
                tone="green"
                icon={<Wallet className="h-5 w-5" />}
                details={{
                  source: "Posted double-entry Cash-in-Hand ledger entries",
                  rows: dashboard.cashBankAccounts
                    .filter((a) => a.account_kind === "cash")
                    .map((a) => ({ label: String(a.account_name), value: fmtInr(a.current_balance) })),
                }}
              />
              <StatCard
                title="Total Bank Balance"
                value={fmtInr(kpis.totalBankBalance)}
                tone="blue"
                icon={<Landmark className="h-5 w-5" />}
                details={{
                  source: "Posted double-entry Bank Account ledger entries",
                  rows: dashboard.cashBankAccounts
                    .filter((a) => a.account_kind === "bank")
                    .map((a) => ({ label: String(a.account_name), value: fmtInr(a.current_balance) })),
                }}
              />
              <StatCard
                title="Total Receivables"
                value={fmtInr(kpis.totalReceivables)}
                tone="purple"
                icon={<ArrowDownLeft className="h-5 w-5" />}
                details={{
                  source: "Customer outstanding balances from credit sales & receipts",
                  formula: "SUM(customer.balance > 0)",
                }}
              />
              <StatCard
                title="Total Payables"
                value={fmtInr(kpis.totalPayables)}
                tone="orange"
                icon={<ArrowUpRight className="h-5 w-5" />}
                details={{
                  source: "Supplier outstanding balances from purchases & payments",
                  formula: "SUM(supplier.balance > 0)",
                }}
              />
              <StatCard
                title="Total Income"
                value={fmtInr(kpis.totalIncome)}
                tone="green"
                icon={<TrendingUp className="h-5 w-5" />}
                details={{
                  source: "Posted Sales Revenue & Indirect Income ledgers",
                  formula: "Sales Revenue + Operating/Other Income",
                }}
              />
              <StatCard
                title="Total Expenses"
                value={fmtInr(kpis.totalExpenses)}
                tone="red"
                icon={<IndianRupee className="h-5 w-5" />}
                details={{
                  source: "Posted COGS, Purchases & Operating Expense ledgers",
                  formula: "COGS/Purchases + Operating Expenses",
                }}
              />
              <StatCard
                title="Net Profit"
                value={fmtInr(kpis.netProfit)}
                tone="purple"
                icon={<BookOpen className="h-5 w-5" />}
                details={{
                  source: "Profit & Loss Statement (posted accounting entries)",
                  formula: "Total Income - Total Expenses",
                  rows: [
                    { label: "Total Income", value: fmtInr(kpis.totalIncome) },
                    { label: "Less: Total Expenses", value: fmtInr(kpis.totalExpenses) },
                    { label: "Net Profit", value: fmtInr(kpis.netProfit) },
                  ],
                }}
              />
              <StatCard
                title="Total Assets"
                value={fmtInr(kpis.totalAssets)}
                tone="blue"
                icon={<Building className="h-5 w-5" />}
                details={{
                  source: "Balance Sheet Assets Group (Cash + Bank + Debtors + Inventory + Fixed Assets)",
                  rows: [
                    { label: "Cash Balance", value: fmtInr(kpis.totalCashBalance) },
                    { label: "Bank Balance", value: fmtInr(kpis.totalBankBalance) },
                    { label: "Total Assets", value: fmtInr(kpis.totalAssets) },
                  ],
                }}
              />
            </div>

            {/* Cash & Bank Balances + Quick Actions */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-[#172033]">
                    Cash & Bank Account Balances
                  </h3>
                  {canManageMasters ? (
                    <CustomButton size="sm" variant="secondary" onClick={() => setBankModal(true)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Account
                    </CustomButton>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {dashboard.cashBankAccounts.map((a) => (
                    <div key={String(a.id)} className="rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#172033]">
                          {String(a.account_name)}
                        </span>
                        <CustomBadge tone={a.account_kind === "cash" ? "green" : "blue"}>
                          {String(a.account_kind)}
                        </CustomBadge>
                      </div>
                      <p className="mt-1 text-[18px] font-bold text-[#172033]">
                        {fmtInr(a.current_balance)}
                      </p>
                      {a.account_number_masked ? (
                        <p className="mt-0.5 font-mono text-[11px] text-[#667085]">
                          {String(a.bank_name || "")} • {String(a.account_number_masked)}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
                <h3 className="mb-3 text-[15px] font-semibold text-[#172033]">
                  Quick Accounting Actions
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <CustomButton size="sm" variant="secondary" onClick={() => { setVForm({ ...vForm, voucherType: "receipt" }); setVoucherModal(true); }}>
                    Receipt
                  </CustomButton>
                  <CustomButton size="sm" variant="secondary" onClick={() => { setVForm({ ...vForm, voucherType: "payment" }); setVoucherModal(true); }}>
                    Payment
                  </CustomButton>
                  <CustomButton size="sm" variant="secondary" onClick={() => { setVForm({ ...vForm, voucherType: "contra" }); setVoucherModal(true); }}>
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Transfer
                  </CustomButton>
                  <CustomButton size="sm" variant="secondary" onClick={() => { setVForm({ ...vForm, voucherType: "journal" }); setVoucherModal(true); }}>
                    Journal
                  </CustomButton>
                  {canManageMasters ? (
                    <>
                      <CustomButton size="sm" variant="secondary" onClick={() => setLedgerModal(true)}>
                        Create Ledger
                      </CustomButton>
                      <CustomButton size="sm" variant="secondary" onClick={() => setBankModal(true)}>
                        Add Bank
                      </CustomButton>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Recent Vouchers */}
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-[#172033]">
                Recent Accounting Vouchers
              </h3>
              {vouchers.length === 0 ? (
                <EmptyState
                  title="No vouchers posted yet"
                  description="Record an income, expense, payment, receipt, or contra transfer to see double-entry transactions here."
                />
              ) : (
                <CustomTable headers={["Date", "Voucher No", "Type", "Narration", "Amount", "Status", "Action"]}>
                  {vouchers.map((v) => (
                    <tr key={String(v.id)}>
                      <td className="px-4 py-3 text-[12px] text-[#667085]">{String(v.voucher_date)}</td>
                      <td className="px-4 py-3 font-mono text-[12px] font-semibold">{String(v.voucher_no)}</td>
                      <td className="px-4 py-3 uppercase text-[12px]">{String(v.voucher_type)}</td>
                      <td className="px-4 py-3 text-[13px] text-[#475467]">{String(v.narration || "—")}</td>
                      <td className="px-4 py-3 font-semibold">{fmtInr(v.total_amount)}</td>
                      <td className="px-4 py-3">
                        <CustomBadge tone={v.status === "posted" ? "green" : v.status === "reversed" ? "red" : "neutral"}>
                          {String(v.status)}
                        </CustomBadge>
                      </td>
                      <td className="px-4 py-3">
                        {canReverseVoucher && v.status === "posted" ? (
                          <button
                            type="button"
                            onClick={() => void handleReverseVoucher(String(v.id))}
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B42318] hover:underline"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reverse
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </CustomTable>
              )}
            </div>
          </div>
        ) : null}

        {tab === "day_book" ? (
          <div className="space-y-4">
            {/* Day Book Filters */}
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">From</label>
                  <input
                    type="date"
                    value={dayBookStart}
                    onChange={(e) => setDayBookStart(e.target.value)}
                    className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">To</label>
                  <input
                    type="date"
                    value={dayBookEnd}
                    onChange={(e) => setDayBookEnd(e.target.value)}
                    className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Voucher Type</label>
                  <select
                    value={dayBookType}
                    onChange={(e) => setDayBookType(e.target.value)}
                    className="h-9 rounded-xl border border-[#EAECF0] px-3 text-xs bg-white"
                  >
                    <option value="all">All Types</option>
                    <option value="sales">Sales</option>
                    <option value="purchase">Purchase</option>
                    <option value="receipt">Receipt</option>
                    <option value="payment">Payment</option>
                    <option value="contra">Contra</option>
                    <option value="journal">Journal</option>
                    <option value="debit_note">Debit Note</option>
                    <option value="credit_note">Credit Note</option>
                  </select>
                </div>
                <div className="relative">
                  <label className="block text-[11px] font-semibold text-[#667085] mb-1">Search</label>
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={dayBookSearch}
                      onChange={(e) => setDayBookSearch(e.target.value)}
                      placeholder="Voucher, ledger, narration..."
                      className="h-9 rounded-xl border border-[#EAECF0] pl-8 pr-3 text-xs w-56"
                    />
                  </div>
                </div>
                <CustomButton size="sm" onClick={() => void refreshTab("day_book")}>
                  Apply Filter
                </CustomButton>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <CustomButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!dayBook?.vouchers?.length) return;
                    const rows = [
                      ["Date", "Voucher No", "Type", "Narration", "Debit", "Credit"],
                      ...dayBook.vouchers.map((v) => [
                        v.voucherDate,
                        v.voucherNo,
                        v.voucherType,
                        `"${(v.narration || "").replace(/"/g, '""')}"`,
                        String(v.totalDebit),
                        String(v.totalCredit),
                      ]),
                    ];
                    const csv = rows.map((r) => r.join(",")).join("\n");
                    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `daybook-${dayBookStart}-to-${dayBookEnd}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </CustomButton>
                <CustomButton size="sm" variant="secondary" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print
                </CustomButton>
              </div>
            </div>

            {/* Day Book KPI Strip */}
            {dayBook && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                  <div className="text-[11px] text-[#667085]">Opening Cash/Bank</div>
                  <div className="mt-0.5 text-sm font-bold text-[#172033]">
                    {fmtInr(dayBook.openingBalance)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                  <div className="text-[11px] text-[#667085]">Total Debit</div>
                  <div className="mt-0.5 text-sm font-bold text-emerald-700">
                    {fmtInr(dayBook.totalDebit)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                  <div className="text-[11px] text-[#667085]">Total Credit</div>
                  <div className="mt-0.5 text-sm font-bold text-indigo-700">
                    {fmtInr(dayBook.totalCredit)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-white p-3">
                  <div className="text-[11px] text-[#667085]">Closing Cash/Bank</div>
                  <div className="mt-0.5 text-sm font-bold text-[#172033]">
                    {fmtInr(dayBook.closingBalance)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EAECF0] bg-white p-3 flex flex-col justify-center">
                  <div className="text-[11px] text-[#667085]">Ledger Status</div>
                  <div className="mt-0.5">
                    <CustomBadge tone={dayBook.isBalanced ? "green" : "red"}>
                      {dayBook.isBalanced ? "Balanced (Dr = Cr)" : "Out of Balance"}
                    </CustomBadge>
                  </div>
                </div>
              </div>
            )}

            {/* Day Book Chronological Vouchers */}
            <div className="overflow-hidden rounded-2xl border border-[#EAECF0] bg-white">
              {!dayBook || dayBook.vouchers.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#667085]">
                  No posted accounting vouchers found for the selected Day Book filters.
                </div>
              ) : (
                <div className="divide-y divide-[#EAECF0]">
                  {dayBook.vouchers.map((v) => {
                    const expanded = Boolean(expandedVouchers[v.id]);
                    return (
                      <div key={v.id} className="hover:bg-slate-50/60 transition-colors">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVouchers((prev) => ({ ...prev, [v.id]: !prev[v.id] }))
                              }
                              className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                              aria-label="Toggle journal entries"
                            >
                              {expanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-bold text-[#172033]">
                                  {v.voucherNo}
                                </span>
                                <CustomBadge tone="blue">{v.voucherType.toUpperCase()}</CustomBadge>
                                <span className="text-[#667085]">{v.voucherDate}</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#475467] truncate max-w-xl">
                                {v.narration}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <div className="text-[11px] text-[#667085]">Dr / Cr</div>
                              <div className="font-bold text-[#172033]">
                                {fmtInr(v.totalDebit)}
                              </div>
                            </div>
                            <CustomButton
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setTxDetailTarget({
                                  id: v.targetDetailId,
                                  category: v.sourceCategory,
                                })
                              }
                            >
                              Inspect
                            </CustomButton>
                          </div>
                        </div>

                        {expanded && (
                          <div className="bg-slate-50/80 px-10 pb-3 pt-1">
                            <table className="w-full text-[11px]">
                              <thead>
                                <tr className="text-[#667085] border-b border-slate-200">
                                  <th className="py-1.5 text-left font-semibold">Account Ledger</th>
                                  <th className="py-1.5 text-right font-semibold">Debit</th>
                                  <th className="py-1.5 text-right font-semibold">Credit</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/70">
                                {v.entries.map((e) => (
                                  <tr key={e.id}>
                                    <td className="py-1.5 text-[#172033] font-medium">
                                      {e.ledgerName}{" "}
                                      <span className="text-slate-400">({e.ledgerCode})</span>
                                    </td>
                                    <td className="py-1.5 text-right font-mono">
                                      {e.debit > 0 ? fmtInr(e.debit) : "—"}
                                    </td>
                                    <td className="py-1.5 text-right font-mono">
                                      {e.credit > 0 ? fmtInr(e.credit) : "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === "coa" ? (
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#172033]">
                Chart of Accounts ({groups.length} Groups)
              </h3>
              {canManageMasters ? (
                <CustomButton size="sm" onClick={() => setGroupModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Group
                </CustomButton>
              ) : null}
            </div>
            <CustomTable headers={["Code", "Group Name", "Primary Group", "Nature", "Ledgers", "Status"]}>
              {groups.map((g) => (
                <tr key={String(g.id)}>
                  <td className="px-4 py-3 font-mono text-[12px] font-semibold">{String(g.code)}</td>
                  <td className="px-4 py-3 font-medium text-[#172033]">{String(g.name)}</td>
                  <td className="px-4 py-3 capitalize">{String(g.primary_group)}</td>
                  <td className="px-4 py-3 capitalize">{String(g.nature)}</td>
                  <td className="px-4 py-3">{Number(g.ledger_count ?? 0)}</td>
                  <td className="px-4 py-3">
                    <CustomBadge tone={g.is_active ? "green" : "neutral"}>
                      {g.is_active ? "Active" : "Inactive"}
                    </CustomBadge>
                  </td>
                </tr>
              ))}
            </CustomTable>
          </div>
        ) : null}

        {tab === "ledgers" ? (
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#172033]">
                Ledgers ({ledgers.length})
              </h3>
              {canManageMasters ? (
                <CustomButton size="sm" onClick={() => setLedgerModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Ledger
                </CustomButton>
              ) : null}
            </div>
            <CustomTable headers={["Code", "Ledger Name", "Group", "Debit", "Credit", "Closing Balance", "Statement"]}>
              {ledgers.map((l) => (
                <tr key={String(l.id)}>
                  <td className="px-4 py-3 font-mono text-[12px]">{String(l.code)}</td>
                  <td className="px-4 py-3 font-medium text-[#172033]">{String(l.name)}</td>
                  <td className="px-4 py-3 text-[12px] text-[#667085]">{String(l.group_name)}</td>
                  <td className="px-4 py-3">{fmtInr(l.total_debit)}</td>
                  <td className="px-4 py-3">{fmtInr(l.total_credit)}</td>
                  <td className="px-4 py-3 font-semibold">
                    {fmtInr(l.current_balance)} {l.current_side === "debit" ? "Dr" : "Cr"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void openLedgerStatement(String(l.id))}
                      className="text-[12px] font-semibold text-[#3478F6] hover:underline"
                    >
                      View Statement
                    </button>
                  </td>
                </tr>
              ))}
            </CustomTable>
          </div>
        ) : null}

        {tab === "cash_bank" ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-[#172033]">Cash & Bank Accounts</h3>
                {canManageMasters ? (
                  <CustomButton size="sm" onClick={() => setBankModal(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Cash / Bank Account
                  </CustomButton>
                ) : null}
              </div>
              <CustomTable headers={["Account", "Type", "Bank / IFSC", "Masked A/C", "Current Balance"]}>
                {dashboard.cashBankAccounts.map((a) => (
                  <tr key={String(a.id)}>
                    <td className="px-4 py-3 font-semibold text-[#172033]">{String(a.account_name)}</td>
                    <td className="px-4 py-3 uppercase text-[12px]">{String(a.account_kind)}</td>
                    <td className="px-4 py-3 text-[12px]">{String(a.bank_name || "—")} {a.ifsc ? `(${String(a.ifsc)})` : ""}</td>
                    <td className="px-4 py-3 font-mono text-[12px]">{String(a.account_number_masked || "—")}</td>
                    <td className="px-4 py-3 font-bold">{fmtInr(a.current_balance)}</td>
                  </tr>
                ))}
              </CustomTable>
            </div>
            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <h3 className="mb-3 text-[15px] font-semibold text-[#172033]">Bank Reconciliation History</h3>
              <CustomTable headers={["Account", "Recon Date", "Statement Closing", "Book Closing", "Difference"]}>
                {recons.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">No bank reconciliations recorded yet.</td></tr>
                ) : (
                  recons.map((r) => (
                    <tr key={String(r.id)}>
                      <td className="px-4 py-3 font-medium">{String(r.account_name)}</td>
                      <td className="px-4 py-3 text-[12px]">{String(r.recon_date)}</td>
                      <td className="px-4 py-3">{fmtInr(r.statement_closing)}</td>
                      <td className="px-4 py-3">{fmtInr(r.book_closing)}</td>
                      <td className="px-4 py-3 font-semibold">{fmtInr(r.difference)}</td>
                    </tr>
                  ))
                )}
              </CustomTable>
            </div>
          </div>
        ) : null}

        {tab === "income_expenses" ? (
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#172033]">Expense Register</h3>
              {canCreateVoucher ? (
                <div className="flex gap-2">
                  <CustomButton size="sm" variant="secondary" onClick={() => setIeModal("income")}>+ Income</CustomButton>
                  <CustomButton size="sm" onClick={() => setIeModal("expense")}>+ Expense</CustomButton>
                </div>
              ) : null}
            </div>
            <CustomTable headers={["Date", "Category", "Description", "Voucher", "Amount"]}>
              {expenses.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">No expenses recorded yet.</td></tr>
              ) : (
                expenses.map((e) => (
                  <tr key={String(e.id)}>
                    <td className="px-4 py-3 text-[12px]">{String(e.expense_date)}</td>
                    <td className="px-4 py-3 font-medium">{String(e.category)}</td>
                    <td className="px-4 py-3 text-[13px]">{String(e.title)}</td>
                    <td className="px-4 py-3 font-mono text-[12px]">{String(e.voucher_no || "—")}</td>
                    <td className="px-4 py-3 font-semibold">{fmtInr(e.amount)}</td>
                  </tr>
                ))
              )}
            </CustomTable>
          </div>
        ) : null}

        {tab === "vouchers" ? (
          <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#172033]">Voucher Register</h3>
              {canCreateVoucher ? (
                <CustomButton size="sm" onClick={() => setVoucherModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Voucher
                </CustomButton>
              ) : null}
            </div>
            <CustomTable headers={["Date", "Voucher No", "Type", "Narration", "Amount", "Status", "Action"]}>
              {vouchers.map((v) => (
                <tr key={String(v.id)}>
                  <td className="px-4 py-3 text-[12px]">{String(v.voucher_date)}</td>
                  <td className="px-4 py-3 font-mono text-[12px] font-semibold">{String(v.voucher_no)}</td>
                  <td className="px-4 py-3 uppercase text-[12px]">{String(v.voucher_type)}</td>
                  <td className="px-4 py-3 text-[13px]">{String(v.narration || "—")}</td>
                  <td className="px-4 py-3 font-semibold">{fmtInr(v.total_amount)}</td>
                  <td className="px-4 py-3">
                    <CustomBadge tone={v.status === "posted" ? "green" : "red"}>{String(v.status)}</CustomBadge>
                  </td>
                  <td className="px-4 py-3">
                    {canReverseVoucher && v.status === "posted" ? (
                      <button type="button" onClick={() => void handleReverseVoucher(String(v.id))} className="text-[12px] font-semibold text-[#B42318] hover:underline">
                        Reverse
                      </button>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </CustomTable>
          </div>
        ) : null}

        {tab === "cost_centres" ? (
          <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
            <div className="flex flex-wrap items-center gap-3">
              <input type="text" value={ccForm.name} onChange={(e) => setCcForm({ ...ccForm, name: e.target.value })} placeholder="Cost Centre Name (e.g. Main Store)" className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]" />
              <input type="text" value={ccForm.code} onChange={(e) => setCcForm({ ...ccForm, code: e.target.value })} placeholder="Code (e.g. CC-MAIN)" className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]" />
              {canManageMasters ? (
                <CustomButton size="sm" onClick={async () => {
                  const res = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create_cost_centre", ...ccForm }) });
                  const d = await res.json();
                  if (!res.ok) { showToast(d.error || "Failed", "error"); return; }
                  setCostCentres(d.costCentres);
                  setCcForm({ name: "", code: "", category: "Department" });
                  showToast("Cost centre created.", "success");
                }}>
                  Add Cost Centre
                </CustomButton>
              ) : null}
            </div>
            <CustomTable headers={["Code", "Name", "Category", "Status"]}>
              {costCentres.map((c) => (
                <tr key={String(c.id)}>
                  <td className="px-4 py-3 font-mono text-[12px]">{String(c.code)}</td>
                  <td className="px-4 py-3 font-medium">{String(c.name)}</td>
                  <td className="px-4 py-3">{String(c.category)}</td>
                  <td className="px-4 py-3"><CustomBadge tone="green">Active</CustomBadge></td>
                </tr>
              ))}
            </CustomTable>
          </div>
        ) : null}

        {tab === "reports" && reports ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <p className="text-[12px] text-[#667085]">
                All financial statements are generated from posted double-entry ledger balances.
              </p>
              <CustomButton size="sm" variant="secondary" onClick={() => window.print()}>
                Print / Download Financial Statements PDF
              </CustomButton>
            </div>

            {/* Professional 2-Column T-Format Balance Sheet */}
            <div className="overflow-hidden rounded-2xl border border-[#EAECF0] bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#172033] px-5 py-4 text-white">
                <div>
                  <h3 className="text-[15px] font-bold">Balance Sheet (Statement of Financial Position)</h3>
                  <p className="text-[11px] text-[#CBD5E1]">{businessName} • Assets = Liabilities + Capital &amp; Equity</p>
                </div>
                <CustomBadge tone={reports.balanceSheet.isBalanced ? "green" : "red"}>
                  {reports.balanceSheet.isBalanced ? "Balanced (Assets = L + E)" : "Out of Balance"}
                </CustomBadge>
              </div>

              <div className="grid grid-cols-1 divide-y divide-[#EAECF0] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                {/* Left Column: Liabilities & Equity */}
                <div className="p-5">
                  <h4 className="border-b border-[#EAECF0] pb-2 text-[12px] font-bold uppercase tracking-wider text-[#667085]">
                    Liabilities &amp; Capital (Sources of Funds)
                  </h4>
                  <div className="mt-3 space-y-2 text-[13px]">
                    {reports.balanceSheet.capital.map((c) => {
                      const net = Number(c.closingCredit || 0) - Number(c.closingDebit || 0);
                      if (net === 0) return null;
                      return (
                        <div key={String(c.ledgerId)} className="flex justify-between">
                          <span className="text-[#475467]">{String(c.name)}</span>
                          <span className="font-medium text-[#172033]">{fmtInr(net)}</span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between">
                      <span className="text-[#475467]">Retained Earnings (Net Profit)</span>
                      <span className="font-medium text-[#172033]">
                        {fmtInr(reports.balanceSheet.retainedEarnings)}
                      </span>
                    </div>
                    {reports.balanceSheet.liabilities.map((l) => {
                      const net = Number(l.closingCredit || 0) - Number(l.closingDebit || 0);
                      if (net === 0) return null;
                      return (
                        <div key={String(l.ledgerId)} className="flex justify-between">
                          <span className="text-[#475467]">{String(l.name)}</span>
                          <span className="font-medium text-[#172033]">{fmtInr(net)}</span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between border-t border-[#D0D5DD] pt-2.5 text-[14px] font-extrabold text-[#172033]">
                      <span>Total Liabilities &amp; Equity</span>
                      <span>{fmtInr(reports.balanceSheet.totalLiabilitiesAndEquity)}</span>
                    </div>
                  </div>
                </div>

                {/* Right Column: Assets */}
                <div className="p-5">
                  <h4 className="border-b border-[#EAECF0] pb-2 text-[12px] font-bold uppercase tracking-wider text-[#667085]">
                    Assets (Application of Funds)
                  </h4>
                  <div className="mt-3 space-y-2 text-[13px]">
                    {reports.balanceSheet.assets.map((a) => {
                      const net = Number(a.closingDebit || 0) - Number(a.closingCredit || 0);
                      if (net === 0) return null;
                      return (
                        <div key={String(a.ledgerId)} className="flex justify-between">
                          <span className="text-[#475467]">{String(a.name)}</span>
                          <span className="font-medium text-[#172033]">{fmtInr(net)}</span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between border-t border-[#D0D5DD] pt-2.5 text-[14px] font-extrabold text-[#172033]">
                      <span>Total Assets</span>
                      <span>{fmtInr(reports.balanceSheet.totalAssets)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
                <h3 className="text-[15px] font-semibold text-[#172033]">Profit &amp; Loss Account</h3>
                <div className="mt-3 space-y-2 text-[13px]">
                  <div className="flex justify-between"><span>Sales Revenue</span><strong>{fmtInr(reports.profitAndLoss.revenue)}</strong></div>
                  <div className="flex justify-between"><span>COGS / Purchases</span><strong>{fmtInr(reports.profitAndLoss.cogs)}</strong></div>
                  <div className="flex justify-between"><span>Gross Profit</span><strong>{fmtInr(reports.profitAndLoss.grossProfit)}</strong></div>
                  <div className="flex justify-between"><span>Operating Income</span><strong>{fmtInr(reports.profitAndLoss.operatingIncome)}</strong></div>
                  <div className="flex justify-between"><span>Operating Expenses</span><strong>{fmtInr(reports.profitAndLoss.operatingExpenses)}</strong></div>
                  <div className="flex justify-between border-t pt-2 font-bold"><span>Net Profit</span><span>{fmtInr(reports.profitAndLoss.netProfit)}</span></div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
                <h3 className="text-[15px] font-semibold text-[#172033]">Cash Flow Statement</h3>
                <div className="mt-3 space-y-2 text-[13px]">
                  <div className="flex justify-between"><span>Operating Activities</span><strong>{fmtInr(reports.cashFlow.operating)}</strong></div>
                  <div className="flex justify-between"><span>Investing Activities</span><strong>{fmtInr(reports.cashFlow.investing)}</strong></div>
                  <div className="flex justify-between"><span>Financing Activities</span><strong>{fmtInr(reports.cashFlow.financing)}</strong></div>
                  <div className="flex justify-between border-t pt-2 font-bold"><span>Net Cash Flow</span><span>{fmtInr(reports.cashFlow.netCashFlow)}</span></div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-[#172033]">Trial Balance</h3>
                <CustomBadge tone={reports.trialBalance.isBalanced ? "green" : "red"}>
                  Dr {fmtInr(reports.trialBalance.totalClosingDebit)} = Cr {fmtInr(reports.trialBalance.totalClosingCredit)}
                </CustomBadge>
              </div>
              <CustomTable headers={["Ledger", "Group", "Period Dr", "Period Cr", "Closing Dr", "Closing Cr"]}>
                {reports.trialBalance.rows.map((r) => (
                  <tr key={String(r.ledgerId)}>
                    <td className="px-4 py-2.5 font-medium">{String(r.name)}</td>
                    <td className="px-4 py-2.5 text-[12px] text-[#667085]">{String(r.groupName)}</td>
                    <td className="px-4 py-2.5">{fmtInr(r.periodDebit)}</td>
                    <td className="px-4 py-2.5">{fmtInr(r.periodCredit)}</td>
                    <td className="px-4 py-2.5 font-semibold">{fmtInr(r.closingDebit)}</td>
                    <td className="px-4 py-2.5 font-semibold">{fmtInr(r.closingCredit)}</td>
                  </tr>
                ))}
              </CustomTable>
            </div>
          </div>
        ) : null}
      </div>

      {/* Create Ledger Modal */}
      <CustomModal open={ledgerModal} onClose={() => setLedgerModal(false)} title="Create Ledger">
        <div className="space-y-3 text-[13px]">
          <input type="text" value={newLedger.name} onChange={(e) => setNewLedger({ ...newLedger, name: e.target.value })} placeholder="Ledger Name" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <input type="text" value={newLedger.code} onChange={(e) => setNewLedger({ ...newLedger, code: e.target.value })} placeholder="Unique Code (e.g. LDG-01)" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <CustomDropdown options={groups.map((g) => ({ value: String(g.id), label: `${String(g.name)} (${String(g.primary_group)})` }))} value={newLedger.groupId} onChange={(v) => setNewLedger({ ...newLedger, groupId: v })} />
          <input type="number" value={newLedger.openingBalance} onChange={(e) => setNewLedger({ ...newLedger, openingBalance: e.target.value })} placeholder="Opening Balance" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <div className="flex justify-end gap-2"><CustomButton variant="secondary" onClick={() => setLedgerModal(false)}>Cancel</CustomButton><CustomButton onClick={() => void createNewLedger()}>Create</CustomButton></div>
        </div>
      </CustomModal>

      {/* Create Group Modal */}
      <CustomModal open={groupModal} onClose={() => setGroupModal(false)} title="Create Account Group">
        <div className="space-y-3 text-[13px]">
          <input type="text" value={newGroup.name} onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })} placeholder="Group Name" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <input type="text" value={newGroup.code} onChange={(e) => setNewGroup({ ...newGroup, code: e.target.value })} placeholder="Group Code (e.g. EXP-MKT)" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <CustomDropdown options={[{ value: "assets", label: "Assets" }, { value: "liabilities", label: "Liabilities" }, { value: "capital", label: "Capital & Equity" }, { value: "income", label: "Income" }, { value: "expenses", label: "Expenses" }]} value={newGroup.primaryGroup} onChange={(v) => setNewGroup({ ...newGroup, primaryGroup: v, nature: v === "assets" || v === "expenses" ? "debit" : "credit" })} />
          <div className="flex justify-end gap-2"><CustomButton variant="secondary" onClick={() => setGroupModal(false)}>Cancel</CustomButton><CustomButton onClick={() => void createNewGroup()}>Create</CustomButton></div>
        </div>
      </CustomModal>

      {/* Add Cash/Bank Modal */}
      <CustomModal open={bankModal} onClose={() => setBankModal(false)} title="Add Cash / Bank Account">
        <div className="space-y-3 text-[13px]">
          <CustomDropdown options={[{ value: "bank", label: "Bank Account" }, { value: "cash", label: "Cash Account" }]} value={newBank.accountKind} onChange={(v) => setNewBank({ ...newBank, accountKind: v as "cash" | "bank" })} />
          <input type="text" value={newBank.accountName} onChange={(e) => setNewBank({ ...newBank, accountName: e.target.value })} placeholder="Account Name (e.g. HDFC Current)" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          {newBank.accountKind === "bank" ? (
            <>
              <input type="text" value={newBank.bankName} onChange={(e) => setNewBank({ ...newBank, bankName: e.target.value })} placeholder="Bank Name" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
              <input type="text" value={newBank.accountNumber} onChange={(e) => setNewBank({ ...newBank, accountNumber: e.target.value })} placeholder="Account Number" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
              <input type="text" value={newBank.ifsc} onChange={(e) => setNewBank({ ...newBank, ifsc: e.target.value.toUpperCase() })} placeholder="IFSC Code" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
            </>
          ) : null}
          <input type="number" value={newBank.openingBalance} onChange={(e) => setNewBank({ ...newBank, openingBalance: e.target.value })} placeholder="Opening Balance" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <div className="flex justify-end gap-2"><CustomButton variant="secondary" onClick={() => setBankModal(false)}>Cancel</CustomButton><CustomButton onClick={() => void createNewBank()}>Save</CustomButton></div>
        </div>
      </CustomModal>

      {/* Post Voucher Modal */}
      <CustomModal open={voucherModal} onClose={() => setVoucherModal(false)} title="Post Double-Entry Voucher">
        <div className="space-y-3 text-[13px]">
          <CustomDropdown options={[{ value: "payment", label: "Payment Voucher" }, { value: "receipt", label: "Receipt Voucher" }, { value: "contra", label: "Contra Transfer" }, { value: "journal", label: "Journal Entry" }]} value={vForm.voucherType} onChange={(v) => setVForm({ ...vForm, voucherType: v })} />
          <input type="date" value={vForm.voucherDate} onChange={(e) => setVForm({ ...vForm, voucherDate: e.target.value })} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <div><label className="mb-1 block text-[11px] font-medium">Debit Account (Dr)</label><CustomDropdown options={ledgerOptions} value={vForm.debitLedgerId} onChange={(v) => setVForm({ ...vForm, debitLedgerId: v })} /></div>
          <div><label className="mb-1 block text-[11px] font-medium">Credit Account (Cr)</label><CustomDropdown options={ledgerOptions} value={vForm.creditLedgerId} onChange={(v) => setVForm({ ...vForm, creditLedgerId: v })} /></div>
          <input type="number" value={vForm.amount} onChange={(e) => setVForm({ ...vForm, amount: e.target.value })} placeholder="Amount (₹)" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <input type="text" value={vForm.narration} onChange={(e) => setVForm({ ...vForm, narration: e.target.value })} placeholder="Narration" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <div className="flex justify-end gap-2"><CustomButton variant="secondary" onClick={() => setVoucherModal(false)}>Cancel</CustomButton><CustomButton onClick={() => void submitVoucher()}>Post Voucher</CustomButton></div>
        </div>
      </CustomModal>

      {/* Income / Expense Modal */}
      <CustomModal open={Boolean(ieModal)} onClose={() => setIeModal(null)} title={ieModal === "income" ? "Record Business Income" : "Record Business Expense"}>
        <div className="space-y-3 text-[13px]">
          <input type="date" value={ieForm.date} onChange={(e) => setIeForm({ ...ieForm, date: e.target.value })} className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <input type="text" value={ieForm.category} onChange={(e) => setIeForm({ ...ieForm, category: e.target.value })} placeholder="Category" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <CustomDropdown options={ledgerOptions} value={ieForm.accountLedgerId} onChange={(v) => setIeForm({ ...ieForm, accountLedgerId: v })} />
          <input type="number" value={ieForm.amount} onChange={(e) => setIeForm({ ...ieForm, amount: e.target.value })} placeholder="Amount (₹)" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <input type="text" value={ieForm.description} onChange={(e) => setIeForm({ ...ieForm, description: e.target.value })} placeholder="Description" className="h-9 w-full rounded-xl border border-[#EAECF0] px-3" />
          <div className="flex justify-end gap-2"><CustomButton variant="secondary" onClick={() => setIeModal(null)}>Cancel</CustomButton><CustomButton onClick={() => void submitIncomeOrExpense()}>Save</CustomButton></div>
        </div>
      </CustomModal>

      {/* Ledger Statement Drawer */}
      <CustomModal open={Boolean(statement)} onClose={() => setStatement(null)} title={String(statement?.ledger.name || "Ledger Statement")} variant="drawer" maxWidthClass="max-w-2xl">
        {statement ? (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F7F8FA] p-3">
              <div><p className="text-[11px] text-[#667085]">Total Debit</p><strong>{fmtInr(statement.totalDebit)}</strong></div>
              <div><p className="text-[11px] text-[#667085]">Total Credit</p><strong>{fmtInr(statement.totalCredit)}</strong></div>
              <div><p className="text-[11px] text-[#667085]">Closing</p><strong>{fmtInr(statement.closingBalance)} {statement.closingSide}</strong></div>
            </div>
            <CustomTable headers={["Date", "Voucher", "Dr", "Cr", "Balance"]}>
              {statement.entries.map((e) => (
                <tr key={String(e.id)}>
                  <td className="px-3 py-2 text-[12px]">{String(e.entry_date)}</td>
                  <td className="px-3 py-2 font-mono text-[12px]">{String(e.voucher_no)}</td>
                  <td className="px-3 py-2">{fmtInr(e.debit)}</td>
                  <td className="px-3 py-2">{fmtInr(e.credit)}</td>
                  <td className="px-3 py-2 font-semibold">{fmtInr(e.running_balance)} {String(e.running_side)}</td>
                </tr>
              ))}
            </CustomTable>
          </div>
        ) : null}
      </CustomModal>

      <TransactionDetailsModal
        open={Boolean(txDetailTarget)}
        id={txDetailTarget?.id ?? null}
        category={txDetailTarget?.category ?? null}
        onClose={() => setTxDetailTarget(null)}
      />
    </PageContainer>
  );
}
