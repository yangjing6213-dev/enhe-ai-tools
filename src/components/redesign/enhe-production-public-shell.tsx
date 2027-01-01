import { headers } from "next/headers";
import { getCurrentUser, getHeaderUserSnapshot } from "@/lib/auth";
import { getActiveMembership } from "@/lib/membership";
import { getMembershipPlan } from "@/lib/membership-plans";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import { buildLanguageSwitcherHref, buildLocalePath } from "@/lib/seo";
import { PRODUCTION_FILING } from "@/lib/production-filing";
import { getPublicSearchRecommendations } from "@/lib/public-search-recommendations";
import { EnheRedesignFooter } from "./enhe-redesign-footer";
import { EnheRedesignHeader } from "./enhe-redesign-header";
import { earlyMobileMenuScript } from "./early-mobile-menu";
import { earlyShowcaseScript } from "./home/early-showcase";
import { SiteBreadcrumbs } from "@/components/site-breadcrumbs";
import { SiteAnnouncement } from "@/components/site-announcement";
import { getSettingsMap } from "@/lib/settings";
import { earlyAnnouncementScript, parseSiteAnnouncement, SITE_ANNOUNCEMENT_KEY } from "@/lib/site-announcement";
import { REDESIGN_NAV_ITEMS } from "./navigation";
import type { RedesignAccount, RedesignLanguageHrefs } from "./types";

// Direct visits can paint a long topic before the client bundle is ready.
// Only intercept gated resources. The membership CTA itself remains a normal link.
const earlyVipDownloadScript = `document.addEventListener("click",function(e){
  if(!e.target.closest || !e.target.closest("a[data-forum-vip-download]")) return;
  var dialog=document.getElementById("forum-vip-download");
  if(!dialog) return;
  e.stopPropagation();
  if(typeof dialog.showModal==="function"){
    e.preventDefault();
    if(!dialog.open) dialog.showModal();
  }else if(!window.confirm(document.getElementById("forum-vip-description").textContent)){
    e.preventDefault();
  }
},true);`;

function toRedesignLocale(locale: Locale) {
  return locale === "en" ? "en" : "zh";
}

export async function EnheRedesignPublicHeader({
  locale,
  languageHrefs,
}: {
  locale: Locale;
  languageHrefs?: RedesignLanguageHrefs;
}) {
  const [requestHeaders, user, searchRecommendations, settings] = await Promise.all([
    headers(), getHeaderUserSnapshot(), getPublicSearchRecommendations(locale), getSettingsMap(),
  ]);
  const redesignLocale = toRedesignLocale(locale);
  const notice = parseSiteAnnouncement(settings[SITE_ANNOUNCEMENT_KEY]);
  const pathname = requestHeaders.get("x-enhe-pathname") ?? buildLocalePath("/", locale);
  const t = getDictionary(locale);
  const viewer = user && process.env.DATABASE_URL?.trim() ? await getCurrentUser() : null;
  const membership = viewer ? await getActiveMembership(viewer.id) : null;
  const plan = getMembershipPlan(membership?.planId);
  const account: RedesignAccount = user
    ? {
        status: "authenticated",
        displayName: user.nickname?.trim() || user.email || t.nav.user,
        ...(membership ? { membership: {
          tier: plan?.tier ?? "advanced",
          label: plan ? (locale === "en" ? `${plan.englishName} membership` : plan.name) : membership.vipType,
        } } : {}),
        avatarLabel: t.nav.user,
        userLabel: t.nav.user,
        userHref: buildLocalePath("/user", locale),
        isAdmin: user.role === "admin",
        adminLabel: t.nav.admin,
        adminHref: buildLocalePath("/admin", locale),
      }
    : {
        status: "guest",
        loginLabel: t.nav.login,
        loginHref: buildLocalePath("/login", locale),
      };

  return (
    <>
      {/* Browsers hide the nonce attribute after parsing a CSP-protected script. */}
      <script
        nonce={requestHeaders.get("x-nonce") ?? undefined}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: earlyMobileMenuScript }}
      />
      {/^\/(?:en\/?)?$/.test(pathname) && (
        <script
          nonce={requestHeaders.get("x-nonce") ?? undefined}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: earlyShowcaseScript }}
        />
      )}
      {/^\/(?:en\/)?forum\/[^/]+\/?$/.test(pathname) && (
        <script
          nonce={requestHeaders.get("x-nonce") ?? undefined}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: earlyVipDownloadScript }}
        />
      )}
      <EnheRedesignHeader
        locale={redesignLocale}
        homeHref={buildLocalePath("/", locale)}
        searchRecommendations={searchRecommendations}
        navItems={REDESIGN_NAV_ITEMS[redesignLocale]}
        currentPathname={pathname}
        languageHrefs={
          languageHrefs ?? {
            zh: buildLanguageSwitcherHref(pathname, "zh"),
            en: buildLanguageSwitcherHref(pathname, "en"),
          }
        }
        account={account}
        userMenuLabel={t.nav.user}
        sticky={false}
        menuId={`enhe-public-menu-${redesignLocale}`}
        menuTriggerLabel={t.nav.menu}
        menuCloseLabel={t.nav.closeMenu}
      />
      {notice.enabled && (
        <script
          nonce={requestHeaders.get("x-nonce") ?? undefined}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: earlyAnnouncementScript }}
        />
      )}
      <SiteAnnouncement notice={notice} locale={redesignLocale} />
      <SiteBreadcrumbs locale={toRedesignLocale(locale)} />
    </>
  );
}

const brandPages = new Set([
  "/software", "/ai-models", "/ai-skills", "/forum", "/ai-news", "/ai-trends", "/about", "/online-tools/newyear-card",
]);

export async function EnheRedesignPublicFooter({ locale, showMascot }: { locale: Locale; showMascot?: boolean }) {
  const redesignLocale = toRedesignLocale(locale);
  const showBrandDefinition = locale === "zh" && brandPages.has((await headers()).get("x-enhe-pathname") ?? "");

  return <EnheRedesignFooter locale={redesignLocale} filing={PRODUCTION_FILING[redesignLocale]} showMascot={showMascot} showBrandDefinition={showBrandDefinition} />;
}
