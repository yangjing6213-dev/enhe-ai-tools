import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CalendarDays, LockKeyhole, Signal } from "lucide-react";
import { ContentlessState } from "@/components/redesign/contentless-state";
import { Badge, ButtonLink, Container, EmptyState, SectionTitle } from "@/components/ui";
import { buildAiTrendLoginUrl, getAiTrendBriefingSummaries, localizeAiTrendBriefingView } from "@/lib/ai-trends";
import { getCurrentUser } from "@/lib/auth";
import { type Locale } from "@/lib/dictionaries";
import { absoluteUrl, buildLocalePath, buildMetaDescription, buildMetadataTitle, defaultOgImage, siteName } from "@/lib/seo";

const archivePath = "/ai-trends/daily";
const pageSize = 30;

function archiveHref(locale: Locale, page: number) {
  return buildLocalePath(archivePath, locale) + (page > 1 ? `?page=${page}` : "");
}

export function archivePagination(rawPage?: string | string[]) {
  const page = typeof rawPage === "string" && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  if (!Number.isSafeInteger(page) || (page - 1) * pageSize > 2_147_483_647) notFound();
  return { page, languageHrefs: { zh: archiveHref("zh", page), en: archiveHref("en", page) } };
}

const copy = {
  zh: {
    title: "AI趋势周报",
    description: "AI 趋势周报历史。公开用户可阅读已发布摘要，登录用户可阅读完整 HTML 报告。",
    intro: "每周结合公开资料整理可实际验证的 AI 应用场景，审核后发布。可浏览已发布摘要，登录后可阅读完整报告。",
    back: "返回趋势总览",
    login: "登录查看完整报告",
    archiveTitle: "分析历史",
    readFull: "阅读全文",
    readSummary: "阅读摘要",
    summaryUnavailable: "暂无英文摘要",
    viewReportDetails: "查看报告详情",
    emptyTitle: "暂无分析",
    emptyText: "第一份 AI 趋势周报发布后，这里会显示公开摘要。",
    sources: "个来源信号",
    scenarioTitle: "细分场景",
    developmentPriority: "开发优先级",
    loginHint: "登录后看全文"
  },
  en: {
    title: "Weekly AI Brief",
    description: "Archive of weekly AI briefs. Public readers can view published summaries, and signed-in users can read full HTML reports.",
    intro:
      "Weekly briefs use public sources to identify AI tasks you can test, then publish after review. Browse available summaries or sign in to read the full report.",
    back: "Back to trend overview",
    login: "Log in to read the full report",
    archiveTitle: "Analysis history",
    readFull: "Read full report",
    readSummary: "Read summary",
    summaryUnavailable: "English summary unavailable",
    viewReportDetails: "View Report Details",
    emptyTitle: "No analysis yet",
    emptyText: "Public summaries will appear here after the first AI trend briefing is published.",
    sources: "source signals",
    scenarioTitle: "Scenarios",
    developmentPriority: "Development priority",
    loginHint: "Log in for full text"
  }
} as const;

export function generateAiTrendDailyArchiveMetadata(locale: Locale = "zh", page = 1): Metadata {
  const text = copy[locale];
  const title = buildMetadataTitle({ pageTitle: text.title, brand: siteName });
  const description = buildMetaDescription(text.description);
  const canonicalPath = archiveHref(locale, page);

  return {
    title,
    description,
    alternates: {
      canonical: absoluteUrl(canonicalPath)
    },
    robots: {
      index: false,
      follow: true
    },
    openGraph: {
      title,
      description,
      url: absoluteUrl(canonicalPath),
      siteName,
      images: [{ url: absoluteUrl(defaultOgImage), alt: text.title }],
      locale: locale === "en" ? "en_US" : "zh_CN",
      type: "website"
    }
  };
}

