"use client";

import { ArrowUpRight, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useTransition } from "react";
import type { FormEvent } from "react";
import { PrefetchLink } from "@/components/prefetch-link";
import { trackClientAnalyticsEvent } from "@/components/analytics-tracker";
import type {
  PublicSearchResult,
  PublicSearchResultType,
} from "@/lib/public-search";

const SearchStrands = dynamic(
  () => import("@/components/search/search-strands.client"),
  {
    ssr: false,
    loading: () => <div className="public-search-strands-static" />,
  },
);

type PublicSearchDialogProps = {
  searchPath: string;
  homePath: string;
  query: string;
  results: PublicSearchResult[];
  pagination: {
    total: number;
    page: number;
    totalPages: number;
    previous?: string;
    next?: string;
  };
  failed: boolean;
  emptyRecommendations?: Array<{ id: string; title: string; category: string; href: string; description: string; priceLabel: string }>;
  hotKeywords?: string[];
  analyticsLocale?: "zh" | "en";
  labels: {
    title: string;
    inputLabel: string;
    placeholder: string;
    submit: string;
    close: string;
    loading: string;
    initialText: string;
    emptyText: string;
    hotProductsTitle: string;
    hotKeywordsTitle: string;
    errorText: string;
    resultCount: string;
    pagination: string;
    previous: string;
    next: string;
    pageText: string;
    types: Record<PublicSearchResultType, string>;
  };
};

