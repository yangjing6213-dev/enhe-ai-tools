import { StructuredData } from "@/components/structured-data";
import { CustomerSupportWidget } from "@/components/customer-support-widget";
import { SiteFloatingActions } from "@/components/redesign/site-floating-actions";
import {
  EnheRedesignPublicFooter,
  EnheRedesignPublicHeader,
} from "@/components/redesign/enhe-production-public-shell";
import { getCustomerSupportFaqs } from "@/lib/customer-support";
import { getHeaderUserSnapshot } from "@/lib/auth";
import { buildEnheOrganizationSchema } from "@/lib/brand-entity";
import { companyProfile } from "@/lib/company-profile";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import {
  absoluteUrl,
  buildLanguageAlternates,
  buildLocalePath,
  buildWebsiteSchema,
  siteName
} from "@/lib/seo";
import {
  getEffectiveLocalizedHomeHeroIntro,
  getEffectiveSiteLogo,
  getSettingsMap
} from "@/lib/settings";
import type { RedesignLanguageHrefs } from "@/components/redesign/types";
import { SiteEntryNotice } from "@/components/site-entry-notice";
import { OfferBoundary } from "@/components/membership/offer-boundary";
import { canAdvertiseMembershipOffer } from "@/lib/home-membership-offer";
import { parseSiteEntryNotice, SITE_ENTRY_NOTICE_KEY } from "@/lib/site-entry-notice";

export async function PublicSiteChrome({
  children,
  forceLocale,
  languageHrefs,
  showFooterMascot = true,
  offerSurface,
}: React.PropsWithChildren<{
  forceLocale: Locale;
  languageHrefs?: RedesignLanguageHrefs;
  showFooterMascot?: boolean;
  offerSurface?: "home" | "membership";
}>) {
  const serverNow = Date.now();
  const [settings, headerUser, offerActive] = await Promise.all([
    getSettingsMap(),
    getHeaderUserSnapshot(),
    offerSurface === "home" ? canAdvertiseMembershipOffer(serverNow) : false,
  ]);
  const entryNoticeConfig = parseSiteEntryNotice(settings[SITE_ENTRY_NOTICE_KEY]);
  const t = getDictionary(forceLocale);
  const languageAlternates = buildLanguageAlternates("/");
  const siteLogo = getEffectiveSiteLogo(settings, "/images/brand/enhe-icon-gradient-white-bg-cropped.png");
  const siteDescription = getEffectiveLocalizedHomeHeroIntro(settings, forceLocale, t.home.intro);
  const organizationId = absoluteUrl("/#organization");
  const websiteId = absoluteUrl("/#website");

  // Emit locale-aware WebSite, Organization, and SearchAction schema on public pages only.
  const websiteSchema = buildWebsiteSchema({
    schemaType: "WebSite",
    id: websiteId,
    name: siteName,
    description: siteDescription,
    url: absoluteUrl("/"),
    inLanguage: forceLocale === "en" ? "en-US" : "zh-CN",
    searchPathTemplate: buildLocalePath("/search?q={search_term_string}", forceLocale),
    publisherId: organizationId
  });
  const organizationSchema = buildEnheOrganizationSchema({
    description: siteDescription,
    logo: siteLogo,
    url: languageAlternates["x-default"],
    returnPolicyPath: buildLocalePath("/legal/membership-refund", forceLocale),
    contactPoint: {
      email: companyProfile.email.value,
      contactType: "customer support",
      availableLanguage: ["zh-CN", "en-US"]
    }
  });

  return (
    <>
      <StructuredData data={[websiteSchema, organizationSchema]} />
      <div className="enhe-redesign-production" lang={forceLocale}>
        <a className="redesign-skip-link" href="#main-content">
          {forceLocale === "en" ? "Skip to main content" : "跳到主要内容"}
        </a>
        <EnheRedesignPublicHeader
          locale={forceLocale}
          languageHrefs={languageHrefs}
        />
        {offerSurface ? <OfferBoundary serverNow={serverNow} /> : null}
        <SiteEntryNotice locale={forceLocale} config={entryNoticeConfig} offerActive={offerActive} />
        <SiteFloatingActions locale={forceLocale} isAuthenticated={Boolean(headerUser)} />
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
        <CustomerSupportWidget locale={forceLocale} faqs={getCustomerSupportFaqs(forceLocale)} />
        <EnheRedesignPublicFooter locale={forceLocale} showMascot={showFooterMascot} />
      </div>
    </>
  );
}
