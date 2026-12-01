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

export default async function SalesPage() {
  const session = await requireSession();
  if (!assertPermission(session, "sales:view")) redirect("/dashboard");

  const db = getDb();
  const invoices = db
    .prepare(
      `SELECT id, invoice_no, customer_name, status, subtotal, tax_amount, total_amount, invoice_date
       FROM sales_invoices
       WHERE business_id = ?
       ORDER BY invoice_date DESC, created_at DESC`
    )
    .all(session.activeBusiness.id) as Array<{
    id: string;
    invoice_no: string;
    customer_name: string;
    status: string;
    subtotal: number;
    tax_amount: number;
    total_amount: number;
    invoice_date: string;
  }>;

  return (
    <PageContainer>
      <PageHeading
        title="Sales Invoices"
        subtitle={`Confirmed and draft sales for ${session.activeBusiness.name}`}
      />
      {invoices.length === 0 ? (
        <EmptyState
          title="No sales invoices yet"
          description="Use Quick Actions on the Dashboard (or press F2) to create your first sale."
        />
      ) : (
        <CustomTable
          headers={["Invoice #", "Customer", "Date", "Subtotal", "GST", "Total", "Status"]}
        >
          {invoices.map((inv) => (
            <tr key={inv.id} className="hover:bg-[#F7F8FA]/60">
              <td className="px-4 py-3 font-semibold">{inv.invoice_no}</td>
              <td className="px-4 py-3">{inv.customer_name}</td>
              <td className="px-4 py-3 text-[#667085]">{inv.invoice_date}</td>
              <td className="px-4 py-3">₹{inv.subtotal.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3">₹{inv.tax_amount.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3 font-bold">₹{inv.total_amount.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3">
                <CustomBadge tone={inv.status === "confirmed" ? "green" : "neutral"}>
                  {inv.status}
                </CustomBadge>
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </PageContainer>
  );
}
