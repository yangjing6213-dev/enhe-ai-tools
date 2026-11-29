import { notFound } from "next/navigation";
import { AiModelPageShell, generateAiModelPageMetadata } from "@/app/ai-models/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { getProductionSoftwareRouteData } from "@/lib/redesign/software/software-production";

export const revalidate = 300;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return generateAiModelPageMetadata("zh", searchParams);
}

export default async function AiModelPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const routeData = await getProductionSoftwareRouteData({ locale: "zh", searchParams: params, catalogType: "ai_model" });
  if (!routeData) notFound();

  return (
    <PublicSiteChrome forceLocale="zh" languageHrefs={routeData.languageHrefs}>
      <AiModelPageShell searchParams={Promise.resolve(params)} forceLocale="zh" preloadedListing={routeData.listing} />
    </PublicSiteChrome>
  );
}
