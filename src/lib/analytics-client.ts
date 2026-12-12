import { getAnalyticsProductRoute } from "@/lib/analytics-public-routes";

export const forumTopicViewEvent = "view_forum_topic";

export const clientWritableAnalyticsEventNames = [
  "visit_home",
  "view_catalog",
  "home_entry_click",
  "view_tool",
  forumTopicViewEvent,
  "click_open_vip",
  "content_to_product_click",
  "product_purchase_cta_click",
  "product_use_cta_click",
  "begin_checkout",
  "product_download_click",
  "workflow_source_archive_download",
  "view_pricing",
  "view_user_center",
  "search_ai_news",
  "view_site_search_results",
  "click_site_search_result",
  "seo_landing_view",
  "home_ai_news_cta_click",
  "home_free_claim_cta_click",
  "home_hot_ai_tools_cta_click",
  "home_account_services_cta_click",
  "home_skill_learning_cta_click",
  "home_task_outcome_click",
  "home_tool_finder_cta_click",
  "home_practical_ai_learning_click",
  "validation_ai_prompt_kit_cta_click",
  "validation_faceswap_cta_click",
  "validation_ai_video_cta_click",
  "seo_audit_landing_view",
  "seo_audit_summary_viewed",
  "seo_audit_paywall_viewed",
  "seo_audit_prompt_copied",
  "seo_audit_monitoring_viewed",
] as const;

export type ClientWritableAnalyticsEventName =
  (typeof clientWritableAnalyticsEventNames)[number];

const clientWritableEventSet = new Set<string>(
  clientWritableAnalyticsEventNames,
);

export function isClientWritableAnalyticsEventName(
  value: unknown,
): value is ClientWritableAnalyticsEventName {
  return typeof value === "string" && clientWritableEventSet.has(value);
}

export function normalizeAnalyticsPublicPath(path: string) {
  const rawPath =
    String(path || "/")
      .split(/[?#]/)[0]
      .replace(/\/+$/, "") || "/";
  if (rawPath === "/en") return "/";
  return rawPath.replace(/^\/en(?=\/)/, "") || "/";
}

export function getPageViewEventName(
  path: string,
): ClientWritableAnalyticsEventName | null {
  const normalized = normalizeAnalyticsPublicPath(path);
  if (normalized === "/") return "visit_home";
  if (normalized === "/pricing") return "view_pricing";
  if (normalized === "/user") return "view_user_center";
  return getAnalyticsProductRoute(normalized)?.eventName ?? null;
}
