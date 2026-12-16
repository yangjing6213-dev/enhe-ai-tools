import {
  generateSearchPageMetadata,
  getSearchLanguageHrefs,
  SearchPageShell,
} from "@/app/search/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return generateSearchPageMetadata("en");
}

export default async function EnglishSearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <PublicSiteChrome forceLocale="en" languageHrefs={getSearchLanguageHrefs(await searchParams)}>
      <SearchPageShell searchParams={searchParams} forceLocale="en" />
    </PublicSiteChrome>
  );
}
