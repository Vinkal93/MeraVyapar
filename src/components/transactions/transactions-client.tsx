"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Search, Trash2 } from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import type {
  UnifiedTransactionCategory,
  UnifiedTransactionItem,
} from "@/lib/transactions-service";

const TYPE_PILLS = [
  { value: "all", label: "All" },
  { value: "sale", label: "Sales" },
  { value: "purchase", label: "Purchase" },
  { value: "contra", label: "Contra" },
  { value: "payment", label: "Payment" },
  { value: "receipt", label: "Receipt" },
  { value: "journal", label: "Journal" },
  { value: "expense", label: "Expense" },
];

export function TransactionsClient({
  initialItems,
  canDelete,
}: {
  initialItems: UnifiedTransactionItem[];
  canDelete: boolean;
}) {
  const { showToast } = useToast();
  const [items, setItems] = useState<UnifiedTransactionItem[]>(initialItems);
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<UnifiedTransactionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.type.toLowerCase() !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.referenceNo.toLowerCase().includes(q) ||
        item.partyOrTitle.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [items, typeFilter, search]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: deleteTarget.id,
          category: deleteTarget.category as UnifiedTransactionCategory,
          reason: "Deleted by user from Transactions",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to delete transaction.", "error");
        return;
      }
      setItems((prev) =>
        prev.filter((i) => !(i.id === deleteTarget.id && i.category === deleteTarget.category))
      );
      setDeleteTarget(null);
      showToast("Transaction & all linked ledger/stock entries reversed.", "success");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <PageContainer>
      <PageHeading
        title="All Transactions"
        subtitle="Unified ledger across Sales, Purchases, Contra, Payments, Receipts, Journals & Expenses"
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TYPE_PILLS.map((pill) => {
            const active = typeFilter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                onClick={() => setTypeFilter(pill.value)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-[#172033] text-white dark:bg-indigo-600"
                    : "border border-[#EAECF0] bg-white text-[#667085] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice, party, voucher..."
            className="h-10 w-full rounded-xl border border-[#EAECF0] bg-white pl-9 pr-3 text-sm text-[#172033] outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        {filtered.length === 0 ? (
          <EmptyState
            title="No transactions found"
            description="Try changing your filter or create a new sale, purchase, or accounting voucher."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAECF0] text-xs font-semibold uppercase tracking-wide text-[#667085]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Reference #</th>
                  <th className="py-2.5 pr-4">Party / Description</th>
                  <th className="py-2.5 pr-4 text-right">Amount</th>
                  <th className="py-2.5 pr-4">Status</th>
                  {canDelete && <th className="py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {filtered.map((item) => (
                  <tr key={`${item.category}-${item.id}`} className="hover:bg-[#F7F8FA]">
                    <td className="py-3 pr-4 text-xs text-[#667085]">{item.date}</td>
                    <td className="py-3 pr-4">
                      <CustomBadge
                        tone={
                          item.type === "sale"
                            ? "blue"
                            : item.type === "purchase"
                            ? "green"
                            : item.type === "expense"
                            ? "red"
                            : "purple"
                        }
                      >
                        {item.type}
                      </CustomBadge>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#172033]">
                      {item.referenceNo}
                    </td>
                    <td className="py-3 pr-4 font-medium text-[#172033]">
                      {item.partyOrTitle}
                    </td>
                    <td className="py-3 pr-4 text-right font-bold text-[#172033]">
                      ₹{Math.round(item.amount).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 pr-4">
                      <CustomBadge tone="neutral">{item.status}</CustomBadge>
                    </td>
                    {canDelete && (
                      <td className="py-3 text-right">
                        {item.canDelete && (
                          <CustomButton
                            size="sm"
                            variant="danger"
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </CustomButton>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CustomModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Confirm Transaction Deletion"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Delete {deleteTarget.type.toUpperCase()} ({deleteTarget.referenceNo}) — ₹
                  {Math.round(deleteTarget.amount).toLocaleString("en-IN")}?
                </p>
                <p className="mt-1">
                  All linked entries across Inventory Stock, Party Ledgers, and Accounts will be reversed and removed automatically.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <CustomButton
                variant="secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </CustomButton>
              <CustomButton variant="danger" disabled={deleting} onClick={confirmDelete}>
                {deleting ? "Deleting..." : "Yes, Delete Everywhere"}
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </PageContainer>
  );
}
