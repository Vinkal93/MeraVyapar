"use client";

import { useState } from "react";
import {
  Activity,
  Bell,
  CheckCircle2,
  Cpu,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import type { SuActionCaller } from "./su-sections-core";
import type { SuControlSnapshot, SuPayment, SuTicket, SuUser } from "./su-types";

function fmtInr(n: number) {
  return `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function LimitsAndRateSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [bizId, setBizId] = useState(snapshot.businesses[0]?.id || "");
  const [featureCode, setFeatureCode] = useState("max_invoices_monthly");
  const [limitVal, setLimitVal] = useState("1000");
  const [reason, setReason] = useState("");

  const [addonForm, setAddonForm] = useState({
    code: "",
    name: "",
    price: "299",
    quota_increment: "1",
  });

  const [policyForm, setPolicyForm] = useState({
    endpoint_group: "auth_login",
    max_requests: "15",
    window_seconds: "60",
    burst_limit: "5",
    scope: "per_ip",
    enforcement_mode: "enforce",
  });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[#3478F6]" />
          <h3 className="text-sm font-semibold">Business-Specific Quota Override</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <select
            value={bizId}
            onChange={(e) => setBizId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {snapshot.businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={featureCode}
            onChange={(e) => setFeatureCode(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {snapshot.plansData.features
              .filter((f) => f.value_type !== "boolean")
              .map((f) => (
                <option key={f.code} value={f.code}>
                  {f.name}
                </option>
              ))}
          </select>
          <input
            type="number"
            placeholder="Blank = Unlimited"
            value={limitVal}
            onChange={(e) => setLimitVal(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <div className="flex gap-2">
            <input
              placeholder="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex-1 h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <CustomButton
              size="sm"
              disabled={busy || !bizId}
              onClick={() =>
                callAction(
                  "save_usage_override",
                  {
                    businessId: bizId,
                    featureCode,
                    limitValue: limitVal === "" ? null : Number(limitVal),
                    reason,
                  },
                  "Quota override saved"
                )
              }
            >
              Apply
            </CustomButton>
          </div>
        </div>
        {snapshot.usageOverrides.length > 0 && (
          <div className="text-xs divide-y divide-[#F2F4F7] dark:divide-slate-800 border-t border-[#F2F4F7] dark:border-slate-800 pt-2">
            {snapshot.usageOverrides.map((ov) => (
              <div key={ov.id} className="py-2 flex items-center justify-between">
                <span>
                  <strong>{ov.business_name || ov.business_id}</strong> •{" "}
                  <span className="font-mono">{ov.feature_code}</span> →{" "}
                  {ov.limit_value === null ? "Unlimited" : ov.limit_value}
                </span>
                <span className="text-[#667085]">{ov.reason || "Admin override"}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold">API Rate Limit Policies</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              value={policyForm.endpoint_group}
              onChange={(e) =>
                setPolicyForm({ ...policyForm, endpoint_group: e.target.value })
              }
              placeholder="Endpoint group"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              type="number"
              value={policyForm.max_requests}
              onChange={(e) =>
                setPolicyForm({ ...policyForm, max_requests: e.target.value })
              }
              placeholder="Max requests"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              type="number"
              value={policyForm.window_seconds}
              onChange={(e) =>
                setPolicyForm({ ...policyForm, window_seconds: e.target.value })
              }
              placeholder="Window (sec)"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <CustomButton
              size="sm"
              disabled={busy}
              onClick={() =>
                callAction(
                  "save_rate_policy",
                  {
                    ...policyForm,
                    max_requests: Number(policyForm.max_requests),
                    window_seconds: Number(policyForm.window_seconds),
                    burst_limit: Number(policyForm.burst_limit),
                    is_active: true,
                  },
                  "Rate limit policy saved"
                )
              }
            >
              Save Policy
            </CustomButton>
          </div>
          <div className="divide-y divide-[#F2F4F7] dark:divide-slate-800 text-xs">
            {snapshot.ratePolicies.map((rp) => (
              <div key={rp.id} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-mono font-semibold">{rp.endpoint_group}</span>
                  <span className="text-[#667085] ml-2">
                    {rp.max_requests} req / {rp.window_seconds}s ({rp.scope})
                  </span>
                </div>
                <CustomBadge tone={rp.is_active ? "green" : "neutral"}>
                  {rp.enforcement_mode}
                </CustomBadge>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold">Paid Add-ons Catalog</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              value={addonForm.code}
              onChange={(e) => setAddonForm({ ...addonForm, code: e.target.value })}
              placeholder="Code (extra_branch)"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              value={addonForm.name}
              onChange={(e) => setAddonForm({ ...addonForm, name: e.target.value })}
              placeholder="Add-on Name"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              type="number"
              value={addonForm.price}
              onChange={(e) => setAddonForm({ ...addonForm, price: e.target.value })}
              placeholder="Price ₹"
              className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <CustomButton
              size="sm"
              disabled={busy || !addonForm.code || !addonForm.name}
              onClick={() =>
                callAction(
                  "save_addon",
                  {
                    ...addonForm,
                    price: Number(addonForm.price),
                    quota_increment: Number(addonForm.quota_increment),
                  },
                  "Add-on saved"
                )
              }
            >
              Add / Update
            </CustomButton>
          </div>
          <div className="divide-y divide-[#F2F4F7] dark:divide-slate-800 text-xs">
            {snapshot.addons.map((a) => (
              <div key={a.id} className="py-2 flex items-center justify-between">
                <span>
                  <strong>{a.name}</strong> ({a.code})
                </span>
                <span className="font-semibold">{fmtInr(a.price)}/{a.billing_cycle}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PaymentsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [refundTarget, setRefundTarget] = useState<SuPayment | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Business</th>
              <th className="py-3 px-4">Plan / Cycle</th>
              <th className="py-3 px-4">Amount</th>
              <th className="py-3 px-4">Coupon</th>
              <th className="py-3 px-4">Razorpay Ref</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
            {snapshot.payments.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#667085]">
                  No subscription payments logged yet.
                </td>
              </tr>
            ) : (
              snapshot.payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-medium">{p.business_name || p.business_id}</td>
                  <td className="py-3 px-4">
                    {p.plan_id} ({p.billing_cycle || "monthly"})
                  </td>
                  <td className="py-3 px-4 font-semibold">
                    {fmtInr(p.amount_paise / 100)}
                    {p.refunded_paise > 0 && (
                      <span className="block text-[11px] text-[#EF4444]">
                        Refunded {fmtInr(p.refunded_paise / 100)}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono">{p.coupon_code || "—"}</td>
                  <td className="py-3 px-4 font-mono text-[11px]">
                    {p.razorpay_payment_id || p.razorpay_order_id || "—"}
                  </td>
                  <td className="py-3 px-4">
                    <CustomBadge
                      tone={
                        p.status === "paid"
                          ? "green"
                          : p.status === "refunded"
                          ? "red"
                          : "orange"
                      }
                    >
                      {p.status}
                    </CustomBadge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {p.status === "paid" && p.amount_paise > p.refunded_paise && (
                      <CustomButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setRefundTarget(p);
                          setRefundAmount(
                            String((p.amount_paise - p.refunded_paise) / 100)
                          );
                          setRefundReason("");
                        }}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <RotateCcw className="h-3.5 w-3.5" />
                          Refund
                        </span>
                      </CustomButton>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CustomModal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Process Payment Refund"
        subtitle={refundTarget?.business_name}
      >
        {refundTarget && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="font-medium block mb-1">Refund Amount (₹)</label>
              <input
                type="number"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">Refund Reason</label>
              <textarea
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full p-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <CustomButton variant="secondary" onClick={() => setRefundTarget(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                variant="danger"
                disabled={busy || !refundReason.trim()}
                onClick={async () => {
                  const ok = await callAction(
                    "refund_payment",
                    {
                      paymentId: refundTarget.id,
                      refundAmountInr: Number(refundAmount),
                      reason: refundReason,
                    },
                    "Refund recorded"
                  );
                  if (ok) setRefundTarget(null);
                }}
              >
                Confirm Refund
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </div>
  );
}

export function ReportsSection({ snapshot }: { snapshot: SuControlSnapshot }) {
  const { kpis } = snapshot.overview;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Net Collections"
          value={fmtInr(kpis.totalCollections)}
          tone="blue"
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          title="Pending Payments"
          value={fmtInr(kpis.pendingPayments)}
          tone="orange"
          icon={<RefreshCw className="h-4 w-4" />}
        />
        <StatCard
          title="Expired Subs"
          value={String(kpis.expiredSubscriptions)}
          tone="red"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <StatCard
          title="Monthly Recurring (MRR)"
          value={fmtInr(kpis.mrr)}
          tone="green"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs space-y-2">
        <h3 className="text-sm font-semibold mb-2">SaaS Run-Rate & Conversion Summary</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <p className="text-[#667085]">MRR</p>
            <p className="text-base font-bold">{fmtInr(kpis.mrr)}</p>
          </div>
          <div>
            <p className="text-[#667085]">ARR</p>
            <p className="text-base font-bold">{fmtInr(kpis.arr)}</p>
          </div>
          <div>
            <p className="text-[#667085]">Active Subs</p>
            <p className="text-base font-bold">{kpis.activeSubscriptions}</p>
          </div>
          <div>
            <p className="text-[#667085]">Active Businesses</p>
            <p className="text-base font-bold">{kpis.activeBusinesses}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UsersSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [deleteTarget, setDeleteTarget] = useState<SuUser | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [impersonatingId, setImpersonatingId] = useState<string | null>(null);

  const handleImpersonate = async (u: SuUser) => {
    setImpersonatingId(u.id);
    try {
      const res = await fetch("/api/su/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "impersonate_user",
          userId: u.id,
          businessId: u.business_id || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.redirectUrl) {
        window.open(json.redirectUrl, "_blank", "noopener,noreferrer");
      }
    } finally {
      setImpersonatingId(null);
    }
  };

  return (
    <>
    <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
          <tr>
            <th className="py-3 px-4">User</th>
            <th className="py-3 px-4">Business</th>
            <th className="py-3 px-4">Role</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-4 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
          {snapshot.users.map((u) => (
            <tr key={u.id}>
              <td className="py-3 px-4">
                <p className="font-semibold">{u.name}</p>
                <p className="text-[11px] text-[#667085]">{u.email}</p>
              </td>
              <td className="py-3 px-4">{u.business_name || "—"}</td>
              <td className="py-3 px-4 uppercase">{u.role}</td>
              <td className="py-3 px-4">
                <CustomBadge tone={u.is_active ? "green" : "red"}>
                  {u.is_active ? "Active" : "Suspended"}
                </CustomBadge>
              </td>
              <td className="py-3 px-4 text-right space-x-1.5">
                <CustomButton
                  size="sm"
                  variant="secondary"
                  disabled={busy || impersonatingId === u.id}
                  onClick={() => void handleImpersonate(u)}
                >
                  {impersonatingId === u.id ? "Opening..." : "Impersonate Live"}
                </CustomButton>
                <CustomButton
                  size="sm"
                  variant={u.is_active ? "danger" : "secondary"}
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      "toggle_user",
                      { userId: u.id, active: !u.is_active },
                      `${u.email} ${u.is_active ? "suspended" : "reactivated"}`
                    )
                  }
                >
                  {u.is_active ? "Suspend" : "Reactivate"}
                </CustomButton>
                <CustomButton
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    setDeleteStep(1);
                    setDeleteConfirmInput("");
                    setDeleteReason("");
                    setDeleteTarget(u);
                  }}
                >
                  Delete
                </CustomButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <CustomModal
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title="Delete User Account Permanently"
      subtitle={deleteTarget ? `${deleteTarget.name} (${deleteTarget.email})` : ""}
    >
      {deleteTarget && (
        <div className="space-y-4 text-xs">
          {deleteStep === 1 ? (
            <>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                <strong>Step 1 of 2:</strong> This permanently deletes user <strong>{deleteTarget.email}</strong>, their sessions, memberships, and any sole-owned businesses.
              </div>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Deletion reason (optional)"
                className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
              />
              <div className="flex justify-end gap-2">
                <CustomButton variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</CustomButton>
                <CustomButton variant="danger" onClick={() => setDeleteStep(2)}>Proceed to Final Confirmation →</CustomButton>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                <strong>Step 2 of 2:</strong> Type <span className="font-mono font-bold">DELETE</span> to permanently delete <strong>{deleteTarget.email}</strong>.
              </div>
              <input
                type="text"
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                placeholder="Type DELETE"
                className="h-9 w-full rounded-xl border border-rose-300 px-3 font-mono"
              />
              <div className="flex justify-end gap-2">
                <CustomButton variant="secondary" onClick={() => setDeleteStep(1)}>Back</CustomButton>
                <CustomButton
                  variant="danger"
                  disabled={busy || deleteConfirmInput.trim().toUpperCase() !== "DELETE"}
                  onClick={async () => {
                    await callAction(
                      "delete_user_account",
                      {
                        userId: deleteTarget.id,
                        confirmText: deleteConfirmInput,
                        reason: deleteReason || "Deleted by Super Admin",
                      },
                      `Deleted user ${deleteTarget.email}`
                    );
                    setDeleteTarget(null);
                  }}
                >
                  Confirm &amp; Delete Account
                </CustomButton>
              </div>
            </>
          )}
        </div>
      )}
    </CustomModal>
    </>
  );
}

export function TicketsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [activeTicket, setActiveTicket] = useState<SuTicket | null>(null);
  const [replyText, setReplyText] = useState("");
  const [nextStatus, setNextStatus] = useState("in_progress");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Subject</th>
              <th className="py-3 px-4">Reporter</th>
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Open</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
            {snapshot.tickets.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#667085]">
                  No support tickets yet.
                </td>
              </tr>
            ) : (
              snapshot.tickets.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-semibold">{t.subject}</td>
                  <td className="py-3 px-4">{t.user_email}</td>
                  <td className="py-3 px-4 uppercase">{t.priority}</td>
                  <td className="py-3 px-4">
                    <CustomBadge tone={t.status === "resolved" ? "green" : "blue"}>
                      {t.status}
                    </CustomBadge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveTicket(t);
                        setNextStatus(t.status);
                        setReplyText("");
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5" />
                        View
                      </span>
                    </CustomButton>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CustomModal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={activeTicket?.subject || "Support Ticket"}
        subtitle={activeTicket?.user_email}
      >
        {activeTicket && (
          <div className="space-y-3 text-xs">
            <div className="max-h-56 overflow-y-auto space-y-2">
              {activeTicket.replies.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-[#F9FAFB] dark:bg-slate-800/60"
                >
                  <p className="font-semibold">
                    {r.sender_email} ({r.sender_role})
                  </p>
                  <p className="mt-1">{r.message}</p>
                </div>
              ))}
            </div>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <textarea
              rows={3}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write reply to merchant..."
              className="w-full p-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <div className="flex justify-end gap-2">
              <CustomButton variant="secondary" onClick={() => setActiveTicket(null)}>
                Close
              </CustomButton>
              <CustomButton
                disabled={busy}
                onClick={async () => {
                  const ok = await callAction(
                    "ticket_action",
                    {
                      ticketId: activeTicket.id,
                      message: replyText.trim() || undefined,
                      status: nextStatus,
                    },
                    "Ticket updated"
                  );
                  if (ok) setActiveTicket(null);
                }}
              >
                Send & Update
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </div>
  );
}

const ANNOUNCEMENT_TEMPLATES = [
  {
    key: "ticker_offer",
    label: "Ticker Offer Banner",
    placement: "ticker",
    type: "info",
    title: "Special Launch Offer",
    message: "Start your 7-day Free Trial on Mera Vyapar Pro — GST, Inventory & Accounting!",
    ctaLabel: "Start Free Trial",
    ctaHref: "/signup",
  },
  {
    key: "landing_popup",
    label: "Landing Offer Popup",
    placement: "landing_popup",
    type: "release",
    title: "Flat 20% Off Annual Plans",
    message: "Upgrade your shop to Mera Vyapar Pro and automate GST, stock valuation, and reports.",
    ctaLabel: "Claim Offer",
    ctaHref: "/pricing",
  },
  {
    key: "subscribe_popup",
    label: "Subscribe Popup",
    placement: "subscribe_popup",
    type: "info",
    title: "Unlock Full GST & Reports",
    message: "Subscribe to Starter (₹499) or Pro (₹999) for unlimited cloud billing & backup.",
    ctaLabel: "View Plans",
    ctaHref: "/plans",
  },
  {
    key: "login_popup",
    label: "Post-Login Offer Popup",
    placement: "login_popup",
    type: "release",
    title: "Welcome Back! Pro Upgrade Available",
    message: "Enable GSTR-1/3B exports, E-Way Bill & multi-branch control with Pro.",
    ctaLabel: "Upgrade Now",
    ctaHref: "/plans",
  },
] as const;

export function AnnouncementsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState("info");
  const [placement, setPlacement] = useState("ticker");
  const [templateKey, setTemplateKey] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaHref, setCtaHref] = useState("/plans");

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#3478F6]" />
            <h3 className="text-sm font-semibold">Publish Announcement, Popup Offer or Ticker Banner</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ANNOUNCEMENT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() => {
                  setTemplateKey(tpl.key);
                  setPlacement(tpl.placement);
                  setType(tpl.type);
                  setTitle(tpl.title);
                  setMessage(tpl.message);
                  setCtaLabel(tpl.ctaLabel);
                  setCtaHref(tpl.ctaHref);
                }}
                className="rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-[#F9FAFB] dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold hover:border-[#3478F6] cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Announcement / Offer title..."
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <select
            value={placement}
            onChange={(e) => setPlacement(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="ticker">Top Ticker Notification Banner</option>
            <option value="landing_popup">Landing Page Offer Popup</option>
            <option value="subscribe_popup">Subscribe Offer Popup</option>
            <option value="login_popup">Post-Login Offer Popup</option>
          </select>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="info">Info / Promo</option>
            <option value="release">Release / Offer</option>
            <option value="warning">Maintenance Notice</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
            placeholder="CTA Button Text (e.g. Upgrade Now)"
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            value={ctaHref}
            onChange={(e) => setCtaHref(e.target.value)}
            placeholder="CTA Link (e.g. /plans or /signup)"
            className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message visible to visitors or logged-in merchants..."
          className="w-full p-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <div className="flex justify-end">
          <CustomButton
            disabled={busy || !title.trim() || !message.trim()}
            onClick={async () => {
              const ok = await callAction(
                "save_announcement",
                {
                  title,
                  message,
                  type,
                  placement,
                  template_key: templateKey || undefined,
                  cta_label: ctaLabel || undefined,
                  cta_href: ctaHref || undefined,
                },
                "Announcement published"
              );
              if (ok) {
                setTitle("");
                setMessage("");
                setCtaLabel("");
              }
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              Publish
            </span>
          </CustomButton>
        </div>
      </div>

      <div className="space-y-2">
        {snapshot.announcements.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs flex items-start justify-between gap-4"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CustomBadge tone={a.is_active ? "green" : "neutral"}>
                  {a.is_active ? "ON" : "OFF"}
                </CustomBadge>
                <CustomBadge tone={a.type === "warning" ? "orange" : "blue"}>
                  {a.placement || "ticker"}
                </CustomBadge>
                <span className="font-semibold text-sm">{a.title}</span>
              </div>
              <p className="text-[#667085] mt-1">{a.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <CustomButton
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  callAction(
                    "toggle_announcement",
                    { id: a.id, isActive: !a.is_active },
                    a.is_active ? "Announcement turned OFF" : "Announcement turned ON"
                  )
                }
              >
                {a.is_active ? "Turn Off" : "Turn On"}
              </CustomButton>
              <span className="text-[11px] text-[#667085]">
                {a.created_at?.slice(0, 10)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuditLogsSection({ snapshot }: { snapshot: SuControlSnapshot }) {
  return (
    <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
          <tr>
            <th className="py-3 px-4">Action</th>
            <th className="py-3 px-4">Actor</th>
            <th className="py-3 px-4">Target</th>
            <th className="py-3 px-4">Reason</th>
            <th className="py-3 px-4">Timestamp</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
          {snapshot.auditLogs.map((log) => (
            <tr key={log.id}>
              <td className="py-3 px-4 font-semibold">{log.action}</td>
              <td className="py-3 px-4">{log.actor_email}</td>
              <td className="py-3 px-4 font-mono text-[11px]">
                {log.target_type}:{log.target_id.slice(0, 14)}
              </td>
              <td className="py-3 px-4 text-[#667085]">{log.reason || "—"}</td>
              <td className="py-3 px-4 text-[#667085]">
                {log.created_at?.slice(0, 19).replace("T", " ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HealthSection({ snapshot }: { snapshot: SuControlSnapshot }) {
  const { health } = snapshot;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        title="SQLite Database"
        value={health.database.status.toUpperCase()}
        subtext={`Latency: ${health.database.latencyMs} ms`}
        tone="green"
        icon={<ShieldCheck className="h-4 w-4" />}
      />
      <StatCard
        title="Authentication"
        value={health.authentication.status.toUpperCase()}
        subtext={`${health.authentication.activeSessions} active sessions`}
        tone="blue"
        icon={<Activity className="h-4 w-4" />}
      />
      <StatCard
        title="Payment Gateway"
        value={health.paymentGateway.status.toUpperCase()}
        subtext={`${health.paymentGateway.provider} • Webhook ${
          health.paymentGateway.webhookConfigured ? "On" : "Off"
        }`}
        tone="purple"
        icon={<Cpu className="h-4 w-4" />}
      />
      <StatCard
        title="Node.js Runtime"
        value={`${health.runtime.uptimeSec}s`}
        subtext={`${health.runtime.nodeVersion} • ${
          health.runtime.vercelEnv ? "Vercel" : "Self-Hosted"
        }`}
        tone="orange"
        icon={<CheckCircle2 className="h-4 w-4" />}
      />
    </div>
  );
}

export function SettingsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [settings, setSettings] = useState<Record<string, string>>(
    snapshot.platformSettings
  );
  const [keyId, setKeyId] = useState(snapshot.razorpay.keyId);
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#3478F6]" />
          <h3 className="text-sm font-semibold">Razorpay Payment Gateway</h3>
        </div>
        <div className="space-y-3">
          <div>
            <label className="font-medium block mb-1">Key ID</label>
            <input
              value={keyId}
              onChange={(e) => setKeyId(e.target.value)}
              placeholder="rzp_live_... or rzp_test_..."
              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="font-medium block mb-1">
              Key Secret {snapshot.razorpay.hasKeySecret && `(${snapshot.razorpay.keySecretMasked})`}
            </label>
            <input
              type="password"
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div>
            <label className="font-medium block mb-1">
              Webhook Secret{" "}
              {snapshot.razorpay.hasWebhookSecret &&
                `(${snapshot.razorpay.webhookSecretMasked})`}
            </label>
            <input
              type="password"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder="Leave blank to keep existing webhook secret"
              className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <CustomButton
              disabled={busy}
              onClick={() =>
                callAction(
                  "save_razorpay",
                  {
                    keyId,
                    keySecret: keySecret || undefined,
                    webhookSecret: webhookSecret || undefined,
                  },
                  "Razorpay credentials saved"
                )
              }
            >
              Save Gateway Keys
            </CustomButton>
            <CustomButton
              variant="secondary"
              disabled={busy}
              onClick={() => callAction("test_razorpay", {}, "Razorpay test completed")}
            >
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" />
                Test Connection
              </span>
            </CustomButton>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <h3 className="text-sm font-semibold">Platform & Subscription Defaults</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ["platform_name", "Platform Name"],
              ["support_email", "Support Email"],
              ["default_trial_days", "Default Trial Days"],
              ["default_grace_days", "Default Grace Days"],
              ["gst_tax_rate_pct", "Platform GST Rate (%)"],
              ["invoice_prefix", "Subscription Invoice Prefix"],
            ] as const
          ).map(([k, label]) => (
            <div key={k}>
              <label className="font-medium block mb-1">{label}</label>
              <input
                value={settings[k] || ""}
                onChange={(e) => setSettings({ ...settings, [k]: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <CustomButton
            disabled={busy}
            onClick={() =>
              callAction(
                "save_platform_settings",
                { settings },
                "Platform settings updated"
              )
            }
          >
            Save Platform Settings
          </CustomButton>
        </div>
      </div>
    </div>
  );
}
