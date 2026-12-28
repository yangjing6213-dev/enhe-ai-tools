import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { AiNewsInteractions } from "@/components/ai-news-interactions";
import { AiNewsVideo } from "@/components/ai-news-video";
import { StructuredData } from "@/components/structured-data";
import { Badge, Container, SectionTitle } from "@/components/ui";
import { ToolCard } from "@/components/tool-card";
import { enheOrganizationReference } from "@/lib/brand-entity";
import {
  buildAiNewsAuthorSchema,
  buildAiNewsRelatedKeywords,
  buildAiNewsDescriptionFallback,
  buildAiNewsSerpTitle,
  detectAiNewsEmbeddedSections,
  isEnglishNewsArticleIndexable,
  mergeAiNewsRelatedItems,
  renderNewsContentBlocks,
  resolveAiNewsMetadataTitle,
  resolveAiNewsMetaDescription,
  resolveLocalizedNewsContent,
  resolveNewsVideo,
  toNewsIsoDate,
  type NewsContentBlock,
  type NewsInlinePart,
} from "@/lib/ai-news";
import { resolveAiNewsCoverImage } from "@/lib/ai-news-cover-images";
import {
  buildLocalizedNewsKeywordList,
  buildLocalizedNewsSummary,
  buildLocalizedNewsTitle,
  resolveLocalizedNewsCategoryName,
  resolveLocalizedNewsTagName,
} from "@/lib/ai-news-localization";
import { getDictionary, type Locale } from "@/lib/dictionaries";
import { normalizeImageSrc } from "@/lib/media";
import {
  buildCanonicalAiNewsPath,
  getCanonicalAiNewsSlug,
} from "@/lib/public-slugs";
import { publicPageCacheSeconds } from "@/lib/public-routes";
import { safeRichTextHref } from "@/lib/rich-text-document";
import {
  absoluteUrl,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildAvailableLanguageAlternates,
  buildLocalePath,
  buildMetadataTitle,
  buildPageMetadata,
  siteName,
} from "@/lib/seo";

type PublicNewsContentModule = typeof import("@/lib/public-content");
type NewsArticle = NonNullable<
  Awaited<
    ReturnType<
      PublicNewsContentModule["getPublicNewsArticleBySlug"]
    >
  >
>;

const removedProductHrefReplacements: Record<string, string> = {
  "/software/lumios-personal-ai-companion":
    "/ai-news/chatbox-to-personal-ai-companion-desktop-execution",
  "/en/software/lumios-personal-ai-companion":
    "/en/ai-news/chatbox-to-personal-ai-companion-desktop-execution",
};

const promptTutorialPath = "/skill-learning/high-frequency-ai-prompts-for-work-learning-and-teaching";
const archivedArticleLinks: Record<string, string> = {
  "/skill-learning/ai-prompt-management": promptTutorialPath,
  "/ai-news/ai-3": "/ai-news/local-ai-deployment-hardware-guide",
  "/ai-news/ai-owasp": "/ai-news/a-one-week-ai-agent-security-review-using-the-owasp-risk-framework",
  "/ai-news/ai-agent": "/ai-news/an-ai-agent-system-card-checklist-for-purpose-components-evaluation-monitoring-and-ownership",
  "/ai-news/news-enhe-ai-v2-20261006t091318z": "/ai-news/microsoft-announces-streaming-transcription-voice-agents-can-respond-earlier",
};

export const aiNewsDetailPageRevalidate = publicPageCacheSeconds;

