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

export default async function InventoryPage() {
  const session = await requireSession();
  if (!assertPermission(session, "inventory:view")) redirect("/dashboard");

  const db = getDb();
  const products = db
    .prepare(
      `SELECT id, name, sku, unit, sale_price, cost_price, gst_rate, stock_qty
       FROM products
       WHERE business_id = ? AND is_active = 1
       ORDER BY name ASC`
    )
    .all(session.activeBusiness.id) as Array<{
    id: string;
    name: string;
    sku: string;
    unit: string;
    sale_price: number;
    cost_price: number;
    gst_rate: number;
    stock_qty: number;
  }>;

  return (
    <PageContainer>
      <PageHeading
        title="Inventory & Stock"
        subtitle={`${products.length} active SKUs in ${session.activeBusiness.name}`}
      />
      {products.length === 0 ? (
        <EmptyState
          title="No products in inventory"
          description="Add your first product from Quick Actions on the Dashboard."
        />
      ) : (
        <CustomTable
          headers={["Product", "SKU", "Sale Price", "Cost Price", "GST", "In Stock"]}
        >
          {products.map((p) => (
            <tr key={p.id} className="hover:bg-[#F7F8FA]/60">
              <td className="px-4 py-3 font-semibold">{p.name}</td>
              <td className="px-4 py-3 text-[#667085]">{p.sku}</td>
              <td className="px-4 py-3">₹{p.sale_price.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3">₹{p.cost_price.toLocaleString("en-IN")}</td>
              <td className="px-4 py-3">{p.gst_rate}%</td>
              <td className="px-4 py-3">
                <CustomBadge tone={p.stock_qty < 20 ? "orange" : "green"}>
                  {p.stock_qty} {p.unit}
                </CustomBadge>
              </td>
            </tr>
          ))}
        </CustomTable>
      )}
    </PageContainer>
  );
}
