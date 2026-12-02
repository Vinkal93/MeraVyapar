import { Suspense } from "react";
import { connection } from "next/server";
import { SuPortalClient } from "@/components/su/su-portal-client";
import {
  getRazorpayConfigForAdmin,
  getSuperAdminSession,
  listPlatformBusinessesAndPayments,
} from "@/lib/su-service";

async function SuContent() {
  await connection();
  const su = await getSuperAdminSession();
  if (!su) {
    return <SuPortalClient initialSessionEmail={null} initialData={null} />;
  }

  const razorpay = getRazorpayConfigForAdmin();
  const lists = listPlatformBusinessesAndPayments();
  return (
    <SuPortalClient
      initialSessionEmail={su.email}
      initialData={{
        adminEmail: su.email,
        razorpay,
        ...lists,
      }}
    />
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-sm text-[#667085]">
          Loading Super Admin Console...
        </div>
      }
    >
      <SuContent />
    </Suspense>
  );
}
