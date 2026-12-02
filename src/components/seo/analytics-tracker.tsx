"use client";

export type SeoConversionEvent =
  | "homepage_cta_click"
  | "pricing_visit"
  | "plan_selected"
  | "registration_start"
  | "registration_complete"
  | "demo_request"
  | "contact_submit"
  | "phone_click"
  | "whatsapp_click"
  | "trial_activated"
  | "subscription_purchased";

export function trackSeoConversionEvent(
  event: SeoConversionEvent,
  params?: Record<string, string | number>
) {
  if (typeof window === "undefined") return;
  const w = window as unknown as {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
  };
  if (typeof w.gtag === "function") {
    w.gtag("event", event, params || {});
  }
  if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push({ event, ...(params || {}) });
  }
}
