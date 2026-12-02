import { NextRequest, NextResponse } from "next/server";
import {
  getSuperAdminSession,
  saveRazorpayConfig,
  testRazorpayConnection,
} from "@/lib/su-service";
import {
  buildFullSuControlSnapshot,
  createPlatformBusiness,
  performBusinessAdminAction,
  refundPlatformPayment,
  replyAndUpdateTicket,
  saveAddon,
  saveAnnouncement,
  saveCoupon,
  savePlan,
  savePlatformSettingsMap,
  saveRateLimitPolicy,
  saveUsageOverride,
  togglePlatformUserStatus,
} from "@/lib/su-control-service";

export async function GET() {
  const su = await getSuperAdminSession();
  if (!su) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json(buildFullSuControlSnapshot(su.email));
}

export async function POST(req: NextRequest) {
  const su = await getSuperAdminSession();
  if (!su) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    switch (action) {
      case "create_business": {
        const created = createPlatformBusiness(su.email, {
          businessName: String(body.businessName || ""),
          ownerName: String(body.ownerName || ""),
          email: String(body.email || ""),
          password: String(body.password || ""),
          phone: body.phone ? String(body.phone) : undefined,
          gstin: body.gstin ? String(body.gstin) : undefined,
          businessType: body.businessType ? String(body.businessType) : undefined,
          city: body.city ? String(body.city) : undefined,
          state: body.state ? String(body.state) : undefined,
          planSlug: body.planSlug ? String(body.planSlug) : undefined,
          days: body.days !== undefined ? Number(body.days) : undefined,
        });
        return NextResponse.json({
          success: true,
          created,
          snapshot: buildFullSuControlSnapshot(su.email),
        });
      }

      case "business_action": {
        const rawSub = String(body.subAction || "");
        const mappedAction =
          rawSub === "extend"
            ? "extend_days"
            : rawSub === "grant_trial"
            ? "assign_plan"
            : rawSub === "cancel"
            ? "suspend"
            : rawSub;
        performBusinessAdminAction(su.email, {
          businessId: String(body.businessId || ""),
          action: mappedAction as
            | "approve"
            | "reject"
            | "suspend"
            | "reactivate"
            | "assign_plan"
            | "extend_days",
          reason: body.reason ? String(body.reason) : undefined,
          planSlug:
            rawSub === "grant_trial"
              ? "trial"
              : body.planSlug
              ? String(body.planSlug)
              : undefined,
          days: body.days !== undefined ? Number(body.days) : undefined,
        });
        break;
      }

      case "save_plan": {
        savePlan(su.email, {
          id: body.id ? String(body.id) : undefined,
          slug: String(body.slug || ""),
          name: String(body.name || ""),
          short_description: body.short_description
            ? String(body.short_description)
            : undefined,
          badge: body.badge ? String(body.badge) : undefined,
          monthly_price: Number(body.monthly_price || 0),
          quarterly_price:
            body.quarterly_price !== undefined ? Number(body.quarterly_price) : undefined,
          half_yearly_price:
            body.half_yearly_price !== undefined
              ? Number(body.half_yearly_price)
              : undefined,
          annual_price: Number(body.annual_price || 0),
          trial_days: body.trial_days !== undefined ? Number(body.trial_days) : 7,
          grace_days: body.grace_days !== undefined ? Number(body.grace_days) : 3,
          is_recommended: Boolean(body.is_recommended),
          is_active: body.is_active !== false,
          entitlements: Array.isArray(body.entitlements)
            ? (body.entitlements as Array<{
                feature_code: string;
                enabled: boolean;
                limit_value: number | null;
              }>)
            : undefined,
        });
        break;
      }

      case "save_coupon": {
        saveCoupon(su.email, {
          id: body.id ? String(body.id) : undefined,
          code: String(body.code || ""),
          name: String(body.name || ""),
          description: body.description ? String(body.description) : undefined,
          discount_type: (String(body.discount_type || "percentage") as
            | "percentage"
            | "fixed"
            | "trial_extension"
            | "promo_price"),
          discount_value: Number(body.discount_value || 0),
          max_discount_cap:
            body.max_discount_cap !== undefined && body.max_discount_cap !== null && body.max_discount_cap !== ""
              ? Number(body.max_discount_cap)
              : null,
          min_order_amount:
            body.min_order_amount !== undefined ? Number(body.min_order_amount) : 0,
          max_redemptions:
            body.max_redemptions !== undefined && body.max_redemptions !== null && body.max_redemptions !== ""
              ? Number(body.max_redemptions)
              : null,
          max_per_business:
            body.max_per_business !== undefined ? Number(body.max_per_business) : 1,
          applicable_plans: Array.isArray(body.applicable_plans)
            ? body.applicable_plans.map(String)
            : [],
          applicable_cycles: Array.isArray(body.applicable_cycles)
            ? body.applicable_cycles.map(String)
            : [],
          new_customers_only: Boolean(body.new_customers_only),
          start_date: body.start_date ? String(body.start_date) : undefined,
          expiry_date: body.expiry_date ? String(body.expiry_date) : undefined,
          is_active: body.is_active !== false,
        });
        break;
      }

      case "save_usage_override": {
        saveUsageOverride(su.email, {
          businessId: String(body.businessId || ""),
          featureCode: String(body.featureCode || ""),
          limitValue:
            body.limitValue === null || body.limitValue === "" || body.limitValue === undefined
              ? null
              : Number(body.limitValue),
          reason: body.reason ? String(body.reason) : undefined,
        });
        break;
      }

      case "save_addon": {
        saveAddon(su.email, {
          code: String(body.code || ""),
          name: String(body.name || ""),
          description: body.description ? String(body.description) : undefined,
          price: Number(body.price || 0),
          billing_cycle: body.billing_cycle ? String(body.billing_cycle) : "monthly",
          feature_code: body.feature_code ? String(body.feature_code) : undefined,
          quota_increment:
            body.quota_increment !== undefined ? Number(body.quota_increment) : 0,
        });
        break;
      }

      case "save_rate_policy": {
        saveRateLimitPolicy(su.email, {
          endpoint_group: String(body.endpoint_group || ""),
          max_requests: Number(body.max_requests || 60),
          window_seconds: Number(body.window_seconds || 60),
          burst_limit: Number(body.burst_limit || 10),
          scope: String(body.scope || "per_ip"),
          enforcement_mode: String(body.enforcement_mode || "enforce"),
          is_active: body.is_active !== false,
        });
        break;
      }

      case "refund_payment": {
        refundPlatformPayment(su.email, {
          paymentId: String(body.paymentId || ""),
          refundAmountInr: Number(body.refundAmountInr || 0),
          reason: String(body.reason || ""),
        });
        break;
      }

      case "toggle_user": {
        togglePlatformUserStatus(
          su.email,
          String(body.userId || ""),
          Boolean(body.active)
        );
        break;
      }

      case "ticket_action": {
        replyAndUpdateTicket(su.email, {
          ticketId: String(body.ticketId || ""),
          message: body.message ? String(body.message) : undefined,
          status: body.status ? String(body.status) : undefined,
          isInternalNote: Boolean(body.isInternalNote),
        });
        break;
      }

      case "save_announcement": {
        saveAnnouncement(su.email, {
          title: String(body.title || ""),
          message: String(body.message || ""),
          type: body.type ? String(body.type) : "info",
          target_audience: body.target_audience
            ? String(body.target_audience)
            : "all",
          target_plan: body.target_plan ? String(body.target_plan) : undefined,
          start_date: body.start_date ? String(body.start_date) : undefined,
          end_date: body.end_date ? String(body.end_date) : undefined,
        });
        break;
      }

      case "save_platform_settings": {
        savePlatformSettingsMap(
          su.email,
          (body.settings as Record<string, string>) || {}
        );
        break;
      }

      case "save_razorpay": {
        saveRazorpayConfig({
          keyId: String(body.keyId || ""),
          keySecret: body.keySecret !== undefined ? String(body.keySecret) : undefined,
          webhookSecret:
            body.webhookSecret !== undefined ? String(body.webhookSecret) : undefined,
        });
        break;
      }

      case "test_razorpay": {
        const test = await testRazorpayConnection();
        return NextResponse.json({
          success: true,
          test,
          snapshot: buildFullSuControlSnapshot(su.email),
        });
      }

      default:
        return NextResponse.json(
          { error: "Unsupported Super Admin action." },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      snapshot: buildFullSuControlSnapshot(su.email),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed." },
      { status: 400 }
    );
  }
}
