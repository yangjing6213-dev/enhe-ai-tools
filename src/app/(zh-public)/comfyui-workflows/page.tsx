import { notFound } from "next/navigation";
import { ComfyUiWorkflowPageShell, generateComfyUiWorkflowPageMetadata } from "@/app/comfyui-workflows/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { getProductionSoftwareRouteData } from "@/lib/redesign/software/software-production";

export const revalidate = 300;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return generateComfyUiWorkflowPageMetadata("zh", searchParams);
}

export default async function ComfyUiWorkflowsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const routeData = await getProductionSoftwareRouteData({ locale: "zh", searchParams: params, catalogType: "comfyui_workflow" });
  if (!routeData) notFound();
  return (
    <PublicSiteChrome forceLocale="zh" languageHrefs={routeData.languageHrefs}>
      <ComfyUiWorkflowPageShell searchParams={Promise.resolve(params)} forceLocale="zh" preloadedListing={routeData.listing} />
    </PublicSiteChrome>
  );
}