export function PublicSearchDialog({
  searchPath,
  homePath,
  query,
  results,
  pagination,
  failed,
  emptyRecommendations = [],
  hotKeywords = [],
  analyticsLocale,
  labels,
}: PublicSearchDialogProps) {
  const router = useRouter();
  const pageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const { emptyText, errorText } = labels;
  const lastObservedQuery = useRef("");
  const resultCount = pagination.total;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [query, pagination.page]);

  useEffect(() => {
    if (!analyticsLocale || failed || !query) {
      lastObservedQuery.current = "";
      return;
    }
    if (lastObservedQuery.current === query) return;
    lastObservedQuery.current = query;
    trackClientAnalyticsEvent({
      eventName: "view_site_search_results",
      path: searchPath,
      metadata: { locale: analyticsLocale, resultCount },
    });
  }, [analyticsLocale, failed, query, resultCount, searchPath]);

  const closeDialog = useCallback(() => {
    router.push(homePath);
  }, [homePath, router]);

  useEffect(() => {
    inputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDialog();
      if (event.key === "Tab") {
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ) ?? [],
        ).filter((element) => element.offsetParent !== null);
        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeDialog]);

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;

    const interactivePointer = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    const restingPoint = { x: 0.5, y: 0.3 };
    const target = { ...restingPoint };
    const current = { ...restingPoint };
    let frameId = 0;

    const renderPointer = () => {
      frameId = 0;
      current.x += (target.x - current.x) * 0.09;
      current.y += (target.y - current.y) * 0.09;

      page.style.setProperty("--search-pointer-x", `${current.x * 100}%`);
      page.style.setProperty("--search-pointer-y", `${current.y * 100}%`);
      page.style.setProperty("--search-parallax-x", `${(current.x - 0.5) * 16}px`);
      page.style.setProperty("--search-parallax-y", `${(current.y - 0.3) * 12}px`);

      if (
        Math.abs(target.x - current.x) > 0.0005 ||
        Math.abs(target.y - current.y) > 0.0005
      ) {
        frameId = window.requestAnimationFrame(renderPointer);
      }
    };

    const queuePointerRender = () => {
      if (!frameId) frameId = window.requestAnimationFrame(renderPointer);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!interactivePointer.matches) return;
      const rect = page.getBoundingClientRect();
      target.x = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
      target.y = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);
      queuePointerRender();
    };

    const resetPointer = () => {
      target.x = restingPoint.x;
      target.y = restingPoint.y;
      queuePointerRender();
    };

    const handleInteractionModeChange = () => {
      if (!interactivePointer.matches) resetPointer();
    };

    page.addEventListener("pointermove", handlePointerMove, { passive: true });
    page.addEventListener("pointerleave", resetPointer);
    interactivePointer.addEventListener("change", handleInteractionModeChange);

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      page.removeEventListener("pointermove", handlePointerMove);
      page.removeEventListener("pointerleave", resetPointer);
      interactivePointer.removeEventListener("change", handleInteractionModeChange);
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextQuery = String(formData.get("q") ?? "").trim();
    const nextUrl = nextQuery
      ? `${searchPath}?${new URLSearchParams({ q: nextQuery }).toString()}`
      : searchPath;
    startTransition(() => router.push(nextUrl));
  }

  const statusText = failed
    ? errorText
    : isPending
      ? labels.loading
      : query
        ? results.length
          ? labels.resultCount.replace("{count}", String(pagination.total))
          : emptyText
        : labels.initialText;

  return (
    <div ref={pageRef} className="public-search-overlay" role="presentation">
      <section
        ref={dialogRef}
        className="public-search-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-search-title"
      >
        <div className="public-search-toolbar">
          <button
            type="button"
            className="public-search-close cursor-target"
            aria-label={labels.close}
            title={labels.close}
            onClick={closeDialog}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="public-search-strands-stage" aria-hidden="true">
          <SearchStrands />
        </div>

        <h1 id="public-search-title" className="sr-only">
          {labels.title}
        </h1>

        <form
          className="public-search-form enhe-search-surface"
          action={searchPath}
          method="get"
          role="search"
          onSubmit={handleSubmit}
        >
          <label className="sr-only" htmlFor="public-search-input">
            {labels.inputLabel}
          </label>
          <Search size={20} aria-hidden="true" />
          <input
            key={query}
            ref={inputRef}
            id="public-search-input"
            name="q"
            type="search"
            defaultValue={query}
            placeholder={labels.placeholder}
            maxLength={80}
            autoComplete="off"
          />
          <button type="submit" className="public-search-submit cursor-target">
            <Search size={17} aria-hidden="true" />
            <span>{labels.submit}</span>
          </button>
        </form>

        <p className="public-search-status tabular-nums" aria-live="polite">
          {statusText}
        </p>


        {!failed && query && !results.length && (emptyRecommendations.length || hotKeywords.length) ? (
          <div className="public-search-empty-recommendations">
            {hotKeywords.length ? (
              <div className="public-search-hot-keywords">
                <h2>{labels.hotKeywordsTitle}</h2>
                <div>
                  {hotKeywords.map((keyword) => (
                    <Link key={keyword} prefetch={false} href={`${searchPath}?${new URLSearchParams({ q: keyword }).toString()}`}>
                      {keyword}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
            {emptyRecommendations.length ? (
              <>
                <h2>{labels.hotProductsTitle}</h2>
                <div className="public-search-hot-products">
                  {emptyRecommendations.map((product) => (
                    <PrefetchLink key={product.id} prefetch={false} href={product.href} className="public-search-hot-product cursor-target">
                      <span className="public-search-result-type">{product.category}</span>
                      <strong>{product.title}</strong>
                      <small>{product.description}</small>
                      <span className="public-search-hot-price">{product.priceLabel}</span>
                    </PrefetchLink>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
        {!failed && results.length ? (
          <div className="public-search-results">
            {results.map((result) => (
              <PrefetchLink
                key={result.id}
                prefetch={false}
                href={result.href}
                className="public-search-result cursor-target"
                data-analytics-event={analyticsLocale ? "click_site_search_result" : undefined}
                data-analytics-meta-category={result.type}
                data-analytics-entity-type={result.id.startsWith("tool-") ? "tool" : result.type}
                data-analytics-entity-id={result.id.startsWith("tool-") ? result.id.slice(5) : result.id}
              >
                <span className="public-search-result-type">
                  {labels.types[result.type]}
                </span>
                <span className="public-search-result-copy">
                  <strong>{result.title}</strong>
                  <small>{result.excerpt}</small>
                </span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </PrefetchLink>
            ))}
            {pagination.totalPages > 1 ? (
              <nav className="forum-pager" aria-label={labels.pagination}>
                {pagination.previous
                  ? <Link className="forum-primary-button" prefetch={false} rel="prev" href={pagination.previous}>{labels.previous}</Link>
                  : <button type="button" className="forum-primary-button" disabled>{labels.previous}</button>}
                <span className="tabular-nums" aria-current="page">
                  {labels.pageText.replace("{page}", String(pagination.page)).replace("{pages}", String(pagination.totalPages))}
                </span>
                {pagination.next
                  ? <Link className="forum-primary-button" prefetch={false} rel="next" href={pagination.next}>{labels.next}</Link>
                  : <button type="button" className="forum-primary-button" disabled>{labels.next}</button>}
              </nav>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
