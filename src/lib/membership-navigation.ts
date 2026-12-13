import type { Locale } from "@/lib/dictionaries";
import { getMembershipPlan } from "@/lib/membership-plans";
import { resolveSafeReturnPath } from "@/lib/safe-return-path";
import { buildLocalePath } from "@/lib/seo";

export function buildMembershipPath(locale: Locale, plan: ReturnType<typeof getMembershipPlan>, product?: string) {
  const query = new URLSearchParams();
  if (plan) query.set("plan", plan.id);
  if (product) query.set("product", product);
  const anchor = plan ? `#${plan.id}` : product ? "#member-resources" : "";
  return buildLocalePath("/membership", locale) + (query.size ? `?${query}` : "") + anchor;
}

// Rebuild the destination. Never forward an arbitrary URL, amount, or fragment across language changes.
export function membershipReturnPath(returnTo: string, locale?: Locale) {
  const path = resolveSafeReturnPath(returnTo, "");
  if (!/^\/(?:en\/)?membership\?/.test(path)) return null;
  const query = new URL(path, "https://enhe.invalid").searchParams;
  const plan = getMembershipPlan(query.get("plan"));
  if (!plan || query.getAll("plan").length !== 1) return null;
  const product = query.get("product");
  return buildMembershipPath(
    locale ?? (path.startsWith("/en/") ? "en" : "zh"),
    plan,
    product && /^[a-zA-Z0-9_-]{1,128}$/.test(product) && query.getAll("product").length === 1 ? product : undefined,
  );
}
