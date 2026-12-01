import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import { formatRoleLabel } from "@/lib/permissions";
import {
  CustomBadge,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function SettingsPage() {
  const session = await requireSession();
  if (!assertPermission(session, "settings:manage")) redirect("/dashboard");

  return (
    <PageContainer>
      <PageHeading
        title="Business Settings"
        subtitle="Manage your active business profile and subscription plan"
      />

      <div className="max-w-2xl space-y-4 rounded-2xl border border-[#EAECF0] bg-white p-6">
        <div className="flex items-center justify-between border-b border-[#EAECF0] pb-4">
          <div>
            <p className="text-[12px] text-[#667085]">Active Business</p>
            <p className="text-[16px] font-bold text-[#172033]">
              {session.activeBusiness.name}
            </p>
          </div>
          <CustomBadge tone={session.activeBusiness.plan === "pro" ? "purple" : "blue"}>
            {session.activeBusiness.plan.toUpperCase()} PLAN
          </CustomBadge>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-[13px]">
          <div>
            <p className="text-[#667085]">GSTIN</p>
            <p className="font-semibold text-[#172033]">
              {session.activeBusiness.gstin ?? "Not configured"}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Your Role</p>
            <p className="font-semibold text-[#172033]">
              {formatRoleLabel(session.activeBusiness.role)}
            </p>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
