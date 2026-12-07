"use client";

import { useState } from "react";
import { AlertTriangle, Download, KeyRound, LogOut, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import {
  CustomBadge,
  CustomButton,
  CustomTable,
} from "@/components/ui/primitives";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { CustomModal, useToast } from "@/components/ui/custom-modal";
import type { BusinessRole } from "@/lib/permissions";

export function StaffPanel({
  initialStaff,
  canManageStaff,
}: {
  initialStaff: Array<Record<string, unknown>>;
  canManageStaff: boolean;
}) {
  const { showToast } = useToast();
  const [staff, setStaff] = useState(initialStaff);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "cashier" as BusinessRole,
    tempPassword: "",
  });

  async function saveStaff() {
    const res = await fetch("/api/settings/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to save staff member", "error");
      return;
    }
    setStaff(d.items);
    setOpen(false);
    setForm({ name: "", email: "", role: "cashier", tempPassword: "" });
    showToast("Staff member saved.", "success");
  }

  async function toggleStatus(memberId: string, isActive: boolean) {
    const res = await fetch("/api/settings/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, isActive }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to update status", "error");
      return;
    }
    setStaff(d.items);
    showToast("Staff status updated.", "success");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033]">
            User, Staff & Role Management
          </h3>
          <p className="text-[12px] text-[#667085]">
            Role permissions are enforced on both backend APIs and UI.
          </p>
        </div>
        {canManageStaff ? (
          <CustomButton size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Invite / Add Staff
          </CustomButton>
        ) : null}
      </div>

      <CustomTable headers={["Name", "Email", "Role", "Status", "Action"]}>
        {staff.map((m) => (
          <tr key={String(m.id)}>
            <td className="px-4 py-3 font-medium text-[#172033]">{String(m.name)}</td>
            <td className="px-4 py-3 text-[13px] text-[#475467]">{String(m.email)}</td>
            <td className="px-4 py-3">
              <CustomBadge tone={m.role === "owner" ? "purple" : "blue"}>
                {String(m.role)}
              </CustomBadge>
            </td>
            <td className="px-4 py-3">
              <CustomBadge tone={m.is_active ? "green" : "red"}>
                {m.is_active ? "Active" : "Inactive"}
              </CustomBadge>
            </td>
            <td className="px-4 py-3">
              {canManageStaff && m.role !== "owner" ? (
                <button
                  type="button"
                  onClick={() => void toggleStatus(String(m.id), !Boolean(m.is_active))}
                  className="text-[12px] font-semibold text-[#3478F6] hover:underline"
                >
                  {m.is_active ? "Deactivate" : "Activate"}
                </button>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
      </CustomTable>

      <CustomModal open={open} onClose={() => setOpen(false)} title="Invite / Update Staff">
        <div className="space-y-3 text-[13px]">
          <div>
            <label className="mb-1 block text-[12px] font-medium">Full Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">Role</label>
            <CustomDropdown
              options={[
                { value: "admin", label: "Admin" },
                { value: "manager", label: "Manager" },
                { value: "cashier", label: "Cashier" },
                { value: "staff", label: "Staff" },
              ]}
              value={form.role}
              onChange={(v) => setForm({ ...form, role: v as BusinessRole })}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium">
              Initial Password (for new user)
            </label>
            <input
              type="password"
              value={form.tempPassword}
              onChange={(e) => setForm({ ...form, tempPassword: e.target.value })}
              className="h-9 w-full rounded-xl border border-[#EAECF0] px-3"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <CustomButton variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </CustomButton>
            <CustomButton onClick={() => void saveStaff()}>
              <Users className="h-3.5 w-3.5" />
              Save Staff
            </CustomButton>
          </div>
        </div>
      </CustomModal>
    </div>
  );
}

export function SecurityPanel({
  initialSessions,
}: {
  initialSessions: Array<Record<string, unknown>>;
}) {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState(initialSessions);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function handleChangePassword() {
    const res = await fetch("/api/settings/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "change_password",
        currentPassword,
        newPassword,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Password update failed", "error");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    showToast("Password updated and logged in audit trail.", "success");
  }

  async function handleRevokeOthers() {
    const res = await fetch("/api/settings/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke_other_sessions" }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to revoke sessions", "error");
      return;
    }
    setSessions(d.sessions);
    showToast(`Signed out ${d.revoked} other session(s).`, "success");
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        <h3 className="text-[15px] font-semibold text-[#172033]">
          Change Account Password
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (min 8 chars)"
            className="h-9 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-3 text-[13px]"
          />
        </div>
        <div className="mt-3">
          <CustomButton size="sm" onClick={() => void handleChangePassword()}>
            <KeyRound className="h-3.5 w-3.5" />
            Update Password
          </CustomButton>
        </div>
      </div>

      <div className="rounded-2xl border border-[#EAECF0] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#172033]">
              Active Sessions ({sessions.length})
            </h3>
            <p className="text-[12px] text-[#667085]">
              Manage active authenticated sessions across devices.
            </p>
          </div>
          <CustomButton size="sm" variant="secondary" onClick={() => void handleRevokeOthers()}>
            <LogOut className="h-3.5 w-3.5" />
            Logout Other Devices
          </CustomButton>
        </div>
        <CustomTable headers={["Session ID", "Started", "Expires", "Status"]}>
          {sessions.map((s) => (
            <tr key={String(s.id)}>
              <td className="px-4 py-3 font-mono text-[12px]">{String(s.id).slice(0, 14)}...</td>
              <td className="px-4 py-3 text-[12px] text-[#667085]">{String(s.created_at)}</td>
              <td className="px-4 py-3 text-[12px] text-[#667085]">{String(s.expires_at)}</td>
              <td className="px-4 py-3">
                <CustomBadge tone={s.is_current ? "green" : "blue"}>
                  {s.is_current ? "Current Session" : "Active"}
                </CustomBadge>
              </td>
            </tr>
          ))}
        </CustomTable>
      </div>
    </div>
  );
}

export function BackupPanel({
  initialBackups,
  canBackup,
}: {
  initialBackups: Array<Record<string, unknown>>;
  canBackup: boolean;
}) {
  const { showToast } = useToast();
  const [eraseModalOpen, setEraseModalOpen] = useState(false);
  const [eraseStep, setEraseStep] = useState<1 | 2>(1);
  const [ackChecked, setAckChecked] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const [erasing, setErasing] = useState(false);

  const handleEraseEverything = async () => {
    setErasing(true);
    try {
      const res = await fetch("/api/settings/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "erase_everything",
          confirmText: confirmInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to erase business data.", "error");
        return;
      }
      showToast("All business data erased. Redirecting to store setup onboarding...", "success");
      setEraseModalOpen(false);
      window.location.href = "/onboarding";
    } finally {
      setErasing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-5">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033]">
            Business Data Export & Backup History
          </h3>
          <p className="text-[12px] text-[#667085]">
            Downloads a real JSON snapshot of your business profile, preferences, products, parties, and invoices.
          </p>
        </div>
        {canBackup ? (
          <a
            href="/api/settings/backup?download=json"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#172033] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Full JSON Backup
          </a>
        ) : null}
      </div>

      <CustomTable headers={["Backup ID", "Type", "Records", "Created By", "Date", "Status"]}>
        {initialBackups.length === 0 ? (
          <tr>
            <td colSpan={6} className="px-4 py-6 text-center text-[13px] text-[#98A2B3]">
              No backups exported yet.
            </td>
          </tr>
        ) : (
          initialBackups.map((b) => (
            <tr key={String(b.id)}>
              <td className="px-4 py-3 font-mono text-[12px]">{String(b.id).slice(0, 14)}...</td>
              <td className="px-4 py-3">{String(b.export_type)}</td>
              <td className="px-4 py-3">{Number(b.record_count)}</td>
              <td className="px-4 py-3">{String(b.created_by_name || "—")}</td>
              <td className="px-4 py-3 text-[12px] text-[#667085]">{String(b.created_at)}</td>
              <td className="px-4 py-3">
                <CustomBadge tone="green">{String(b.status)}</CustomBadge>
              </td>
            </tr>
          ))
        )}
      </CustomTable>

      {canBackup && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-[14px] font-bold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Danger Zone — Erase Everything &amp; Reset Store Setup
              </h4>
              <p className="text-[12px] text-[#667085] mt-0.5">
                Permanently deletes all invoices, purchases, stock items, units, parties, ledgers, quotations, and follow-ups for this business and restarts store setup from Onboarding.
              </p>
            </div>
            <CustomButton
              variant="secondary"
              onClick={() => {
                setEraseStep(1);
                setAckChecked(false);
                setConfirmInput("");
                setEraseModalOpen(true);
              }}
              className="border-rose-300 bg-rose-600 text-white hover:bg-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> Erase Everything
            </CustomButton>
          </div>
        </div>
      )}

      <CustomModal
        open={eraseModalOpen}
        onClose={() => !erasing && setEraseModalOpen(false)}
        title="Erase All Business Data & Restart Onboarding"
        subtitle="Multi-step irreversible action verification"
      >
        <div className="space-y-4 text-xs">
          {eraseStep === 1 ? (
            <>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800 space-y-1">
                <p className="font-bold">Step 1 of 2: Review what will be permanently erased</p>
                <p>• All Sales Invoices, Purchase Bills, Quotations &amp; Payment Follow-ups</p>
                <p>• All Products, Stock Groups, Categories, Units &amp; Stock Movements</p>
                <p>• All Customers, Suppliers, Ledger Entries &amp; Custom Reports</p>
                <p>• Store setup will reset to initial Onboarding</p>
              </div>
              <label className="flex items-start gap-2 font-medium text-[#172033] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ackChecked}
                  onChange={(e) => setAckChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-rose-600"
                />
                <span>I understand that all current business records will be permanently deleted and cannot be recovered without a JSON backup.</span>
              </label>
              <div className="flex justify-end gap-2">
                <CustomButton variant="secondary" onClick={() => setEraseModalOpen(false)}>Cancel</CustomButton>
                <CustomButton disabled={!ackChecked} onClick={() => setEraseStep(2)}>
                  Continue to Final Confirmation →
                </CustomButton>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                <strong>Step 2 of 2: Final Confirmation</strong> — Type <span className="font-mono font-bold">ERASE EVERYTHING</span> below to permanently wipe all data and restart onboarding.
              </div>
              <input
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="Type ERASE EVERYTHING"
                className="h-10 w-full rounded-xl border border-rose-300 px-3 font-mono"
              />
              <div className="flex justify-end gap-2">
                <CustomButton variant="secondary" disabled={erasing} onClick={() => setEraseStep(1)}>Back</CustomButton>
                <CustomButton
                  disabled={erasing || confirmInput.trim().toUpperCase() !== "ERASE EVERYTHING"}
                  onClick={() => void handleEraseEverything()}
                  className="bg-rose-600 text-white hover:bg-rose-700"
                >
                  {erasing ? "Erasing..." : "Confirm & Erase Everything"}
                </CustomButton>
              </div>
            </>
          )}
        </div>
      </CustomModal>
    </div>
  );
}

export function SubscriptionPanel({
  subscription,
}: {
  subscription: {
    plan: string;
    status: string;
    startedAt: unknown;
    limits: { products: number | string; invoices: number | string; staff: number };
    usage: { products: number; invoices: number; staff: number };
    billingIntegrationConfigured: boolean;
  };
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] pb-4">
        <div>
          <h3 className="text-[15px] font-semibold text-[#172033]">
            Current Plan & Live Usage
          </h3>
          <p className="text-[12px] text-[#667085]">
            Connected to Mera Vyapar workspace entitlements.
          </p>
        </div>
        <CustomBadge tone={subscription.plan === "pro" || subscription.plan === "pro_999" ? "purple" : "blue"}>
          {subscription.plan.toUpperCase()} PLAN ({subscription.status})
        </CustomBadge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] p-4">
        <div>
          <p className="text-[13px] font-semibold text-[#172033]">
            Upgrade or Switch Plan (Razorpay)
          </p>
          <p className="text-[12px] text-[#667085]">
            Choose Starter (₹499/mo Without GST) or Pro (₹999/mo With GST & All Reports).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CustomButton
            size="sm"
            onClick={() => {
              window.dispatchEvent(new CustomEvent("mv:open-plans"));
            }}
          >
            Upgrade / Switch Plan
          </CustomButton>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[#F7F8FA] p-4">
          <p className="text-[12px] text-[#667085]">Active Products</p>
          <p className="mt-1 text-[20px] font-bold text-[#172033]">
            {subscription.usage.products} / {subscription.limits.products}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8FA] p-4">
          <p className="text-[12px] text-[#667085]">Issued Invoices</p>
          <p className="mt-1 text-[20px] font-bold text-[#172033]">
            {subscription.usage.invoices} / {subscription.limits.invoices}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F8FA] p-4">
          <p className="text-[12px] text-[#667085]">Active Staff</p>
          <p className="mt-1 text-[20px] font-bold text-[#172033]">
            {subscription.usage.staff} / {subscription.limits.staff}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[#EAECF0] bg-[#F7F8FA] px-4 py-3 text-[12px] text-[#475467]">
        <ShieldCheck className="h-4 w-4 text-[#3478F6]" />
        {subscription.billingIntegrationConfigured
          ? "Payment gateway connected for plan upgrades."
          : "Self-serve billing gateway (Razorpay/Stripe) is not configured in this environment. Contact support to upgrade or modify plan entitlements."}
      </div>
    </div>
  );
}
