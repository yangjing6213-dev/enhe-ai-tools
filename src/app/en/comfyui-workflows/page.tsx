import { notFound } from "next/navigation";
import { ComfyUiWorkflowPageShell, generateComfyUiWorkflowPageMetadata } from "@/app/comfyui-workflows/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { getProductionSoftwareRouteData } from "@/lib/redesign/software/software-production";

export const revalidate = 300;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return generateComfyUiWorkflowPageMetadata("en", searchParams);
}

export default async function EnglishComfyUiWorkflowsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const routeData = await getProductionSoftwareRouteData({ locale: "en", searchParams: params, catalogType: "comfyui_workflow" });
  if (!routeData) notFound();
  return (
    <PublicSiteChrome forceLocale="en" languageHrefs={routeData.languageHrefs}>
      <ComfyUiWorkflowPageShell searchParams={Promise.resolve(params)} forceLocale="en" preloadedListing={routeData.listing} />
    </PublicSiteChrome>
  );
}
