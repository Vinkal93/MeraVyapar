import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AppLayout } from "@/components/app/app-layout";
import { requireSession } from "@/lib/auth";
import { getSubscriptionState } from "@/lib/billing-service";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const subscription = getSubscriptionState(session.activeBusiness.id);
  return (
    <AppLayout session={session} subscription={subscription}>
      {children}
    </AppLayout>
  );
}

export default function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center text-sm text-[#667085]">
          Loading workspace...
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
