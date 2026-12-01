export type BusinessRole = "owner" | "admin" | "manager" | "cashier" | "staff";

export type Permission =
  | "dashboard:view"
  | "sales:view"
  | "sales:create"
  | "sales:discount"
  | "sales:price_override"
  | "sales:cancel"
  | "sales:return"
  | "sales:manage_payments"
  | "purchase:view"
  | "purchase:create"
  | "purchase:edit"
  | "purchase:delete"
  | "purchase:return"
  | "purchase:manage_payments"
  | "inventory:view"
  | "inventory:manage"
  | "inventory:create"
  | "inventory:update"
  | "inventory:delete"
  | "inventory:adjust_stock"
  | "inventory:import"
  | "inventory:export"
  | "inventory:view_cost"
  | "inventory:view_stock_history"
  | "customers:view"
  | "customers:manage"
  | "suppliers:view"
  | "suppliers:manage"
  | "suppliers:view_bank"
  | "purchase_orders:approve"
  | "reports:view"
  | "reports:financial"
  | "reports:export"
  | "audit:view"
  | "audit:view_staff"
  | "audit:view_sensitive"
  | "gst:view"
  | "settings:manage";

const ALL_PERMISSIONS: Permission[] = [
  "dashboard:view",
  "sales:view",
  "sales:create",
  "sales:discount",
  "sales:price_override",
  "sales:cancel",
  "sales:return",
  "sales:manage_payments",
  "purchase:view",
  "purchase:create",
  "purchase:edit",
  "purchase:delete",
  "purchase:return",
  "purchase:manage_payments",
  "inventory:view",
  "inventory:manage",
  "inventory:create",
  "inventory:update",
  "inventory:delete",
  "inventory:adjust_stock",
  "inventory:import",
  "inventory:export",
  "inventory:view_cost",
  "inventory:view_stock_history",
  "customers:view",
  "customers:manage",
  "suppliers:view",
  "suppliers:manage",
  "suppliers:view_bank",
  "purchase_orders:approve",
  "reports:view",
  "reports:financial",
  "reports:export",
  "audit:view",
  "audit:view_staff",
  "audit:view_sensitive",
  "gst:view",
  "settings:manage",
];

export const ROLE_PERMISSIONS: Record<BusinessRole, Permission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  manager: [
    "dashboard:view",
    "sales:view",
    "sales:create",
    "sales:discount",
    "sales:return",
    "purchase:view",
    "purchase:create",
    "purchase:edit",
    "purchase:return",
    "purchase:manage_payments",
    "inventory:view",
    "inventory:manage",
    "inventory:create",
    "inventory:update",
    "inventory:adjust_stock",
    "inventory:import",
    "inventory:export",
    "inventory:view_cost",
    "inventory:view_stock_history",
    "customers:view",
    "customers:manage",
    "suppliers:view",
    "suppliers:manage",
    "suppliers:view_bank",
    "purchase_orders:approve",
    "reports:view",
    "reports:financial",
    "reports:export",
    "audit:view",
    "audit:view_staff",
    "gst:view",
  ],
  cashier: [
    "dashboard:view",
    "sales:view",
    "sales:create",
    "inventory:view",
    "customers:view",
    "customers:manage",
  ],
  staff: [
    "dashboard:view",
    "sales:view",
    "inventory:view",
    "inventory:view_stock_history",
    "customers:view",
  ],
};

export function hasPermission(role: BusinessRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function formatRoleLabel(role: BusinessRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}