export async function AiTrendDailyArchivePageShell({ forceLocale = "zh", page = 1 }: { forceLocale?: Locale; page?: number } = {}) {
  const text = copy[forceLocale];
  if (!process.env.DATABASE_URL?.trim()) {
    return (
      <ContentlessState
        locale={forceLocale}
        className="ai-trends-daily-page"
        eyebrow={forceLocale === "en" ? "Weekly Analysis" : "每周趋势分析"}
        title={text.title}
        intro={text.intro}
        statusLabel="UNVERIFIED"
        stateTitle={forceLocale === "en" ? "Weekly analysis is being prepared" : "每周分析准备中"}
        statusText={
          forceLocale === "en"
            ? "Verified trend summaries will appear after the source data and reports are reviewed."
            : "趋势数据和报告完成核验后，再展示公开摘要。"
        }
        primaryAction={{
          href: buildLocalePath("/ai-trends", forceLocale),
          label: text.back,
        }}
        secondaryActions={[
          {
            href: buildLocalePath("/ai-news", forceLocale),
            label: forceLocale === "en" ? "Read AI News" : "阅读 AI 资讯",
          },
        ]}
      />
    );
  }

  const [briefings, user] = await Promise.all([getAiTrendBriefingSummaries(pageSize + 1, (page - 1) * pageSize), getCurrentUser()]);
  if (page > 1 && !briefings.length) notFound();
  const hasNext = briefings.length > pageSize;
  const isLoggedIn = Boolean(user);
  const localizedBriefings = briefings.slice(0, pageSize).map((briefing) => localizeAiTrendBriefingView(briefing, forceLocale));

  return (
    <Container className="py-14">
      <section className="surface-panel p-7 md:p-10">
        <Badge className="text-[var(--marketing-accent)]">{forceLocale === "en" ? "Weekly Analysis" : "每周趋势分析"}</Badge>
        <h1 className="mt-5 text-4xl font-black leading-tight text-[var(--marketing-text)] md:text-5xl">{text.title}</h1>
        <p className="mt-5 max-w-3xl text-base font-medium leading-8 text-[var(--marketing-muted)]">{text.intro}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          {!isLoggedIn ? (
            <ButtonLink href={buildAiTrendLoginUrl(new Date().toISOString().slice(0, 10), forceLocale)} variant="ghost">
              {text.login}
            </ButtonLink>
          ) : null}
        </div>
      </section>

      <section className="mt-12">
        <SectionTitle title={text.archiveTitle} />
        {localizedBriefings.length ? (
          <div className="grid gap-5">
            {localizedBriefings.map((briefing) => (
              <article key={briefing.id} className="surface-panel-soft p-5">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--marketing-muted)]">
                      <span className="inline-flex items-center gap-2 text-[var(--marketing-accent)]">
                        <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
                        <time dateTime={briefing.slug}>{briefing.slug}</time>
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <Signal size={15} strokeWidth={1.8} aria-hidden="true" />
                  <span className="tabular-nums">{briefing.sourceCount}</span> {text.sources}
                      </span>
                      {!isLoggedIn ? (
                        <span className="inline-flex items-center gap-2">
                          <LockKeyhole size={15} strokeWidth={1.8} aria-hidden="true" />
                          {text.loginHint}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-3 text-2xl font-black leading-snug text-[var(--marketing-text)]">{briefing.title}</h2>
                    {forceLocale === "en" && !briefing.englishSummaryAvailable ? (
                      <p className="mt-3 text-base leading-8 text-[var(--marketing-muted)]">{text.summaryUnavailable}</p>
                    ) : (
                      <p className="mt-3 text-base leading-8 text-[var(--marketing-muted)]">{briefing.coreConclusion}</p>
                    )}
                    {(forceLocale !== "en" || briefing.englishSummaryAvailable) && briefing.publicHighlights.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {briefing.publicHighlights.slice(0, 5).map((highlight) => (
                          <Badge key={highlight}>{highlight}</Badge>
                        ))}
                      </div>
                    ) : null}
                    {briefing.demandBreakdowns.length ? (
                      <div className="mt-5 grid gap-2 md:grid-cols-3">
                        {briefing.demandBreakdowns[0].scenarios.slice(0, 3).map((scenario) => (
                          <div key={`${briefing.id}-${scenario.name}`} className="rounded-xl border border-white/10 bg-white/7 p-3">
                            <div className="flex items-start justify-between gap-3">
                              <p className="text-sm font-bold leading-6 text-[var(--marketing-text)]">{scenario.name}</p>
                            </div>
                            {scenario.developmentPriority || scenario.urgency ? (
                              <p className="mt-2 text-xs leading-5 text-[var(--marketing-muted)]">
                                {text.developmentPriority} {scenario.developmentPriority || scenario.urgency}
                              </p>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <Link
                    href={buildLocalePath(`/ai-trends/daily/${briefing.slug}`, forceLocale)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-[var(--marketing-accent)]/40 px-5 py-3 text-sm font-bold text-[var(--marketing-accent)] transition-colors hover:border-[var(--marketing-accent)]"
                  >
                    {forceLocale === "en" && !briefing.englishSummaryAvailable
                      ? text.viewReportDetails
                      : isLoggedIn ? text.readFull : text.readSummary}
                    <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title={text.emptyTitle} text={text.emptyText} />
        )}
        {page > 1 || hasNext ? (
          <nav aria-label={forceLocale === "en" ? "Archive pages" : "周报分页"} className="mt-8 flex flex-wrap items-center justify-center gap-4">
            {page > 1 ? <ButtonLink variant="ghost" href={archiveHref(forceLocale, page - 1)}>{forceLocale === "en" ? "Previous" : "上一页"}</ButtonLink> : null}
            <span aria-current="page">{forceLocale === "en" ? `Page ${page}` : `第 ${page} 页`}</span>
            {hasNext ? <ButtonLink variant="ghost" href={archiveHref(forceLocale, page + 1)}>{forceLocale === "en" ? "Next" : "下一页"}</ButtonLink> : null}
          </nav>
        ) : null}
      </section>
    </Container>
  );
}
