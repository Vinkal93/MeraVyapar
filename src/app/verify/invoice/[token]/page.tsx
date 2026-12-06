import { Suspense } from "react";
import { InvoiceVerifyClient } from "@/components/verify/invoice-verify-client";

async function VerifyContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InvoiceVerifyClient initialToken={token} />;
}

export default function VerifyInvoiceTokenPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading verification...</div>}>
      <VerifyContent params={params} />
    </Suspense>
  );
}
