import { Suspense } from "react";
import { connection } from "next/server";
import { assertPermission, requireSession } from "@/lib/auth";
import { getGstConfig } from "@/lib/gst-service";
import {
  getBusinessPreferences,
  getBusinessProfile,
  getNotificationProviderStatus,
  getSubscriptionAndUsage,
  getUserPreferences,
  listActiveSessions,
  listBackups,
  listStaffMembers,
} from "@/lib/settings-service";
import { ErrorState, PageContainer } from "@/components/ui/primitives";
import { SettingsClient } from "@/components/settings/settings-client";

async function SettingsContent() {
  await connection();
  const ctx = await requireSession();

  if (!assertPermission(ctx, "settings:view")) {
    return (
      <PageContainer>
        <ErrorState message="Your role does not have permission to view Settings." />
      </PageContainer>
    );
  }

  const businessId = ctx.activeBusiness.id;

  return (
    <SettingsClient
      initialProfile={getBusinessProfile(businessId)}
      initialPreferences={getBusinessPreferences(businessId, false)}
      initialUserPreferences={getUserPreferences(ctx.user.id)}
      initialGstConfig={getGstConfig(businessId) as unknown as Record<string, unknown>}
      initialStaff={listStaffMembers(businessId)}
      initialSessions={listActiveSessions(ctx.user.id, ctx.sessionId)}
      initialBackups={listBackups(businessId)}
      notificationsStatus={getNotificationProviderStatus()}
      subscription={getSubscriptionAndUsage(businessId)}
      canManage={assertPermission(ctx, "settings:manage")}
      canManageStaff={assertPermission(ctx, "settings:manage_staff")}
      canBackup={assertPermission(ctx, "settings:manage_backup")}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[#667085] dark:text-slate-400">
          Loading Settings...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
