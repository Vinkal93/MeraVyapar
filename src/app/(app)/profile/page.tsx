import { Suspense } from "react";
import AppLoading from "../loading";
import { requireSession } from "@/lib/auth";
import { formatRoleLabel } from "@/lib/permissions";
import {
  CustomAvatar,
  CustomBadge,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

async function ProfileContent() {
  const session = await requireSession();

  return (
    <PageContainer>
      <PageHeading
        title="My Profile"
        subtitle="Account and business access details"
      />

      <div className="max-w-xl rounded-2xl border border-[#EAECF0] bg-white p-6">
        <div className="flex items-center gap-4">
          <CustomAvatar name={session.user.name} size="lg" />
          <div>
            <h2 className="text-lg font-bold text-[#172033]">
              {session.user.name}
            </h2>
            <p className="text-[13px] text-[#667085]">{session.user.email}</p>
          </div>
        </div>

        <div className="mt-6 border-t border-[#EAECF0] pt-4">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#98A2B3]">
            Businesses ({session.businesses.length})
          </p>
          <ul className="mt-3 space-y-2">
            {session.businesses.map((biz) => (
              <li
                key={biz.id}
                className="flex items-center justify-between rounded-xl border border-[#EAECF0] px-3.5 py-2.5 text-[13px]"
              >
                <span className="font-semibold text-[#172033]">{biz.name}</span>
                <CustomBadge tone={biz.id === session.activeBusiness.id ? "blue" : "neutral"}>
                  {formatRoleLabel(biz.role)}
                </CustomBadge>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PageContainer>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<AppLoading />}>
      <ProfileContent />
    </Suspense>
  );
}
