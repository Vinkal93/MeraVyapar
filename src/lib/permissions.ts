export type BusinessRole = "owner" | "admin" | "manager" | "cashier" | "staff";

export type Permission =
  | "dashboard:view"
  | "sales:view"
  | "sales:create"
  | "purchase:view"
  | "purchase:create"
  | "inventory:view"
  | "inventory:manage"
  | "customers:view"
  | "customers:manage"
  | "suppliers:view"
  | "suppliers:manage"
  | "reports:view"
  | "gst:view"
  | "settings:manage";

const ALL_PERMISSIONS: Permission[] = [
  "dashboard:view",
  "sales:view",
  "sales:create",
  "purchase:view",
  "purchase:create",
  "inventory:view",
  "inventory:manage",
  "customers:view",
  "customers:manage",
  "suppliers:view",
  "suppliers:manage",
  "reports:view",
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
    "purchase:view",
    "purchase:create",
    "inventory:view",
    "inventory:manage",
    "customers:view",
    "customers:manage",
    "suppliers:view",
    "suppliers:manage",
    "reports:view",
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
    "customers:view",
  ],
};

export function hasPermission(role: BusinessRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function formatRoleLabel(role: BusinessRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}
