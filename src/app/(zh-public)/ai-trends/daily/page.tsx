import { AiTrendDailyArchivePageShell, archivePagination, generateAiTrendDailyArchiveMetadata } from "@/app/ai-trends/daily/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const revalidate = 300;

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props) {
  return generateAiTrendDailyArchiveMetadata("zh", archivePagination((await searchParams).page).page);
}

export default async function AiTrendDailyArchivePage({ searchParams }: Props) {
  const { page, languageHrefs } = archivePagination((await searchParams).page);
  return (
    <PublicSiteChrome forceLocale="zh" languageHrefs={languageHrefs}>
      <AiTrendDailyArchivePageShell forceLocale="zh" page={page} />
    </PublicSiteChrome>
  );
}
