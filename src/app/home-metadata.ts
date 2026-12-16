import type { Metadata } from "next";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import { buildHomeMetaDescription, buildHomeMetadataTitle, buildPageMetadata } from "@/lib/seo";
import { getEffectiveLocalizedHomeHeroIntro, getSettingsMap } from "@/lib/settings";

export async function generateHomePageMetadata(forceLocale: Locale): Promise<Metadata> {
  const settings = await getSettingsMap();
  const t = getDictionary(forceLocale);
  return buildPageMetadata({
    title: buildHomeMetadataTitle(forceLocale, t.brand),
    description: buildHomeMetaDescription(forceLocale, getEffectiveLocalizedHomeHeroIntro(settings, forceLocale, t.home.intro)),
    path: "/",
    locale: forceLocale === "en" ? "en_US" : "zh_CN",
    localeKey: forceLocale
  });
}
