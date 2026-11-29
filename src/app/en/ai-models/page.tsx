import { notFound } from "next/navigation";
import { AiModelPageShell, generateAiModelPageMetadata } from "@/app/ai-models/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { getProductionSoftwareRouteData } from "@/lib/redesign/software/software-production";

export const revalidate = 300;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return generateAiModelPageMetadata("en", searchParams);
}

export default async function EnglishAiModelPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const routeData = await getProductionSoftwareRouteData({ locale: "en", searchParams: params, catalogType: "ai_model" });
  if (!routeData) notFound();

  return (
    <PublicSiteChrome forceLocale="en" languageHrefs={routeData.languageHrefs}>
      <AiModelPageShell searchParams={Promise.resolve(params)} forceLocale="en" preloadedListing={routeData.listing} />
    </PublicSiteChrome>
  );
}
