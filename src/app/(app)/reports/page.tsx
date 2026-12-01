import { redirect } from "next/navigation";
import { assertPermission, requireSession } from "@/lib/auth";
import {
  getDashboardSummary,
  getRecentActivities,
  getTopSellingProducts,
} from "@/lib/dashboard-service";
import {
  CustomTable,
  PageContainer,
  PageHeading,
} from "@/components/ui/primitives";

export default async function ReportsPage() {
  const session = await requireSession();
  if (!assertPermission(session, "reports:view")) redirect("/dashboard");

  const bizId = session.activeBusiness.id;
  const monthSummary = getDashboardSummary(bizId, "thisMonth");
  const topProducts = getTopSellingProducts(bizId, "thisMonth", undefined, undefined, 20);
  const activities = getRecentActivities(bizId, 25);

  return (
    <PageContainer>
      <PageHeading
        title="Reports & Activity Log"
        subtitle={`This month's validated performance for ${session.activeBusiness.name}`}
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-4">
          <p className="text-[12px] text-[#667085]">Monthly Sales</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            ₹{monthSummary.totalSales.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-4">
          <p className="text-[12px] text-[#667085]">Monthly Purchase</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            ₹{monthSummary.totalPurchase.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-4">
          <p className="text-[12px] text-[#667085]">Net Profit</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            ₹{monthSummary.netProfit.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-4">
          <p className="text-[12px] text-[#667085]">Confirmed Bills</p>
          <p className="mt-1 text-xl font-bold text-[#172033]">
            {monthSummary.totalBills}
          </p>
        </div>
      </div>

      <h2 className="mb-3 text-[15px] font-bold text-[#172033]">
        Product Sales Breakdown (This Month)
      </h2>
      <CustomTable headers={["Rank", "Product", "Qty Sold", "Net Sales"]}>
        {topProducts.map((p, i) => (
          <tr key={`${p.productName}-${i}`}>
            <td className="px-4 py-3 text-[#667085]">{i + 1}</td>
            <td className="px-4 py-3 font-semibold">{p.productName}</td>
            <td className="px-4 py-3">
              {p.totalQty} {p.unit}
            </td>
            <td className="px-4 py-3 font-bold">
              ₹{p.totalSales.toLocaleString("en-IN")}
            </td>
          </tr>
        ))}
      </CustomTable>

      <h2 className="mt-7 mb-3 text-[15px] font-bold text-[#172033]">
        Audit &amp; Activity Log
      </h2>
      <CustomTable headers={["Event", "Details", "Amount", "Timestamp"]}>
        {activities.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3 font-semibold">{a.title}</td>
            <td className="px-4 py-3">{a.entity_name}</td>
            <td className="px-4 py-3">
              {a.amount !== null ? `₹${a.amount.toLocaleString("en-IN")}` : "—"}
            </td>
            <td className="px-4 py-3 text-[#667085]">{a.created_at}</td>
          </tr>
        ))}
      </CustomTable>
    </PageContainer>
  );
}