export async function generateAiNewsDetailPageMetadata(
  forceLocale: Locale,
  slug: string,
): Promise<Metadata> {
  const t = getDictionary(forceLocale);
  if (!process.env.DATABASE_URL?.trim()) {
    const metadata = buildPageMetadata({
      title: buildMetadataTitle({ pageTitle: t.aiNews.title, brand: t.brand }),
      description: t.aiNews.dbFreeDetailMetaDescription,
      path: `/ai-news/${slug}`,
      locale: forceLocale === "en" ? "en_US" : "zh_CN",
      localeKey: forceLocale,
    });
    metadata.robots = {
      index: false,
      follow: true,
    };
    return metadata;
  }

  const { getPublicNewsArticleBySlug, resolvePublicNewsArticleSlug } =
    await import("@/lib/public-content");
  const slugMatch = await resolvePublicNewsArticleSlug(slug);
  const article = slugMatch
    ? await getPublicNewsArticleBySlug(slugMatch.slug)
    : null;
  const canonicalSlug = slugMatch?.canonicalSlug ?? slug;
  if (!article) {
    return buildPageMetadata({
      title: buildMetadataTitle({ pageTitle: t.aiNews.title, brand: t.brand }),
      description: t.aiNews.intro,
      path: `/ai-news/${canonicalSlug}`,
      locale: forceLocale === "en" ? "en_US" : "zh_CN",
      localeKey: forceLocale,
    });
  }

  const localized = localizeArticle(article, forceLocale);
  const hasIndexableEnglishPage = isEnglishNewsArticleIndexable(article);
  const metadataTitleMaxLength = forceLocale === "en" ? 58 : 38;
  const metadataPageTitleMaxLength = Math.max(
    12,
    metadataTitleMaxLength - ` | ${t.brand}`.length,
  );
  const metadataPageTitle = buildAiNewsSerpTitle({
    title: resolveAiNewsMetadataTitle({
      seoTitle: article.seoTitle,
      englishSeoTitle: article.englishSeoTitle,
      localizedTitle: localized.title,
      locale: forceLocale,
    }),
    categoryName: article.category?.name,
    locale: forceLocale,
    maxLength: metadataPageTitleMaxLength,
    preserveCompletePhrase: true,
  });
  const metadata = buildPageMetadata({
    title: buildMetadataTitle({
      pageTitle: metadataPageTitle,
      brand: t.brand,
      maxLength: Math.max(metadataTitleMaxLength, metadataPageTitle.length + ` | ${t.brand}`.length),
    }),
    description: localized.description,
    path: `/ai-news/${canonicalSlug}`,
    image: normalizeImageSrc(resolveAiNewsCoverImage(article.coverImage)),
    locale: forceLocale === "en" ? "en_US" : "zh_CN",
    localeKey: forceLocale,
    type: "article",
    languageAlternates: buildAvailableLanguageAlternates(
      `/ai-news/${canonicalSlug}`,
      hasIndexableEnglishPage ? ["zh", "en"] : ["zh"],
    ),
  });

  if (forceLocale === "en" && !hasIndexableEnglishPage) {
    metadata.robots = {
      index: false,
      follow: true,
    };
  }

  return metadata;
}

function getPublicNewsSourceHref(value: string) {
  const href = safeRichTextHref(value);
  return href && /^https:\/\//iu.test(href) ? new URL(href).href : null;
}

function getUnlinkedNewsSources(
  blocks: NewsContentBlock[],
  sources: NewsArticle["externalSources"],
) {
  const seen = new Set<string>();
  const rememberLinks = (parts?: NewsInlinePart[]) => {
    for (const part of parts ?? []) {
      if (part.type === "link") {
        const href = getPublicNewsSourceHref(part.href);
        if (href) seen.add(href);
      }
      if ("parts" in part) rememberLinks(part.parts);
    }
  };
  const rememberCells = (cells: Array<string | { parts: NewsInlinePart[] }>) => {
    for (const cell of cells) {
      if (typeof cell !== "string") rememberLinks(cell.parts);
    }
  };
  for (const block of blocks) {
    if ("parts" in block) rememberLinks(block.parts);
    if (block.type === "list") rememberCells(block.items);
    if (block.type === "table") {
      rememberCells(block.headers);
      block.rows.forEach(rememberCells);
    }
  }
  return sources.flatMap((source) => {
    const href = getPublicNewsSourceHref(source.url);
    if (!href || seen.has(href)) return [];
    seen.add(href);
    return [{ href, title: source.title.trim() || new URL(href).hostname }];
  });
}

