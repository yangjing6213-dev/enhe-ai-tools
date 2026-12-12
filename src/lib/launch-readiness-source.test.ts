import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(path: string) {
  return readFileSync(join(root, path), "utf8");
}

describe("launch readiness source coverage", () => {
  it("ships crawlable SEO endpoints and metadata foundations", () => {
    expect(existsSync(join(root, "src/app/robots.ts"))).toBe(true);
    expect(existsSync(join(root, "src/app/sitemap.ts"))).toBe(true);
    expect(read("src/app/sitemap.ts")).toContain("export const revalidate");
    expect(read("src/app/sitemap.ts")).toContain("buildLanguageAlternates");

    const layout = read("src/app/root-layout-shared.tsx");
    expect(layout).toContain("metadataBase");
    expect(layout).toContain("sharedRootMetadata");

    const seo = read("src/lib/seo.ts");
    expect(seo).toContain("openGraph");
    expect(seo).toContain("twitter");

    const softwareDetail = read("src/app/(zh-public)/software/[slug]/page.tsx");
    const skillLearningDetail = read("src/app/(zh-public)/skill-learning/[slug]/page.tsx");
    const legacyToolDetail = read("src/app/(zh-public)/tools/[slug]/route.ts");
    expect(softwareDetail).toContain("generateMetadata");
    expect(softwareDetail).toContain("generateToolDetailPageMetadata");
    expect(skillLearningDetail).toContain("generateMetadata");
    expect(skillLearningDetail).toContain("generateToolDetailPageMetadata");
    expect(legacyToolDetail).toContain("buildLegacyToolDetailRedirectResponse");
  });

  it("makes pricing entry, home cards, mobile nav, and tool detail more conversion-ready", () => {
    const pricing = read("src/app/pricing/page-shell.tsx");
    expect(pricing).toContain("Before you buy");
    expect(pricing).toContain("Buy from the detail page");
    expect(pricing).toContain("AI pricing and purchase entry");
    expect(pricing).toContain("OfferCatalog");
    expect(pricing).toContain("getPricingOfferItems");
    expect(pricing).toContain('href={forceLocale === "en" ? "/en/software" : "/software"}');
    expect(pricing).not.toContain("createOrderAction");

    const toolCard = read("src/components/tool-card.tsx");
    expect(toolCard).toContain("buildCardHighlights");
    expect(toolCard).toContain("audienceLabel");

    const header = read("src/components/site-header.tsx");
    expect(header).toContain("HeaderSessionGate");

    const headerSessionGate = read("src/components/header-session-gate.tsx");
    expect(headerSessionGate).toContain("MobileNavMenu");

    const mobileNav = read("src/components/mobile-nav-menu.tsx");
    expect(mobileNav).toContain("details");
    expect(mobileNav).toContain("menu");

    const toolDetail = read("src/app/tools/[slug]/page-shell.tsx");
    expect(toolDetail).toContain("faqs");
    expect(toolDetail).toContain("InstallPromptButton");
    expect(toolDetail).not.toContain('id="tool-intro"');
    expect(toolDetail).toContain("supportEmail");
    expect(toolDetail).toContain("/legal/membership-refund");
  });

  it("records and displays commercial events and ships operations scripts", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toContain("model AnalyticsEvent");

    const actions = read("src/app/actions.ts");
    expect(actions).toContain("trackAnalyticsEvent");
    expect(actions).toContain("sendAdminLoginSecurityEmail");

    const adminDashboard = read("src/app/admin/page.tsx");
    const dashboardData = read("src/lib/admin-dashboard-data.ts");
    expect(adminDashboard).toContain("await getAdminDashboardData()");
    expect(adminDashboard).toContain("data.operationsEvents.map");
    expect(dashboardData).toContain("db.analyticsEvent.findMany");
    expect(dashboardData).toContain("eventName: { in: [...analyticsFunnelSteps, forumTopicViewEvent, ...productDeliveryEvents");

    expect(existsSync(join(root, "deploy/enhe-ai-tools/scripts/enhe-backup-db.sh"))).toBe(true);
    expect(existsSync(join(root, "deploy/enhe-ai-tools/scripts/enhe-health-watch.sh"))).toBe(true);
    expect(existsSync(join(root, "deploy/enhe-ai-tools/scripts/enhe-install-cron.sh"))).toBe(true);
  });
});
