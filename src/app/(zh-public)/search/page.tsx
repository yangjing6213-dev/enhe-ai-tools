import {
  generateSearchPageMetadata,
  getSearchLanguageHrefs,
  SearchPageShell,
} from "@/app/search/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return generateSearchPageMetadata("zh");
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <PublicSiteChrome forceLocale="zh" languageHrefs={getSearchLanguageHrefs(await searchParams)}>
      <SearchPageShell searchParams={searchParams} forceLocale="zh" />
    </PublicSiteChrome>
  );
}
