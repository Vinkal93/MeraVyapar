import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  CustomTable,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function SuppliersPage() {
  const session = await requireSession();
  if (!assertPermission(session, "suppliers:view")) redirect("/dashboard");

  const db = getDb();
  const suppliers = db
    .prepare(
      `SELECT id, name, phone, email, gstin, balance
       FROM suppliers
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
        title="Suppliers"
        subtitle={`Supplier directory for ${session.activeBusiness.name}`}
      />
      {suppliers.length === 0 ? (
        <EmptyState
          title="No suppliers yet"
          description="Add a supplier from Quick Actions on the Dashboard."
        />
      ) : (
        <CustomTable headers={["Name", "Phone", "Email", "GSTIN", "Payable"]}>
          {suppliers.map((s) => (
            <tr key={s.id} className="hover:bg-[#F7F8FA]/60">
              <td className="px-4 py-3 font-semibold">{s.name}</td>
              <td className="px-4 py-3 text-[#667085]">{s.phone ?? "—"}</td>
              <td className="px-4 py-3 text-[#667085]">{s.email ?? "—"}</td>
              <td className="px-4 py-3 text-[#667085]">{s.gstin ?? "—"}</td>
              <td className="px-4 py-3 font-semibold">
                ₹{s.balance.toLocaleString("en-IN")}
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </PageContainer>
  );
}
