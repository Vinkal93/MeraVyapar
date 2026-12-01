import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  CustomTable,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function CustomersPage() {
  const session = await requireSession();
  if (!assertPermission(session, "customers:view")) redirect("/dashboard");

  const db = getDb();
  const customers = db
    .prepare(
      `SELECT id, name, phone, email, gstin, balance
       FROM customers
       WHERE business_id = ?
       ORDER BY name ASC`
    )
    .all(session.activeBusiness.id) as Array<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    balance: number;
  }>;

  return (
    <PageContainer>
      <PageHeading
        title="Customers"
        subtitle={`Customer directory for ${session.activeBusiness.name}`}
      />
      {customers.length === 0 ? (
        <EmptyState
          title="No customers yet"
          description="Add a customer from Quick Actions on the Dashboard."
        />
      ) : (
        <CustomTable headers={["Name", "Phone", "Email", "GSTIN", "Balance"]}>
          {customers.map((c) => (
            <tr key={c.id} className="hover:bg-[#F7F8FA]/60">
              <td className="px-4 py-3 font-semibold">{c.name}</td>
              <td className="px-4 py-3 text-[#667085]">{c.phone ?? "—"}</td>
              <td className="px-4 py-3 text-[#667085]">{c.email ?? "—"}</td>
              <td className="px-4 py-3 text-[#667085]">{c.gstin ?? "—"}</td>
              <td className="px-4 py-3 font-semibold">
                ₹{c.balance.toLocaleString("en-IN")}
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </PageContainer>
  );
}
