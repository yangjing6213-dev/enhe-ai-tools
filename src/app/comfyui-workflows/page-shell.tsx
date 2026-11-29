import "@/styles/redesign/software.css";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EnheRedesignSoftwareCatalog } from "@/components/redesign/software/EnheRedesignSoftwareCatalog";
import { StructuredData } from "@/components/structured-data";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import {
  getProductionSoftwareCatalog,
  parseSoftwareCatalogSearchParams,
  type SoftwareCatalogPage,
  type SoftwareCatalogSearchParams,
} from "@/lib/redesign/software/software-production";
import { absoluteUrl, buildBreadcrumbSchema, buildPageMetadata, buildLocalePath } from "@/lib/seo";

const workflowCopy = {
  zh: {
    title: "ComfyUI AI 工作流",
    description: "查找可在 ComfyUI 中运行的对话、图像、视频和多模态工作流，了解节点依赖、模型要求、输入示例与使用步骤。",
  },
  en: {
    title: "ComfyUI AI workflows",
    description: "Find ComfyUI workflows for chat, images, video, and multimodal tasks. Review node dependencies, model requirements, examples, and setup steps.",
  },
} as const;

export async function generateComfyUiWorkflowPageMetadata(
  locale: Locale,
  searchParams: Promise<SoftwareCatalogSearchParams> = Promise.resolve({}),
): Promise<Metadata> {
  const params = await searchParams;
  const request = parseSoftwareCatalogSearchParams(params);
  const path = buildLocalePath(request && request.page > 1 ? `/comfyui-workflows?page=${request.page}` : "/comfyui-workflows", locale);
  const metadata = buildPageMetadata({
    title: `${workflowCopy[locale].title} - ${getDictionary(locale).brand}`,
    description: process.env.DATABASE_URL?.trim()
      ? workflowCopy[locale].description
      : locale === "en"
        ? "UNVERIFIED - Workflow catalog content is not available in this local preview."
        : "UNVERIFIED - 工作流目录内容尚未在此本地预览中核验。",
    path,
    locale: locale === "en" ? "en_US" : "zh_CN",
    localeKey: locale,
  });
  if (!process.env.DATABASE_URL?.trim() || !request || params.category !== undefined || Boolean(request.q)) {
    metadata.robots = { index: false, follow: true };
  }
  return metadata;
}

export async function ComfyUiWorkflowPageShell({
  searchParams,
  forceLocale,
  preloadedListing,
}: {
  searchParams: Promise<SoftwareCatalogSearchParams>;
  forceLocale: Locale;
  preloadedListing?: SoftwareCatalogPage;
}) {
  const request = parseSoftwareCatalogSearchParams(await searchParams);
  if (!request) notFound();

  if (!process.env.DATABASE_URL?.trim()) {
    return (
      <main className="redesign-software redesign-software-page" data-catalog-kind="comfyui_workflow" data-locale={forceLocale}>
        <section className="redesign-software-hero">
          <h1 className="redesign-bold-copy">{workflowCopy[forceLocale].title}</h1>
          <p className="redesign-software-intro">{workflowCopy[forceLocale].description}</p>
        </section>
        <section data-content-status="UNVERIFIED" className="redesign-software-empty redesign-software-dbfree-state">
          <div role="status" aria-live="polite">
            <h2>{forceLocale === "en" ? "Workflow catalog preview" : "工作流目录预览"}</h2>
            <p>{forceLocale === "en" ? "UNVERIFIED - Workflow listing data is not available in this local preview." : "UNVERIFIED - 当前本地预览没有可核验的工作流目录数据。"}</p>
          </div>
          <a className="redesign-software-empty-action" href={forceLocale === "en" ? "/en" : "/"}>
            {forceLocale === "en" ? "Return to ENHE AI home" : "返回 ENHE AI 首页"}
          </a>
        </section>
      </main>
    );
  }

  const listing = preloadedListing ?? await getProductionSoftwareCatalog({
    locale: forceLocale,
    ...request,
    catalogType: "comfyui_workflow",
  });
  if (!listing) notFound();
  const t = getDictionary(forceLocale);
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: workflowCopy[forceLocale].title,
    description: workflowCopy[forceLocale].description,
    url: absoluteUrl(buildLocalePath("/comfyui-workflows", forceLocale)),
    inLanguage: forceLocale === "en" ? "en-US" : "zh-CN",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: listing.items.length,
      itemListElement: listing.items.map((item, index) => ({
        "@type": "ListItem",
        position: (listing.page - 1) * listing.pageSize + index + 1,
        name: item.name,
        url: absoluteUrl(item.detailHref),
      })),
    },
  };

  return (
    <>
      <StructuredData data={[buildBreadcrumbSchema({
        schemaType: "BreadcrumbList",
        items: [
          { name: t.nav.home, path: forceLocale === "en" ? "/en" : "/" },
          { name: workflowCopy[forceLocale].title, path: forceLocale === "en" ? "/en/comfyui-workflows" : "/comfyui-workflows" },
        ],
      }), collection]} />
      <EnheRedesignSoftwareCatalog locale={forceLocale} mode="production" catalogKind="comfyui_workflow" listing={listing} selectedCategory={request.category} initialQuery={request.q} />
    </>
  );
}
