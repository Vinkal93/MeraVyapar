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
  | "gst:manage_settings"
  | "gst:manage_rules"
  | "gst:manage_itc"
  | "gst:export"
  | "gst:einvoice"
  | "gst:eway_bill"
  | "settings:view"
  | "settings:manage"
  | "settings:manage_staff"
  | "settings:manage_security"
  | "settings:manage_backup"
  | "settings:manage_billing"
  | "accounts:view"
  | "accounts:manage_masters"
  | "accounts:create_voucher"
  | "accounts:reverse_voucher"
  | "accounts:reconcile"
  | "accounts:view_reports"
  | "company:view"
  | "company:manage_branches"
  | "company:manage_transfers"
  | "company:approve_transfers"
  | "company:manage_warehouse";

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
  "gst:manage_settings",
  "gst:manage_rules",
  "gst:manage_itc",
  "gst:export",
  "gst:einvoice",
  "gst:eway_bill",
  "settings:view",
  "settings:manage",
  "settings:manage_staff",
  "settings:manage_security",
  "settings:manage_backup",
  "settings:manage_billing",
  "accounts:view",
  "accounts:manage_masters",
  "accounts:create_voucher",
  "accounts:reverse_voucher",
  "accounts:reconcile",
  "accounts:view_reports",
  "company:view",
  "company:manage_branches",
  "company:manage_transfers",
  "company:approve_transfers",
  "company:manage_warehouse",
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
    "gst:manage_itc",
    "gst:export",
    "settings:view",
    "accounts:view",
    "accounts:create_voucher",
    "accounts:reconcile",
    "accounts:view_reports",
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
