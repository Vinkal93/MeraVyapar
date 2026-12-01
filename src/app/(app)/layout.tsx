import { Suspense, type ReactNode } from "react";
import { AppLayout } from "@/components/app/app-layout";
import { requireSession } from "@/lib/auth";

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const session = await requireSession();
  return <AppLayout session={session}>{children}</AppLayout>;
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
