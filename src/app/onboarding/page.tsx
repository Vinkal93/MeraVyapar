import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { getGstConfig } from "@/lib/gst-service";
import { getBusinessProfile } from "@/lib/settings-service";
import { OnboardingClient } from "@/components/auth/onboarding-client";

export const metadata: Metadata = {
  title: "Business Onboarding",
  robots: { index: false, follow: false },
};

async function OnboardingContent() {
  await connection();
  const session = await requireSession();
  const profile = getBusinessProfile(session.activeBusiness.id);
  const gstConfig = getGstConfig(session.activeBusiness.id) as unknown as Record<string, unknown>;

  return <OnboardingClient initialProfile={profile} initialGstConfig={gstConfig} />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingContent />
    </Suspense>
  );
}
