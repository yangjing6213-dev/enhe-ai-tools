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
import { absoluteUrl, buildBreadcrumbSchema, buildMetadataTitle, buildPageMetadata, buildLocalePath } from "@/lib/seo";

const modelCopy = {
  zh: {
    title: "本地部署 AI 模型",
    description: "查找适合个人电脑或本地服务器运行的模型。发布信息包含模型能力、设备要求、运行方式和许可说明。",
  },
  en: {
    title: "AI models for local deployment",
    description: "Find models for personal computers or local servers, with capability, hardware, setup, and license details.",
  },
} as const;

export async function generateAiModelPageMetadata(
  locale: Locale,
  searchParams: Promise<SoftwareCatalogSearchParams> = Promise.resolve({}),
): Promise<Metadata> {
  const params = await searchParams;
  const request = parseSoftwareCatalogSearchParams(params);
  const path = request && request.page > 1 ? `/ai-models?page=${request.page}` : "/ai-models";
  const metadata = buildPageMetadata({
    title: buildMetadataTitle({ pageTitle: modelCopy[locale].title, brand: getDictionary(locale).brand }),
    description: process.env.DATABASE_URL?.trim()
      ? modelCopy[locale].description
      : locale === "en"
        ? "UNVERIFIED - Model catalog content is not available in this local preview."
        : "UNVERIFIED - 模型目录内容尚未在此本地预览中核验。",
    path,
    locale: locale === "en" ? "en_US" : "zh_CN",
    localeKey: locale,
  });
  if (!process.env.DATABASE_URL?.trim() || !request || params.category !== undefined || Boolean(request.q)) {
    metadata.robots = { index: false, follow: true };
  }
  return metadata;
}

export async function AiModelPageShell({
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
      <main className="redesign-software redesign-software-page" data-catalog-kind="ai_model" data-locale={forceLocale}>
        <section className="redesign-software-hero">
          <h1 className="redesign-bold-copy">{modelCopy[forceLocale].title}</h1>
          <p className="redesign-software-intro">{modelCopy[forceLocale].description}</p>
        </section>
        <section data-content-status="UNVERIFIED" className="redesign-software-empty redesign-software-dbfree-state">
          <div role="status" aria-live="polite">
            <h2>{forceLocale === "en" ? "Model catalog preview" : "模型目录预览"}</h2>
            <p>{forceLocale === "en" ? "UNVERIFIED - Model listing data is not available in this local preview." : "UNVERIFIED - 当前本地预览没有可核验的模型目录数据。"}</p>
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
    catalogType: "ai_model",
  });
  if (!listing) notFound();
  const t = getDictionary(forceLocale);
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: modelCopy[forceLocale].title,
    description: modelCopy[forceLocale].description,
    url: absoluteUrl(buildLocalePath("/ai-models", forceLocale)),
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
          { name: modelCopy[forceLocale].title, path: forceLocale === "en" ? "/en/ai-models" : "/ai-models" },
        ],
      }), collection]} />
      <EnheRedesignSoftwareCatalog locale={forceLocale} mode="production" catalogKind="ai_model" listing={listing} selectedCategory={request.category} initialQuery={request.q} />
    </>
  );
}