export async function AiNewsDetailPageShell({
  slug,
  forceLocale,
}: {
  slug: string;
  forceLocale: Locale;
}) {
  if (!process.env.DATABASE_URL?.trim()) notFound();

  const { getPublicNewsArticleBySlug, resolvePublicNewsArticleSlug } =
    await import("@/lib/public-content");
  const slugMatch = await resolvePublicNewsArticleSlug(slug);
  if (!slugMatch) notFound();

  const article = await getPublicNewsArticleBySlug(slugMatch.slug);
  if (!article) notFound();

  const canonicalSlug = getCanonicalAiNewsSlug(article);
  if (slug !== canonicalSlug) {
    permanentRedirect(buildCanonicalAiNewsPath(article, forceLocale));
  }

  const t = getDictionary(forceLocale);
  const localized = localizeArticle(article, forceLocale);
  const hasIndexableEnglishPage = isEnglishNewsArticleIndexable(article);
  const coverImage = normalizeImageSrc(
    resolveAiNewsCoverImage(article.coverImage),
  );
  const publishedAt = article.publishedAt ?? article.createdAt;
  const embeddedSections = detectAiNewsEmbeddedSections(localized.content);
  const contentBlocks = renderNewsContentBlocks(localized.content);
  const sourceLinks = getUnlinkedNewsSources(contentBlocks, article.externalSources ?? []);
  const articleVideo = resolveNewsVideo(article, localized.title);
  const relatedKeywords = buildAiNewsRelatedKeywords({
    title: article.title,
    keywords: article.keywords,
    seoKeywords: article.seoKeywords,
    categoryName: article.category?.name,
    tagNames: article.tagLinks.map(({ tag }) => tag.name),
  });
  const [relatedTools, relatedArticles] = await Promise.all([
    getRelatedTools(article.relatedToolIds),
    getRelatedNewsArticles(article, relatedKeywords),
  ]);
  const breadcrumbSchema = buildBreadcrumbSchema({
    items: [
      { name: t.nav.home, path: buildLocalePath("/", forceLocale) },
      { name: t.aiNews.title, path: buildLocalePath("/ai-news", forceLocale) },
      {
        name: localized.title,
        path: buildCanonicalAiNewsPath(article, forceLocale),
      },
    ],
  });
  const newsArticleSchema =
    forceLocale === "en" && !hasIndexableEnglishPage
      ? null
      : buildNewsArticleSchema(
          article,
          localized,
          forceLocale,
          coverImage,
        );
  const articleFaqItems = buildAiNewsFaqItems(localized, forceLocale);
  const faqSchema = embeddedSections.faq
    ? null
    : buildFaqSchema({ items: articleFaqItems });

  return (
    <Container className="ai-news-workspace-container ai-news-page-container py-14">
      <StructuredData
        data={[
          breadcrumbSchema,
          ...(newsArticleSchema ? [newsArticleSchema] : []),
          ...(faqSchema ? [faqSchema] : []),
        ]}
      />
      <main className="ai-news-page ai-news-workspace enhe-reference-workspace ai-news-detail-page">
        <article>
        <section className="glass overflow-hidden rounded-[2rem] p-5 md:p-8">
          <div className="flex flex-wrap gap-2">
            {article.category ? (
              <Badge>
                {resolveLocalizedNewsCategoryName(
                  article.category.name,
                  forceLocale,
                  article.category.id,
                )}
              </Badge>
            ) : null}
            {article.isPinned || article.isFeatured ? (
              <Badge className="text-[var(--marketing-accent)]">
                {t.aiNews.featured}
              </Badge>
            ) : null}
          </div>
          <h1 className="mt-6 break-words max-w-5xl text-4xl font-black leading-tight text-[var(--marketing-text)] md:text-6xl">
            {localized.title}
          </h1>
          {localized.subtitle ? (
            <p className="mt-5 break-words max-w-3xl text-lg font-medium leading-8 text-[var(--marketing-muted)]">
              {localized.subtitle}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--marketing-muted)]">
            <span>{article.author || "ENHE AI"}</span>
            <time dateTime={toNewsIsoDate(publishedAt)}>
              {formatDate(publishedAt, forceLocale)}
            </time>
            <span className="tabular-nums">{article.readingTime} min</span>
            <span className="tabular-nums">{article.viewCount} views</span>
          </div>
          <p className="ai-news-detail-summary mt-5 break-words max-w-4xl text-base leading-8 text-[var(--marketing-text)]">
            {localized.summary}
          </p>
          {article.tagLinks.length ? (
            <details className="ai-news-detail-tags mt-5">
              <summary>
                {forceLocale === "en"
                  ? `More topic tags (${article.tagLinks.length})`
                  : `更多专题标签（${article.tagLinks.length}）`}
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                {article.tagLinks.map(({ tag }) => (
                  <Badge key={tag.id}>
                    {resolveLocalizedNewsTagName(tag.name, forceLocale) || tag.name}
                  </Badge>
                ))}
              </div>
            </details>
          ) : null}
          {coverImage ? (
            <div className="relative mt-8 aspect-[16/9] overflow-hidden rounded-2xl border border-[var(--marketing-border)] bg-[var(--marketing-card-soft)]">
              <Image
                src={coverImage}
                alt={localized.title}
                fill
                className="content-thumbnail-outline object-cover"
                sizes="(min-width: 1024px) 1120px, 100vw"
                unoptimized
              />
            </div>
          ) : null}
        </section>

        <div className="mt-10">
          <div className="space-y-8">
            {!embeddedSections.keyTakeaways && localized.keyTakeaways.length ? (
            <section className="glass rounded-2xl p-6" data-top-level-card-static="true">
              <h2 className="text-xl font-black text-[var(--marketing-text)]">
                {t.aiNews.keyTakeaways}
              </h2>
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {localized.keyTakeaways.map((item) => (
                  <div
                    key={item}
                    className="rounded-xl border border-[var(--marketing-border)] bg-[var(--marketing-card)] p-4 text-sm leading-6 text-[var(--marketing-text)]"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </section>
            ) : null}

            <section className="glass rounded-2xl p-6">
              <NewsContent blocks={contentBlocks} />
              {sourceLinks.length ? (
                <div className="mt-6 space-y-3">
                  <h2 className="text-xl font-bold text-[var(--marketing-text)]">{t.aiNews.sources}</h2>
                  <ul className="list-disc space-y-2 pl-5 text-base leading-7">
                    {sourceLinks.map(({ href, title }) => (
                      <li key={href}>
                        <a className="break-words font-semibold text-[var(--marketing-accent)] underline underline-offset-4" href={href} target="_blank" rel="noopener noreferrer">{title}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {articleVideo ? (
              <AiNewsVideo video={articleVideo} locale={forceLocale} articleTitle={localized.title} />
            ) : null}

            <AiNewsInteractions
              slug={canonicalSlug}
              labels={{
                like: t.aiNews.like,
                favorite: t.aiNews.favorite,
                share: t.aiNews.share,
                copyLink: t.aiNews.copyLink,
                backToTop: t.aiNews.backToTop,
                loginRequired: t.aiNews.loginRequired,
                articleSupportLabel: t.aiNews.articleSupportLabel,
              }}
            />

            {localized.impactNotes ? (
              <section className="glass rounded-2xl p-6">
                <h2 className="text-2xl font-black text-[var(--marketing-text)]">
                  {t.aiNews.impactTitle}
                </h2>
                <p className="mt-4 whitespace-pre-line text-base leading-8 text-[var(--marketing-muted)]">
                  {localized.impactNotes}
                </p>
              </section>
            ) : null}

            {relatedTools.length > 0 ? (
              <section data-ai-news-related-products>
                <SectionTitle title={t.aiNews.relatedTools} />
                <div className="ai-news-related-tools-grid grid gap-4">
                  {relatedTools.map((tool) => (
                    <div
                      key={tool.id}
                      className="contents"
                      data-analytics-event="content_to_product_click"
                      data-analytics-entity-type="tool"
                      data-analytics-entity-id={tool.id}
                      data-analytics-meta-source="ai-news"
                    >
                      <ToolCard tool={tool} locale={forceLocale} variant="compact" />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {relatedArticles.length ? (
              <section className="glass rounded-2xl p-6">
                <h2 className="text-2xl font-black text-[var(--marketing-text)]">
                  {t.aiNews.relatedNews}
                </h2>
                <div className="mt-5 grid gap-3">
                  {relatedArticles.map((item) => (
                    <Link
                      key={item.id}
                      href={buildCanonicalAiNewsPath(item, forceLocale)}
                      className="rounded-xl border border-[var(--marketing-border)] bg-[var(--marketing-card)] p-4 transition-colors hover:border-[var(--marketing-accent)]/45"
                    >
                      <p className="break-words font-semibold text-[var(--marketing-text)]">
                        {forceLocale === "en"
                          ? buildLocalizedNewsTitle(
                              {
                                title: item.title,
                                englishTitle: item.englishTitle,
                                categoryName: item.category?.name,
                              },
                              forceLocale,
                            )
                          : item.title}
                      </p>
                      <p className="mt-2 break-words text-sm leading-6 text-[var(--marketing-muted)]">
                        {forceLocale === "en"
                          ? buildLocalizedNewsSummary(
                              {
                                title: item.title,
                                englishTitle: item.englishTitle,
                                summary: item.summary,
                                englishSummary: item.englishSummary,
                                description: item.description,
                                englishDescription: item.englishDescription,
                                categoryName: item.category?.name,
                              },
                              forceLocale,
                            )
                          : item.summary}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            {localized.conclusion && !embeddedSections.summary ? (
              <section className="glass rounded-2xl p-6">
                <h2 className="text-2xl font-black text-[var(--marketing-text)]">
                  {t.aiNews.conclusion}
                </h2>
                <p className="mt-4 whitespace-pre-line text-base leading-8 text-[var(--marketing-muted)]">
                  {localized.conclusion}
                </p>
              </section>
            ) : null}

            {!embeddedSections.faq ? (
            <section className="glass rounded-2xl p-6">
              <h2 className="text-2xl font-black text-[var(--marketing-text)]">
                FAQ
              </h2>
              <div className="mt-5 grid gap-3">
                {articleFaqItems.map((item) => (
                    <details key={item.question} className="rounded-xl border border-[var(--marketing-border)] bg-[var(--marketing-card)] p-4">
                    <summary className="cursor-pointer list-none font-semibold text-[var(--marketing-text)] [&::-webkit-details-marker]:hidden">
                      {item.question}
                    </summary>
                    <p className="mt-3 text-sm leading-7 text-[var(--marketing-muted)]">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
            ) : null}

          </div>
        </div>
        </article>
      </main>
    </Container>
  );
}

function localizeArticle(article: NewsArticle, locale: Locale) {
  if (locale === "en") {
    const summary =
      article.englishSummary ||
      buildLocalizedNewsSummary(
        {
          title: article.title,
          englishTitle: article.englishTitle,
          summary: article.summary,
          englishSummary: article.englishSummary,
          description: article.description,
          englishDescription: article.englishDescription,
          categoryName: article.category?.name,
        },
        "en",
      );

    return {
      title: buildLocalizedNewsTitle(
        {
          title: article.title,
          englishTitle: article.englishTitle,
          categoryName: article.category?.name,
        },
        "en",
      ),
      subtitle: article.englishSubtitle || article.subtitle,
      description: resolveAiNewsMetaDescription(
        [
          article.englishSeoDescription,
          article.englishSummary,
          article.englishDescription,
          article.seoDescription,
          article.summary,
          article.description,
        ],
        buildAiNewsDescriptionFallback({
          title: article.englishTitle || article.title,
          categoryName: article.category?.name,
          locale: "en",
        }),
      ),
      summary,
      content: resolveLocalizedNewsContent(
        article.content,
        article.englishContent,
        "en",
      ),
      keyTakeaways: article.englishKeyTakeaways.length
        ? article.englishKeyTakeaways
        : article.keyTakeaways,
      impactNotes: article.englishImpactNotes || article.impactNotes,
      conclusion: article.englishConclusion || article.conclusion,
    };
  }

  return {
    title: article.title,
    subtitle: article.subtitle,
    description: resolveAiNewsMetaDescription(
      [article.seoDescription, article.summary, article.description],
      buildAiNewsDescriptionFallback({
        title: article.title,
        categoryName: article.category?.name,
        locale: "zh",
      }),
    ),
    summary: article.summary,
    content: article.content,
    keyTakeaways: article.keyTakeaways,
    impactNotes: article.impactNotes,
    conclusion: article.conclusion,
  };
}

export function NewsContent({ blocks }: { blocks: NewsContentBlock[] }) {
  return (
    <div className="ai-news-article-content space-y-5">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          const Tag = block.level === 2 ? "h2" : "h3";
          return (
            <Tag
              key={`${block.id}-${index}`}
              id={block.id}
              className={
                block.level === 2
                  ? "scroll-mt-28 text-2xl font-black text-[var(--marketing-text)]"
                  : "scroll-mt-28 text-xl font-bold text-[var(--marketing-text)]"
              }
            >{block.parts ? <InlineParts parts={block.parts} /> : <span dangerouslySetInnerHTML={{ __html: block.text }} />}</Tag>
          );
        }

        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag
              key={index}
              className={`space-y-2 pl-5 text-base leading-8 text-[var(--marketing-muted)] ${block.ordered ? "list-decimal" : "list-disc"}`}
            >
              {block.items.map((item) => (
                <li
                  key={
                    typeof item === "string"
                      ? item
                      : item.parts.map((part) => part.text).join("")
                  }
                >
                  {typeof item === "string" ? (
                    <span dangerouslySetInnerHTML={{ __html: item }} />
                  ) : (
                    <InlineParts parts={item.parts} />
                  )}
                </li>
              ))}
            </Tag>
          );
        }

        if (block.type === "quote") {
          return (
            <blockquote
              key={index}
              className="rounded-2xl border border-[var(--marketing-accent)]/25 bg-[var(--marketing-accent)]/8 p-5 text-base leading-8 text-[var(--marketing-text)]"
            >{block.parts ? <InlineParts parts={block.parts} /> : <span dangerouslySetInnerHTML={{ __html: block.text }} />}</blockquote>
          );
        }

        if (block.type === "table") {
          return (
            <div key={index} className="max-w-full overflow-x-auto rounded-xl border border-[var(--marketing-border)]">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[var(--marketing-accent)]/8 text-[var(--marketing-text)]">
                  <tr>{block.headers.map((cell, column) => <th key={column} scope="col" className="border-b border-[var(--marketing-border)] px-3 py-2 font-semibold"><NewsTableCellContent cell={cell} /></th>)}</tr>
                </thead>
                <tbody className="text-[var(--marketing-muted)]">
                  {block.rows.map((row, rowIndex) => <tr key={rowIndex}>{block.headers.map((_, column) => <td key={column} className="border-b border-[var(--marketing-border)] px-3 py-2 align-top"><NewsTableCellContent cell={row[column] ?? ""} /></td>)}</tr>)}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "video") {
          return <video key={index} className="w-full rounded-xl" src={block.src} controls playsInline preload="metadata" aria-label={block.label || undefined} />;
        }
        if (block.type === "image") {
          return (
            <figure
              key={`${block.src}-${index}`}
              className="overflow-hidden rounded-2xl border border-[var(--marketing-border)] bg-[var(--marketing-card-soft)]"
            >
              <Image
                src={block.src}
                alt={block.alt}
                width={1200}
                height={675}
                className="content-thumbnail-outline h-auto w-full object-contain"
                unoptimized
              />
              {block.caption ? (
                <figcaption
                  className="px-4 py-3 text-sm leading-6 text-[var(--marketing-muted)]"
                  dangerouslySetInnerHTML={{ __html: block.caption }}
                />
              ) : null}
            </figure>
          );
        }

        if (block.type === "code") {
          return (
            <pre
              key={index}
              className="overflow-x-auto rounded-2xl border border-[var(--marketing-border)] bg-[#05070B] p-4 text-sm leading-6 text-[#C5D0E2]"
            >
              <code>{block.code}</code>
            </pre>
          );
        }

        return (
          <p
            key={index}
            className="text-base leading-8 text-[var(--marketing-muted)]"
          >
            {block.parts ? (
              <InlineParts parts={block.parts} />
            ) : (
              <span dangerouslySetInnerHTML={{ __html: block.text ?? "" }} />
            )}
          </p>
        );
      })}
    </div>
  );
}

function InlineParts({ parts }: { parts: NewsInlinePart[] }) {
  return (
    <>
      {parts.map((part, index) => {
        if (part.type === "link") {
          const href = normalizeAiNewsInternalHref(part.href);
          const className = "font-semibold text-[var(--marketing-accent)] underline decoration-[var(--marketing-accent)]/35 underline-offset-4 transition-[text-decoration-color] hover:decoration-[var(--marketing-accent)]";
          const content = href !== part.href && href.split(/[?#]/, 1)[0].endsWith(promptTutorialPath)
            ? (href.startsWith("/en/") ? "Practical AI prompts for work and learning" : "高频 AI 提示词 · 工作与学习")
            : part.parts ? <InlineParts parts={part.parts} /> : <span dangerouslySetInnerHTML={{ __html: part.text }} />;
          return href.startsWith("/")
            ? <Link key={`${href}-${index}`} href={href} className={className}>{content}</Link>
            : <a key={`${href}-${index}`} href={href} className={className} target="_blank" rel="noopener noreferrer">{content}</a>;
        }

        if (part.type === "bold") return part.parts
          ? <strong key={`bold-${index}`}><InlineParts parts={part.parts} /></strong>
          : <strong key={`bold-${index}`} dangerouslySetInnerHTML={{ __html: part.text }} />;
        if (part.type === "size") return part.parts
          ? <span key={`size-${index}`} style={{ fontSize: `${part.size}px` }}><InlineParts parts={part.parts} /></span>
          : <span key={`size-${index}`} style={{ fontSize: `${part.size}px` }} dangerouslySetInnerHTML={{ __html: part.text }} />;
        if (part.type === "background") return part.parts
          ? <span key={`background-${index}`} style={{ backgroundColor: part.color, borderRadius: 3, paddingInline: 2 }}><InlineParts parts={part.parts} /></span>
          : <span key={`background-${index}`} style={{ backgroundColor: part.color, borderRadius: 3, paddingInline: 2 }} dangerouslySetInnerHTML={{ __html: part.text }} />;
        if (part.type === "code") return <code key={`code-${index}`} dangerouslySetInnerHTML={{ __html: part.text }} />;

        return (
          <span
            key={`${part.text}-${index}`}
            dangerouslySetInnerHTML={{ __html: part.text }}
          />
        );
      })}
    </>
  );
}

function NewsTableCellContent({ cell }: { cell: string | { parts: NewsInlinePart[] } }) {
  return typeof cell === "string"
    ? <span dangerouslySetInnerHTML={{ __html: cell }} />
    : <InlineParts parts={cell.parts} />;
}

function normalizeAiNewsInternalHref(href: string) {
  const path = extractSameSitePath(href);

  if (!path) {
    return href;
  }

  const normalizedPath = path.split(/[?#]/, 1)[0].replace(/\/$/, "");
  const suffix = href.match(/[?#].*$/)?.[0] ?? "";
  const product = removedProductHrefReplacements[normalizedPath];
  if (product) return product + suffix;
  const prefix = normalizedPath.startsWith("/en/") ? "/en" : "";
  const replacement = archivedArticleLinks[normalizedPath.slice(prefix.length)];
  return replacement ? prefix + replacement + suffix : href;
}

function extractSameSitePath(href: string) {
  if (href.startsWith("/")) {
    return href;
  }

  try {
    const url = new URL(href);
    if (
      url.hostname === "www.enhe-tech.com.cn" ||
      url.hostname === "enhe-tech.com.cn"
    ) {
      return url.pathname;
    }
  } catch {
    return null;
  }

  return null;
}

function buildKeywordContainsOr(keywords: string[], fields: string[]) {
  return keywords.flatMap((keyword) =>
    fields.map((field) => ({
      [field]: { contains: keyword, mode: "insensitive" as const },
    })),
  );
}

function buildNewsKeywordOr(keywords: string[]) {
  return [
    ...buildKeywordContainsOr(keywords, [
      "title",
      "subtitle",
      "summary",
      "description",
      "keywords",
      "seoTitle",
      "seoDescription",
      "seoKeywords",
      "englishTitle",
      "englishSummary",
      "englishKeywords",
      "englishSeoKeywords",
    ]),
    ...keywords.map((keyword) => ({
      category: { name: { contains: keyword, mode: "insensitive" as const } },
    })),
    ...keywords.map((keyword) => ({
      tagLinks: {
        some: {
          tag: { name: { contains: keyword, mode: "insensitive" as const } },
        },
      },
    })),
  ];
}

async function getRelatedTools(ids: string[]) {
  const selectedIds = [...new Set(ids)].slice(0, 4);
  if (!selectedIds.length) return [];
  const { prisma } = await import("@/lib/db");
  const selected = await prisma.tool.findMany({
    where: { id: { in: selectedIds }, status: "published" },
    include: {
      category: true,
      priceSpecs: {
        where: { status: "active" },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  const byId = new Map(selected.map((tool) => [tool.id, tool]));
  return selectedIds.flatMap((id) => {
    const tool = byId.get(id);
    return tool ? [tool] : [];
  });
}

async function getRelatedNewsArticles(
  article: NewsArticle,
  keywords: string[],
) {
  const { prisma } = await import("@/lib/db");
  const explicit = article.relatedArticleIds.length
    ? await prisma.newsArticle.findMany({
        where: { id: { in: article.relatedArticleIds }, status: "published" },
        include: { category: true, tagLinks: { include: { tag: true } } },
        take: 6,
      })
    : [];

  const [keywordMatched, categoryFallback, latestFallback] = await Promise.all([
    keywords.length
      ? prisma.newsArticle.findMany({
          where: {
            status: "published",
            id: { not: article.id },
            OR: buildNewsKeywordOr(keywords),
          },
          include: { category: true, tagLinks: { include: { tag: true } } },
          orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
          take: 6,
        })
      : Promise.resolve([]),
    article.categoryId
      ? prisma.newsArticle.findMany({
          where: {
            status: "published",
            id: { not: article.id },
            categoryId: article.categoryId,
          },
          include: { category: true, tagLinks: { include: { tag: true } } },
          orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
          take: 6,
        })
      : Promise.resolve([]),
    prisma.newsArticle.findMany({
      where: {
        status: "published",
        id: { not: article.id },
      },
      include: { category: true, tagLinks: { include: { tag: true } } },
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
      take: 6,
    }),
  ]);

  return mergeAiNewsRelatedItems(
    [explicit, keywordMatched, categoryFallback, latestFallback],
    6,
  );
}

function buildNewsArticleSchema(
  article: NewsArticle,
  localized: ReturnType<typeof localizeArticle>,
  locale: Locale,
  coverImage: string | null,
) {
  const url = absoluteUrl(buildCanonicalAiNewsPath(article, locale));
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: localized.title,
    description: localized.description,
    url,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    inLanguage: locale === "en" ? "en-US" : "zh-CN",
    datePublished: toNewsIsoDate(article.publishedAt ?? article.createdAt),
    dateModified: toNewsIsoDate(article.updatedAt),
    author: buildAiNewsAuthorSchema(
      article.author || siteName,
      enheOrganizationReference,
    ),
    publisher: enheOrganizationReference,
    ...(coverImage ? { image: [absoluteUrl(coverImage)] } : {}),
    keywords:
      buildLocalizedNewsKeywordList(
        {
          keywords: article.keywords,
          seoKeywords: article.seoKeywords,
          englishKeywords: article.englishKeywords,
          englishSeoKeywords: article.englishSeoKeywords,
          categoryName: article.category?.name,
          tagNames: article.tagLinks.map(({ tag }) => tag.name),
        },
        locale,
      ).join(", ") || undefined,
  };
}

function buildAiNewsFaqItems(
  localized: ReturnType<typeof localizeArticle>,
  locale: Locale,
) {
  if (locale === "en") {
    return [
      {
        question: "What is this ENHE AI article about?",
        answer: localized.summary,
      },
      {
        question: "Why is this AI update worth watching?",
        answer:
          localized.keyTakeaways.join(" ") ||
          "It may affect how AI users choose tools, understand platform changes, and plan practical AI workflows.",
      },
      {
        question: "What does it mean for everyday AI users?",
        answer:
          localized.impactNotes ||
          "Everyday users should compare the update with their own tool needs, data boundaries, account access, and learning path before changing workflows.",
      },
      {
        question: "Where can readers continue learning on ENHE AI?",
        answer:
          "Readers can continue with ENHE AI software apps, AI skill tutorials, and AI account service guidance to turn the news signal into practical action.",
      },
    ];
  }

  return [
    {
      question: "这篇 ENHE AI 文章讲的是什么？",
      answer: localized.summary,
    },
    {
      question: "这件事为什么值得关注？",
      answer:
        localized.keyTakeaways.join(" ") ||
        "这类 AI 更新可能影响用户选择工具、理解平台变化、规划本地部署或搭建 AI 工作流的方式。",
    },
    {
      question: "对普通 AI 用户有什么影响？",
      answer:
        localized.impactNotes ||
        "普通用户可以结合自己的任务、数据边界、账号权限和学习成本判断是否需要试用相关工具或调整工作流。",
    },
    {
      question: "还能在 ENHE AI 查看哪些相关内容？",
      answer:
        "可以继续查看 ENHE AI 的 AI软件应用、AI技能教程和 AI账号服务栏目，把资讯判断转化为工具选择、学习路径或合规使用建议。",
    },
  ];
}

function formatDate(value: Date | string, locale: Locale) {
  return new Date(value).toLocaleDateString(
    locale === "en" ? "en-US" : "zh-CN",
  );
}
