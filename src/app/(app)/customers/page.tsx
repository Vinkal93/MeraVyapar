import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CustomersClient } from "@/components/customers/customers-client";
import { assertPermission, requireSession } from "@/lib/auth";
import { getCustomers, getCustomerSummary } from "@/lib/customer-service";

export default async function CustomersPage() {
  await connection();
  const session = await requireSession();
  if (!assertPermission(session, "customers:view")) {
    redirect("/dashboard");
  }

  const bizId = session.activeBusiness.id;
  const summary = getCustomerSummary(bizId);
  const list = getCustomers(bizId, { page: 1, pageSize: 10 });

  return (
    <CustomersClient
      session={session}
      initialData={{
        summary,
        ...list,
      }}
    />
  );
}
