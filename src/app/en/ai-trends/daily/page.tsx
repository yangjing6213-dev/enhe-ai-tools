import { AiTrendDailyArchivePageShell, archivePagination, generateAiTrendDailyArchiveMetadata } from "@/app/ai-trends/daily/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const revalidate = 300;

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props) {
  return generateAiTrendDailyArchiveMetadata("en", archivePagination((await searchParams).page).page);
}

export default async function EnglishAiTrendDailyArchivePage({ searchParams }: Props) {
  const { page, languageHrefs } = archivePagination((await searchParams).page);
  return (
    <PublicSiteChrome forceLocale="en" languageHrefs={languageHrefs}>
      <AiTrendDailyArchivePageShell forceLocale="en" page={page} />
    </PublicSiteChrome>
  );
}
