import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  CustomBadge,
  CustomTable,
  EmptyState,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function PurchasePage() {
  const session = await requireSession();
  if (!assertPermission(session, "purchase:view")) redirect("/dashboard");

  const db = getDb();
  const purchases = db
    .prepare(
      `SELECT id, bill_no, supplier_name, status, total_amount, bill_date
       FROM purchase_invoices
       WHERE business_id = ?
       ORDER BY bill_date DESC, created_at DESC`
    )
    .all(session.activeBusiness.id) as Array<{
    id: string;
    bill_no: string;
    supplier_name: string;
    status: string;
    total_amount: number;
    bill_date: string;
  }>;

  return (
    <PageContainer>
      <PageHeading
        title="Purchase Bills"
        subtitle={`Supplier purchases for ${session.activeBusiness.name}`}
      />
      {purchases.length === 0 ? (
        <EmptyState
          title="No purchase bills yet"
          description="Use Quick Actions on the Dashboard (or press F3) to record a purchase."
        />
      ) : (
        <CustomTable headers={["Bill #", "Supplier", "Date", "Total", "Status"]}>
          {purchases.map((p) => (
            <tr key={p.id} className="hover:bg-[#F7F8FA]/60">
              <td className="px-4 py-3 font-semibold">{p.bill_no}</td>
              <td className="px-4 py-3">{p.supplier_name}</td>
              <td className="px-4 py-3 text-[#667085]">{p.bill_date}</td>
              <td className="px-4 py-3 font-bold">₹{p.total_amount.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3">
                <CustomBadge tone={p.status === "confirmed" ? "green" : "neutral"}>
                  {p.status}
                </CustomBadge>
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </PageContainer>
  );
}
