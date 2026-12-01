import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  CustomTable,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function GstTaxPage() {
  const session = await requireSession();
  if (!assertPermission(session, "gst:view")) redirect("/dashboard");

  const db = getDb();
  const taxSummary = db
    .prepare(
      `SELECT
         COALESCE(SUM(subtotal), 0) as taxable_value,
         COALESCE(SUM(tax_amount), 0) as total_gst,
         COALESCE(SUM(total_amount), 0) as gross_total
       FROM sales_invoices
       WHERE business_id = ? AND status = 'confirmed'`
    )
    .get(session.activeBusiness.id) as {
    taxable_value: number;
    total_gst: number;
    gross_total: number;
  };

  return (
    <PageContainer>
      <PageHeading
        title="GST & Tax Summary"
        subtitle={`Output GST summary for ${session.activeBusiness.name}${
          session.activeBusiness.gstin ? ` • GSTIN: ${session.activeBusiness.gstin}` : ""
        }`}
      />
      <CustomTable headers={["Taxable Value", "Output GST", "Gross Invoiced"]}>
        <tr>
          <td className="px-4 py-4 font-semibold">
            ₹{taxSummary.taxable_value.toLocaleString("en-IN")}
          </td>
          <td className="px-4 py-4 font-semibold text-[#3478F6]">
            ₹{taxSummary.total_gst.toLocaleString("en-IN")}
          </td>
          <td className="px-4 py-4 font-bold">
            ₹{taxSummary.gross_total.toLocaleString("en-IN")}
          </td>
        </tr>
      </CustomTable>
    </PageContainer>
  );
}
