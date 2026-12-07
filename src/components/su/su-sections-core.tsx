"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CreditCard,
  Edit3,
  Layers,
  Plus,
  Search,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import { CustomModal } from "@/components/ui/custom-modal";
import { CustomBadge, CustomButton } from "@/components/ui/primitives";
import { StatCard } from "@/components/ui/stat-card";
import type {
  SuBusiness,
  SuControlSnapshot,
  SuCoupon,
  SuPlan,
} from "./su-types";

export type SuActionCaller = (
  action: string,
  payload: Record<string, unknown>,
  successMsg?: string
) => Promise<boolean>;

function fmtInr(n: number) {
  return `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function OverviewSection({ snapshot }: { snapshot: SuControlSnapshot }) {
  const { overview } = snapshot;
  const { kpis } = overview;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Registered Businesses"
          value={String(kpis.totalBusinesses)}
          subtext={`${kpis.activeBusinesses} active workspaces`}
          tone="blue"
          icon={<Building2 className="h-4 w-4" />}
          details={{
            source: "businesses table",
            formula: "COUNT(*) across all merchant tenants",
            rows: [
              { label: "Active Subscriptions", value: String(kpis.activeSubscriptions) },
              { label: "Expired", value: String(kpis.expiredSubscriptions) },
              { label: "Pending Payments", value: fmtInr(kpis.pendingPayments) },
            ],
          }}
        />
        <StatCard
          title="Monthly Recurring (MRR)"
          value={fmtInr(kpis.mrr)}
          subtext={`ARR ${fmtInr(kpis.arr)}`}
          tone="green"
          icon={<TrendingUp className="h-4 w-4" />}
          details={{
            source: "Active businesses × saas_plans.monthly_price",
            formula: "SUM(monthly_price for active paid plans)",
          }}
        />
        <StatCard
          title="Net Platform Revenue"
          value={fmtInr(kpis.totalCollections)}
          subtext={`Pending ${fmtInr(kpis.pendingPayments)}`}
          tone="purple"
          icon={<CreditCard className="h-4 w-4" />}
          details={{
            source: "subscription_payments (status = paid)",
            formula: "Gross Paid − Refunded Paise",
          }}
        />
        <StatCard
          title="Platform Users"
          value={String(kpis.totalUsers)}
          subtext={`${kpis.activeSubscriptions} active • ${kpis.expiredSubscriptions} expired`}
          tone="orange"
          icon={<Users className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[#101828] dark:text-slate-100 mb-3">
            Plan Distribution
          </h3>
          <div className="space-y-3">
            {overview.planDistribution.length === 0 ? (
              <p className="text-xs text-[#667085] dark:text-slate-400">No businesses yet.</p>
            ) : (
              overview.planDistribution.map((row) => {
                const pct =
                  kpis.totalBusinesses > 0
                    ? Math.round((row.count / kpis.totalBusinesses) * 100)
                    : 0;
                return (
                  <div key={row.plan} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#344054] dark:text-slate-300 uppercase">
                        {row.plan}
                      </span>
                      <span className="text-[#667085] dark:text-slate-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F2F4F7] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#3478F6]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#101828] dark:text-slate-100">
              Recent Platform Activity
            </h3>
            <Activity className="h-4 w-4 text-[#667085]" />
          </div>
          {overview.recentLogs.length === 0 ? (
            <p className="text-xs text-[#667085] dark:text-slate-400 py-6 text-center">
              No administrative actions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
              {overview.recentLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-medium text-[#101828] dark:text-slate-100">
                      {log.action}{" "}
                      <span className="font-normal text-[#667085] dark:text-slate-400">
                        ({log.target_type}: {log.target_id.slice(0, 14)})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#667085] dark:text-slate-400">
                      by {log.actor_email}
                      {log.reason ? ` • ${log.reason}` : ""}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#667085] dark:text-slate-400 shrink-0">
                    {log.created_at?.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function BusinessesSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<SuBusiness | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    biz: SuBusiness;
    subAction: "suspend" | "reject";
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [eraseTarget, setEraseTarget] = useState<SuBusiness | null>(null);
  const [eraseStep, setEraseStep] = useState<1 | 2>(1);
  const [eraseConfirmInput, setEraseConfirmInput] = useState("");
  const [eraseReason, setEraseReason] = useState("");
  const [planAssign, setPlanAssign] = useState("pro_999");
  const [extendDays, setExtendDays] = useState("30");
  const [createOpen, setCreateOpen] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    businessName: string;
    email: string;
    password: string;
    planSlug: string;
  } | null>(null);
  const [createForm, setCreateForm] = useState({
    businessName: "",
    ownerName: "",
    email: "",
    password: "",
    phone: "",
    gstin: "",
    businessType: "retail",
    city: "",
    state: "",
    planSlug: "pro_999",
    days: "30",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.businesses.filter((b) => {
      const matchSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        (b.email || "").toLowerCase().includes(q) ||
        (b.owner_email || "").toLowerCase().includes(q) ||
        (b.gstin || "").toLowerCase().includes(q);
      const matchStatus =
        statusFilter === "all" ||
        b.subscription_status === statusFilter ||
        b.verification_status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [snapshot.businesses, search, statusFilter]);

  return (
    <div className="space-y-4">
      {createdCreds && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-xs text-[#065F46] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-sm">
              Business Created: {createdCreds.businessName} ({createdCreds.planSlug})
            </p>
            <p className="mt-1 font-mono">
              Login Email: <strong>{createdCreds.email}</strong> • Password:{" "}
              <strong>{createdCreds.password}</strong>
            </p>
          </div>
          <CustomButton
            size="sm"
            variant="secondary"
            onClick={() => setCreatedCreds(null)}
          >
            Dismiss
          </CustomButton>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="h-4 w-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business, owner email, GSTIN..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-[#101828] dark:text-slate-100 outline-none focus:border-[#3478F6]"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-[#101828] dark:text-slate-100"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Subs</option>
            <option value="trialing">Trialing</option>
            <option value="expired">Expired</option>
            <option value="suspended">Suspended</option>
            <option value="pending">Pending Verification</option>
            <option value="verified">Verified</option>
          </select>
          <CustomButton
            onClick={() => {
              setCreateForm({
                businessName: "",
                ownerName: "",
                email: "",
                password: "",
                phone: "",
                gstin: "",
                businessType: "retail",
                city: "",
                state: "",
                planSlug: snapshot.plansData.plans[0]?.slug || "pro_999",
                days: "30",
              });
              setCreateOpen(true);
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" />
              Create Business
            </span>
          </CustomButton>
        </div>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] dark:text-slate-400 uppercase border-b border-[#EAECF0] dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Business</th>
              <th className="py-3 px-4">Owner</th>
              <th className="py-3 px-4">Verification</th>
              <th className="py-3 px-4">Plan & Status</th>
              <th className="py-3 px-4">Activity</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
            {filtered.map((b) => (
              <tr key={b.id} className="hover:bg-[#F9FAFB] dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <p className="font-semibold text-[#101828] dark:text-slate-100">{b.name}</p>
                  <p className="text-[11px] text-[#667085] dark:text-slate-400">
                    {b.city || "—"}, {b.state || "—"} {b.gstin ? `• ${b.gstin}` : ""}
                  </p>
                </td>
                <td className="py-3 px-4">
                  <p className="text-[#101828] dark:text-slate-200">{b.owner_name || "—"}</p>
                  <p className="text-[11px] text-[#667085] dark:text-slate-400">
                    {b.owner_email || b.email || "—"}
                  </p>
                </td>
                <td className="py-3 px-4">
                  <CustomBadge
                    tone={
                      b.verification_status === "verified"
                        ? "green"
                        : b.verification_status === "rejected"
                        ? "red"
                        : b.verification_status === "suspended"
                        ? "red"
                        : "orange"
                    }
                  >
                    {b.verification_status}
                  </CustomBadge>
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-1.5">
                    <CustomBadge tone="blue">{b.subscription_plan}</CustomBadge>
                    <CustomBadge
                      tone={
                        b.subscription_status === "active"
                          ? "green"
                          : b.subscription_status === "trialing"
                          ? "purple"
                          : "red"
                      }
                    >
                      {b.subscription_status}
                    </CustomBadge>
                  </div>
                </td>
                <td className="py-3 px-4 text-[#667085] dark:text-slate-400">
                  {b.user_count ?? 0} users • {b.invoice_count ?? 0} bills
                </td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  <CustomButton size="sm" variant="secondary" onClick={() => setSelected(b)}>
                    Manage
                  </CustomButton>
                  {b.verification_status !== "verified" && (
                    <CustomButton
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        callAction(
                          "business_action",
                          { businessId: b.id, subAction: "approve" },
                          `${b.name} verified`
                        )
                      }
                    >
                      Approve
                    </CustomButton>
                  )}
                  {b.subscription_status === "suspended" ? (
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        callAction(
                          "business_action",
                          { businessId: b.id, subAction: "reactivate" },
                          `${b.name} reactivated`
                        )
                      }
                    >
                      Reactivate
                    </CustomButton>
                  ) : (
                    <CustomButton
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setReasonText("");
                        setReasonModal({ biz: b, subAction: "suspend" });
                      }}
                    >
                      Suspend
                    </CustomButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CustomModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.name : "Business Control"}
        subtitle="Manage verification, subscription plan & validity"
        variant="drawer"
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl bg-[#F9FAFB] dark:bg-slate-800/60 p-4 space-y-1.5 text-xs">
              <p>
                <span className="text-[#667085]">Business ID:</span>{" "}
                <span className="font-mono">{selected.id}</span>
              </p>
              <p>
                <span className="text-[#667085]">Owner:</span> {selected.owner_name} (
                {selected.owner_email})
              </p>
              <p>
                <span className="text-[#667085]">Verification:</span> {selected.verification_status}
              </p>
              <p>
                <span className="text-[#667085]">Current Plan:</span> {selected.subscription_plan} (
                {selected.subscription_status})
              </p>
              {selected.suspension_reason && (
                <p className="text-[#EF4444]">
                  Suspension Reason: {selected.suspension_reason}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#344054] dark:text-slate-300">
                Assign / Switch Plan
              </label>
              <div className="flex gap-2">
                <select
                  value={planAssign}
                  onChange={(e) => setPlanAssign(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {snapshot.plansData.plans.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name} ({fmtInr(p.monthly_price)}/mo)
                    </option>
                  ))}
                </select>
                <CustomButton
                  disabled={busy}
                  onClick={async () => {
                    const ok = await callAction(
                      "business_action",
                      {
                        businessId: selected.id,
                        subAction: "assign_plan",
                        planSlug: planAssign,
                        days: Number(extendDays || 30),
                      },
                      "Plan assigned"
                    );
                    if (ok) setSelected(null);
                  }}
                >
                  Assign
                </CustomButton>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#344054] dark:text-slate-300">
                Extend Subscription / Trial (Days)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <CustomButton
                  variant="secondary"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await callAction(
                      "business_action",
                      {
                        businessId: selected.id,
                        subAction: "extend",
                        days: Number(extendDays || 30),
                      },
                      "Validity extended"
                    );
                    if (ok) setSelected(null);
                  }}
                >
                  Extend
                </CustomButton>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EAECF0] dark:border-slate-800">
              <CustomButton
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() =>
                  callAction(
                    "business_action",
                    { businessId: selected.id, subAction: "grant_trial", days: 7 },
                    "7-day trial granted"
                  )
                }
              >
                Grant 7d Trial
              </CustomButton>
              <CustomButton
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() =>
                  callAction(
                    "business_action",
                    { businessId: selected.id, subAction: "cancel", reason: "Cancelled by Admin" },
                    "Subscription cancelled"
                  )
                }
              >
                Cancel Sub
              </CustomButton>
              <CustomButton
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() => {
                  setReasonText("");
                  setReasonModal({ biz: selected, subAction: "reject" });
                }}
              >
                Reject Verification
              </CustomButton>
              <CustomButton
                size="sm"
                variant="danger"
                disabled={busy}
                onClick={() => {
                  setEraseStep(1);
                  setEraseConfirmInput("");
                  setEraseReason("");
                  setEraseTarget(selected);
                }}
              >
                Erase All Data
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>

      <CustomModal
        open={Boolean(eraseTarget)}
        onClose={() => setEraseTarget(null)}
        title="Erase All Business Data (Super Admin)"
        subtitle={eraseTarget?.name}
      >
        {eraseTarget && (
          <div className="space-y-4 text-xs">
            {eraseStep === 1 ? (
              <>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <strong>Step 1 of 2:</strong> This will wipe all invoices, purchases, stock, units, parties, ledgers, quotations, and follow-ups for <strong>{eraseTarget.name}</strong> and reset it to Onboarding.
                </div>
                <input
                  type="text"
                  value={eraseReason}
                  onChange={(e) => setEraseReason(e.target.value)}
                  placeholder="Audit reason (optional)"
                  className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
                />
                <div className="flex justify-end gap-2">
                  <CustomButton variant="secondary" onClick={() => setEraseTarget(null)}>Cancel</CustomButton>
                  <CustomButton variant="danger" onClick={() => setEraseStep(2)}>Proceed to Final Confirmation →</CustomButton>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <strong>Step 2 of 2:</strong> Type <span className="font-mono font-bold">ERASE</span> to confirm wiping <strong>{eraseTarget.name}</strong>.
                </div>
                <input
                  type="text"
                  value={eraseConfirmInput}
                  onChange={(e) => setEraseConfirmInput(e.target.value)}
                  placeholder="Type ERASE"
                  className="h-9 w-full rounded-xl border border-rose-300 px-3 font-mono"
                />
                <div className="flex justify-end gap-2">
                  <CustomButton variant="secondary" onClick={() => setEraseStep(1)}>Back</CustomButton>
                  <CustomButton
                    variant="danger"
                    disabled={busy || eraseConfirmInput.trim().toUpperCase() !== "ERASE"}
                    onClick={async () => {
                      await callAction(
                        "erase_business_data",
                        {
                          businessId: eraseTarget.id,
                          confirmText: eraseConfirmInput,
                          reason: eraseReason || "Erased by Super Admin",
                        },
                        `Erased all data for ${eraseTarget.name}`
                      );
                      setEraseTarget(null);
                      setSelected(null);
                    }}
                  >
                    Confirm &amp; Erase All Data
                  </CustomButton>
                </div>
              </>
            )}
          </div>
        )}
      </CustomModal>

      <CustomModal
        open={Boolean(reasonModal)}
        onClose={() => setReasonModal(null)}
        title={reasonModal?.subAction === "suspend" ? "Suspend Business" : "Reject Verification"}
        subtitle={reasonModal?.biz.name}
      >
        {reasonModal && (
          <div className="space-y-4">
            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Enter mandatory audit reason..."
              className="w-full p-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <div className="flex justify-end gap-2">
              <CustomButton variant="secondary" onClick={() => setReasonModal(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                variant="danger"
                disabled={busy || !reasonText.trim()}
                onClick={async () => {
                  const ok = await callAction(
                    "business_action",
                    {
                      businessId: reasonModal.biz.id,
                      subAction: reasonModal.subAction,
                      reason: reasonText.trim(),
                    },
                    `Business ${reasonModal.subAction}ed`
                  );
                  if (ok) {
                    setReasonModal(null);
                    setSelected(null);
                  }
                }}
              >
                Confirm
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>

      <CustomModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Business & Login Credentials"
        subtitle="Provision a verified merchant workspace with owner login access."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium block mb-1">Business Name *</label>
              <input
                value={createForm.businessName}
                onChange={(e) =>
                  setCreateForm({ ...createForm, businessName: e.target.value })
                }
                placeholder="e.g. Sharma Electronics"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">Owner Name *</label>
              <input
                value={createForm.ownerName}
                onChange={(e) =>
                  setCreateForm({ ...createForm, ownerName: e.target.value })
                }
                placeholder="e.g. Rajesh Sharma"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium block mb-1">Owner Login Email *</label>
              <input
                type="email"
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm({ ...createForm, email: e.target.value })
                }
                placeholder="owner@shop.in"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">Login Password (min 6) *</label>
              <input
                type="text"
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm({ ...createForm, password: e.target.value })
                }
                placeholder="Set initial password"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-medium block mb-1">Phone</label>
              <input
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm({ ...createForm, phone: e.target.value })
                }
                placeholder="9876543210"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">Business Type</label>
              <select
                value={createForm.businessType}
                onChange={(e) =>
                  setCreateForm({ ...createForm, businessType: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="retail">Retail Shop</option>
                <option value="wholesale">Wholesale / Distributor</option>
                <option value="factory">Factory / Company</option>
                <option value="services">Services</option>
              </select>
            </div>
            <div>
              <label className="font-medium block mb-1">GSTIN (Optional)</label>
              <input
                value={createForm.gstin}
                onChange={(e) =>
                  setCreateForm({ ...createForm, gstin: e.target.value.toUpperCase() })
                }
                placeholder="27ABCDE1234F1Z5"
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium block mb-1">City</label>
              <input
                value={createForm.city}
                onChange={(e) =>
                  setCreateForm({ ...createForm, city: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="font-medium block mb-1">State</label>
              <input
                value={createForm.state}
                onChange={(e) =>
                  setCreateForm({ ...createForm, state: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium block mb-1">Subscription Plan</label>
              <select
                value={createForm.planSlug}
                onChange={(e) =>
                  setCreateForm({ ...createForm, planSlug: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="trial">7-Day Free Trial</option>
                {snapshot.plansData.plans.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name} ({fmtInr(p.monthly_price)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium block mb-1">Validity (Days)</label>
              <input
                type="number"
                min={1}
                value={createForm.days}
                onChange={(e) =>
                  setCreateForm({ ...createForm, days: e.target.value })
                }
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <CustomButton variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </CustomButton>
            <CustomButton
              disabled={
                busy ||
                !createForm.businessName.trim() ||
                !createForm.ownerName.trim() ||
                !createForm.email.trim() ||
                createForm.password.length < 6
              }
              onClick={async () => {
                const ok = await callAction(
                  "create_business",
                  {
                    ...createForm,
                    days: Number(createForm.days || 30),
                  },
                  `Business "${createForm.businessName}" created`
                );
                if (ok) {
                  setCreatedCreds({
                    businessName: createForm.businessName.trim(),
                    email: createForm.email.trim().toLowerCase(),
                    password: createForm.password,
                    planSlug: createForm.planSlug,
                  });
                  setCreateOpen(false);
                }
              }}
            >
              Create & Provision Login
            </CustomButton>
          </div>
        </div>
      </CustomModal>
    </div>
  );
}

export function PlansSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [editing, setEditing] = useState<Partial<SuPlan> | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#667085] dark:text-slate-400">
          Each pricing save creates an immutable version snapshot in{" "}
          <span className="font-mono">saas_plan_versions</span>.
        </p>
        <CustomButton
          onClick={() =>
            setEditing({
              slug: "",
              name: "",
              short_description: "",
              badge: "Custom Plan",
              monthly_price: 999,
              quarterly_price: 2699,
              half_yearly_price: 5099,
              annual_price: 9999,
              trial_days: 7,
              grace_days: 3,
              is_recommended: 0,
              is_active: 1,
            })
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" />
            New Plan
          </span>
        </CustomButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {snapshot.plansData.plans.map((p) => (
          <div
            key={p.id}
            className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 shadow-xs"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <CustomBadge tone={p.is_active ? "green" : "neutral"}>
                  v{p.current_version} • {p.is_active ? "Active" : "Draft"}
                </CustomBadge>
                <div className="flex items-center gap-1.5">
                  <CustomBadge tone={p.gst_enabled ? "blue" : "neutral"}>
                    {p.gst_enabled ? `+${p.gst_rate ?? 18}% GST` : "No GST"}
                  </CustomBadge>
                  {p.is_recommended ? <CustomBadge tone="purple">Recommended</CustomBadge> : null}
                </div>
              </div>
              <h3 className="text-base font-bold text-[#101828] dark:text-slate-100">{p.name}</h3>
              <p className="text-xs text-[#667085] dark:text-slate-400 mt-1">
                {p.short_description}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs bg-[#F9FAFB] dark:bg-slate-800/60 rounded-xl p-3">
                <div>
                  <span className="text-[#667085]">Monthly:</span>{" "}
                  <span className="font-semibold">{fmtInr(p.monthly_price)}</span>
                </div>
                <div>
                  <span className="text-[#667085]">Quarterly:</span>{" "}
                  <span className="font-semibold">{fmtInr(p.quarterly_price)}</span>
                </div>
                <div>
                  <span className="text-[#667085]">Half-Year:</span>{" "}
                  <span className="font-semibold">{fmtInr(p.half_yearly_price)}</span>
                </div>
                <div>
                  <span className="text-[#667085]">Annual:</span>{" "}
                  <span className="font-semibold">{fmtInr(p.annual_price)}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[#F2F4F7] dark:border-slate-800 text-xs">
              <span className="text-[#667085]">
                Trial: {p.trial_days}d • Grace: {p.grace_days}d
              </span>
              <CustomButton
                size="sm"
                variant="secondary"
                onClick={() => setEditing(p)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </span>
              </CustomButton>
            </div>
          </div>
        ))}
      </div>

      <CustomModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Plan: ${editing.name}` : "Create Subscription Plan"}
        maxWidthClass="max-w-xl"
      >
        {editing && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Slug</label>
                <input
                  value={editing.slug || ""}
                  disabled={Boolean(editing.id)}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="enterprise_1999"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Display Name</label>
                <input
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <div>
              <label className="font-medium block mb-1">Description</label>
              <input
                value={editing.short_description || ""}
                onChange={(e) => setEditing({ ...editing, short_description: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["monthly_price", "Monthly (₹)"],
                  ["quarterly_price", "Quarterly (₹)"],
                  ["half_yearly_price", "Half-Yearly (₹)"],
                  ["annual_price", "Annual (₹)"],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="font-medium block mb-1">{label}</label>
                  <input
                    type="number"
                    value={Number(editing[field] ?? 0)}
                    onChange={(e) =>
                      setEditing({ ...editing, [field]: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Trial Days</label>
                <input
                  type="number"
                  value={Number(editing.trial_days ?? 7)}
                  onChange={(e) =>
                    setEditing({ ...editing, trial_days: Number(e.target.value) })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Grace Days</label>
                <input
                  type="number"
                  value={Number(editing.grace_days ?? 3)}
                  onChange={(e) =>
                    setEditing({ ...editing, grace_days: Number(e.target.value) })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_active ?? 1)}
                  onChange={(e) =>
                    setEditing({ ...editing, is_active: e.target.checked ? 1 : 0 })
                  }
                />
                Active Plan
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_recommended)}
                  onChange={(e) =>
                    setEditing({ ...editing, is_recommended: e.target.checked ? 1 : 0 })
                  }
                />
                Recommended Badge
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#3478F6]">
                <input
                  type="checkbox"
                  checked={Boolean(editing.gst_enabled)}
                  onChange={(e) =>
                    setEditing({ ...editing, gst_enabled: e.target.checked ? 1 : 0 })
                  }
                />
                Enable GST on Payment
              </label>
              {Boolean(editing.gst_enabled) && (
                <div className="flex items-center gap-1.5">
                  <span>GST %:</span>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={Number(editing.gst_rate ?? 18)}
                    onChange={(e) =>
                      setEditing({ ...editing, gst_rate: Number(e.target.value) })
                    }
                    className="w-16 h-7 px-2 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <CustomButton variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                disabled={busy}
                onClick={async () => {
                  const ok = await callAction(
                    "save_plan",
                    {
                      id: editing.id,
                      slug: editing.slug,
                      name: editing.name,
                      short_description: editing.short_description,
                      badge: editing.badge,
                      monthly_price: editing.monthly_price,
                      quarterly_price: editing.quarterly_price,
                      half_yearly_price: editing.half_yearly_price,
                      annual_price: editing.annual_price,
                      trial_days: editing.trial_days,
                      grace_days: editing.grace_days,
                      is_active: Boolean(editing.is_active),
                      is_recommended: Boolean(editing.is_recommended),
                      gst_enabled: Boolean(editing.gst_enabled),
                      gst_rate: Number(editing.gst_rate ?? 18),
                    },
                    "Plan saved & synced"
                  );
                  if (ok) setEditing(null);
                }}
              >
                Save Plan
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </div>
  );
}

export function FeaturesSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const { plans, features } = snapshot.plansData;
  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?.id || "");
  const plan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  const [draft, setDraft] = useState<
    Record<string, { enabled: boolean; limit_value: number | null }>
  >({});

  const getVal = (code: string) => {
    if (draft[code]) return draft[code];
    const ent = plan?.entitlements.find((e) => e.feature_code === code);
    return {
      enabled: ent ? Boolean(ent.enabled) : false,
      limit_value: ent ? ent.limit_value : null,
    };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#3478F6]" />
          <select
            value={plan?.id || ""}
            onChange={(e) => {
              setSelectedPlanId(e.target.value);
              setDraft({});
            }}
            className="h-10 px-3 rounded-xl border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.slug})
              </option>
            ))}
          </select>
        </div>
        {plan && (
          <CustomButton
            disabled={busy}
            onClick={() => {
              const entitlements = features.map((f) => {
                const v = getVal(f.code);
                return {
                  feature_code: f.code,
                  enabled: v.enabled,
                  limit_value: v.limit_value,
                };
              });
              callAction(
                "save_plan",
                {
                  id: plan.id,
                  slug: plan.slug,
                  name: plan.name,
                  short_description: plan.short_description,
                  badge: plan.badge,
                  monthly_price: plan.monthly_price,
                  quarterly_price: plan.quarterly_price,
                  half_yearly_price: plan.half_yearly_price,
                  annual_price: plan.annual_price,
                  trial_days: plan.trial_days,
                  grace_days: plan.grace_days,
                  is_active: Boolean(plan.is_active),
                  is_recommended: Boolean(plan.is_recommended),
                  entitlements,
                },
                `Entitlements updated for ${plan.name}`
              );
            }}
          >
            Save Feature Matrix
          </CustomButton>
        )}
      </div>

      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Feature</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Enabled</th>
              <th className="py-3 px-4">Numeric Limit (blank = Unlimited)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
            {features.map((f) => {
              const val = getVal(f.code);
              return (
                <tr key={f.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#101828] dark:text-slate-100">{f.name}</p>
                    <p className="text-[11px] font-mono text-[#667085]">{f.code}</p>
                  </td>
                  <td className="py-3 px-4 capitalize">{f.category}</td>
                  <td className="py-3 px-4">
                    <CustomBadge tone="neutral">{f.value_type}</CustomBadge>
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={val.enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [f.code]: { ...val, enabled: e.target.checked },
                        }))
                      }
                    />
                  </td>
                  <td className="py-3 px-4">
                    {f.value_type === "boolean" ? (
                      <span className="text-[#667085]">Boolean toggle</span>
                    ) : (
                      <input
                        type="number"
                        placeholder="Unlimited"
                        value={val.limit_value ?? ""}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            [f.code]: {
                              ...val,
                              limit_value:
                                e.target.value === "" ? null : Number(e.target.value),
                            },
                          }))
                        }
                        className="w-32 h-8 px-2 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CouponsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  const [editing, setEditing] = useState<Partial<SuCoupon> | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#667085] dark:text-slate-400">
          Create percentage, fixed, promo-price, or trial-extension coupons enforced atomically at checkout.
        </p>
        <CustomButton
          onClick={() =>
            setEditing({
              code: "",
              name: "",
              description: "",
              discount_type: "percentage",
              discount_value: 20,
              max_discount_cap: 500,
              min_order_amount: 0,
              max_redemptions: 100,
              max_per_business: 1,
              expiry_date: "",
              is_active: 1,
            })
          }
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4" />
            Create Coupon
          </span>
        </CustomButton>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Discount</th>
              <th className="py-3 px-4">Redemptions</th>
              <th className="py-3 px-4">Expiry</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
            {snapshot.coupons.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#667085]">
                  No promotional coupons created yet.
                </td>
              </tr>
            ) : (
              snapshot.coupons.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 font-mono font-bold text-[#3478F6]">
                      <Tag className="h-3.5 w-3.5" />
                      {c.code}
                    </div>
                    <p className="text-[11px] text-[#667085]">{c.name}</p>
                  </td>
                  <td className="py-3 px-4">
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}% off`
                      : c.discount_type === "fixed"
                      ? `${fmtInr(c.discount_value)} off`
                      : c.discount_type === "promo_price"
                      ? `Flat ${fmtInr(c.discount_value)}`
                      : `+${c.discount_value} trial days`}
                    {c.max_discount_cap ? ` (cap ${fmtInr(c.max_discount_cap)})` : ""}
                  </td>
                  <td className="py-3 px-4">
                    {c.redeemed_count} / {c.max_redemptions ?? "∞"}
                  </td>
                  <td className="py-3 px-4">{c.expiry_date || "No expiry"}</td>
                  <td className="py-3 px-4">
                    <CustomBadge tone={c.is_active ? "green" : "red"}>
                      {c.is_active ? "Active" : "Disabled"}
                    </CustomBadge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <CustomButton
                      size="sm"
                      variant="secondary"
                      onClick={() => setEditing(c)}
                    >
                      Edit
                    </CustomButton>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <CustomModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Coupon ${editing.code}` : "Create Promotional Coupon"}
      >
        {editing && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Coupon Code</label>
                <input
                  value={editing.code || ""}
                  disabled={Boolean(editing.id)}
                  onChange={(e) =>
                    setEditing({ ...editing, code: e.target.value.toUpperCase() })
                  }
                  placeholder="VYAPAR20"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono uppercase"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Campaign Name</label>
                <input
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="Launch 20% Off"
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Discount Type</label>
                <select
                  value={editing.discount_type || "percentage"}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      discount_type: e.target.value as SuCoupon["discount_type"],
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (₹)</option>
                  <option value="promo_price">Promo Override Price (₹)</option>
                  <option value="trial_extension">Trial Extension (Days)</option>
                </select>
              </div>
              <div>
                <label className="font-medium block mb-1">Discount Value</label>
                <input
                  type="number"
                  value={Number(editing.discount_value ?? 0)}
                  onChange={(e) =>
                    setEditing({ ...editing, discount_value: Number(e.target.value) })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="font-medium block mb-1">Max Cap (₹)</label>
                <input
                  type="number"
                  value={editing.max_discount_cap ?? ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      max_discount_cap: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Max Total Uses</label>
                <input
                  type="number"
                  value={editing.max_redemptions ?? ""}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      max_redemptions: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-medium block mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={(editing.expiry_date || "").slice(0, 10)}
                  onChange={(e) =>
                    setEditing({ ...editing, expiry_date: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={Boolean(editing.is_active ?? 1)}
                onChange={(e) =>
                  setEditing({ ...editing, is_active: e.target.checked ? 1 : 0 })
                }
              />
              Coupon Active
            </label>
            <div className="flex justify-end gap-2 pt-3">
              <CustomButton variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </CustomButton>
              <CustomButton
                disabled={busy}
                onClick={async () => {
                  const ok = await callAction(
                    "save_coupon",
                    {
                      id: editing.id,
                      code: editing.code,
                      name: editing.name,
                      description: editing.description,
                      discount_type: editing.discount_type,
                      discount_value: editing.discount_value,
                      max_discount_cap: editing.max_discount_cap,
                      min_order_amount: editing.min_order_amount,
                      max_redemptions: editing.max_redemptions,
                      max_per_business: editing.max_per_business ?? 1,
                      expiry_date: editing.expiry_date || undefined,
                      is_active: Boolean(editing.is_active ?? 1),
                    },
                    "Coupon saved"
                  );
                  if (ok) setEditing(null);
                }}
              >
                Save Coupon
              </CustomButton>
            </div>
          </div>
        )}
      </CustomModal>
    </div>
  );
}

export function SubscriptionsSection({
  snapshot,
  callAction,
  busy,
}: {
  snapshot: SuControlSnapshot;
  callAction: SuActionCaller;
  busy: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[#EAECF0] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-xs">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#F9FAFB] dark:bg-slate-800/60 text-[#667085] uppercase border-b border-[#EAECF0] dark:border-slate-800">
          <tr>
            <th className="py-3 px-4">Business</th>
            <th className="py-3 px-4">Plan</th>
            <th className="py-3 px-4">Status</th>
            <th className="py-3 px-4">Trial / Plan Expiry</th>
            <th className="py-3 px-4 text-right">Quick Lifecycle Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F2F4F7] dark:divide-slate-800">
          {snapshot.businesses.map((b) => (
            <tr key={b.id}>
              <td className="py-3 px-4 font-medium text-[#101828] dark:text-slate-100">
                {b.name}
              </td>
              <td className="py-3 px-4">
                <CustomBadge tone="blue">{b.subscription_plan}</CustomBadge>
              </td>
              <td className="py-3 px-4">
                <CustomBadge
                  tone={
                    b.subscription_status === "active"
                      ? "green"
                      : b.subscription_status === "trialing"
                      ? "purple"
                      : "red"
                  }
                >
                  {b.subscription_status}
                </CustomBadge>
              </td>
              <td className="py-3 px-4 text-[#667085]">
                {(b.plan_expires_at || b.trial_ends_at || "—").slice(0, 10)}
              </td>
              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                <CustomButton
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      "business_action",
                      { businessId: b.id, subAction: "extend", days: 30 },
                      `Extended ${b.name} by 30 days`
                    )
                  }
                >
                  +30d
                </CustomButton>
                <CustomButton
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      "business_action",
                      {
                        businessId: b.id,
                        subAction: "assign_plan",
                        planSlug: "pro_999",
                        days: 30,
                      },
                      `Upgraded ${b.name} to Pro`
                    )
                  }
                >
                  Set Pro
                </CustomButton>
                <CustomButton
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      "business_action",
                      { businessId: b.id, subAction: "cancel", reason: "Cancelled in Sub Manager" },
                      `Cancelled ${b.name}`
                    )
                  }
                >
                  Cancel
                </CustomButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
