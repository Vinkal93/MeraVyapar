import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SuppliersClient } from "@/components/suppliers/suppliers-client";
import { assertPermission, requireSession } from "@/lib/auth";
import { getSuppliers, getSupplierSummary } from "@/lib/supplier-service";

export default async function SuppliersPage() {
  await connection();
  const session = await requireSession();
  if (!assertPermission(session, "suppliers:view")) {
    redirect("/dashboard");
  }

  const bizId = session.activeBusiness.id;
  const summary = getSupplierSummary(bizId);
  const list = getSuppliers(bizId, { page: 1, pageSize: 10 });

  return (
    <SuppliersClient
      session={session}
      initialData={{
        summary,
        ...list,
      }}
    />
  );
}
