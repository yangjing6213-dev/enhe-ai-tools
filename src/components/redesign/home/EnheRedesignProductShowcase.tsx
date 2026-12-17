"use client";

import Image, { getImageProps } from "next/image";
import { EnheIconfontIcon } from "@/components/redesign/enhe-iconfont-icon";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { RedesignLocale } from "@/components/redesign/types";
import {
  HOME_PRODUCT_COUNT,
  HOME_PRODUCT_DEFAULT_INDEX,
} from "@/lib/redesign/home/home-products";
import {
  createDefaultHomeProductShowcase,
  resolveHomeShowcaseMediaSrc,
  type HomeProductShowcaseItem,
} from "@/lib/redesign/home/home-product-showcase";
import { getApprovedLocalizedToolName } from "@/lib/tool-localization";
import { PRODUCT_AUTO_INTERVAL_MS } from "./early-showcase";

import styles from "./EnheRedesignProductStageMotion.module.css";

export type ProductMediaStatus = "loading" | "ready" | "slow" | "error";
export type ProductMediaState = Record<string, ProductMediaStatus>;

export function getWrappedProductIndex(index: number, delta: -1 | 1, count: number = HOME_PRODUCT_COUNT) {
  return count > 0 ? (index + delta + count) % count : 0;
}

export function updateProductMediaState(
  state: Readonly<ProductMediaState>,
  productId: string,
  status: ProductMediaStatus,
): ProductMediaState {
  return { ...state, [productId]: status };
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MEDIA_RETRY_DELAY_MS = 4500;
const DEFAULT_HOME_PRODUCTS = createDefaultHomeProductShowcase();
const COVER_SIZES = "(max-width: 767px) calc(75vw - 90px), (max-width: 1180px) calc(66vw - 36px), 930px";

// Browsers with scripting disabled fetch even hidden lazy images. Keep the
// same optimized candidates inert until an early click actually needs one.
function DeferredCover({ src, alt, unoptimized, active, status, report }: {
  src: string;
  alt: string;
  unoptimized: boolean;
  active: boolean;
  status: ProductMediaStatus;
  report: (status: ProductMediaStatus) => void;
}) {
  const { props } = getImageProps({ src, alt, unoptimized, fill: true, sizes: COVER_SIZES });
  function attachCover(image: HTMLImageElement | null) {
    if (!image) return;
    const source = image.parentElement?.querySelector("source");
    // Keep an already decoded picture intact across the handoff. Assign only
    // one URL source, even on a cold cache or when switching very quickly.
    if (source && !source.srcset && props.srcSet) source.srcset = props.srcSet;
    else if (!source && !image.hasAttribute("src")) image.src = props.src;
    else if (status === "loading" && image.complete && image.currentSrc) {
      report(image.naturalWidth ? "ready" : "error");
    }
  }
  return (
    <picture>
      {props.srcSet && <source sizes={props.sizes} data-srcset={props.srcSet} suppressHydrationWarning />}
      <img
        ref={active ? attachCover : undefined}
        className="redesign-home-product-media"
        alt={alt}
        data-src={props.src}
        data-media-status={status}
        suppressHydrationWarning
        onLoad={() => report("ready")}
        onError={() => report("error")}
      />
    </picture>
  );
}

const SHOWCASE_COPY = {
  zh: {
    eyebrow: "热门AI推荐",
    heading: "勇于跨出这一步，你就离成功更近一步。",
    previous: "上一个推荐",
    next: "下一个推荐",
    loading: "正在加载推荐内容…",
    error: "推荐内容暂时无法加载。",
    retry: "重新加载",
    detail: "查看产品",
    chooseProduct: "选择推荐内容",
    showProduct: (number: number) => `显示第 ${number} 个推荐`,
  },
  en: {
    eyebrow: "Popular AI picks",
    heading: "Take one step forward, and you're closer to success.",
    previous: "Previous Recommendation",
    next: "Next Recommendation",
    loading: "Loading featured content…",
    error: "This featured content could not be loaded.",
    retry: "Retry",
    detail: "View product",
    chooseProduct: "Choose a recommendation",
    showProduct: (number: number) => `Show recommendation ${number}`,
  },
} satisfies Record<
  RedesignLocale,
  {
    eyebrow: string;
    heading: string;
    previous: string;
    next: string;
    loading: string;
    error: string;
    retry: string;
    detail: string;
    chooseProduct: string;
    showProduct: (number: number) => string;
  }
>;

export function EnheRedesignProductShowcase({
  locale,
  products = DEFAULT_HOME_PRODUCTS,
}: {
  locale: RedesignLocale;
  products?: readonly HomeProductShowcaseItem[];
}) {
  const [index, setIndex] = useState(HOME_PRODUCT_DEFAULT_INDEX);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const isAutoRotating = products.length > 1 && inView && pageVisible && !prefersReducedMotion && !hovered && !focused;
  const [mediaState, setMediaState] =
    useState<ProductMediaState>(() => Object.fromEntries(products.map(({ id }) => [id, "loading"])));
  const indexRef = useRef(HOME_PRODUCT_DEFAULT_INDEX);
  const copy = SHOWCASE_COPY[locale];
  const currentIndex = index < products.length ? index : 0;
  const product = products[currentIndex];
  const panelId = `redesign-home-product-panel-${locale}`;
  const currentDisplayName = getLocalizedShowcaseProductName(product, locale);

  const attachStage = useCallback((stage: HTMLDivElement | null) => {
    stageRef.current = stage;
    if (!stage) return;
    // The early handler only changes attributes. Adopt its live selection
    // before painting, then keep just that keyed panel and its loaded media.
    const selected = stage.querySelector<HTMLElement>('[data-product-current="true"]');
    if (selected?.dataset.productIndex) {
      const selectedIndex = Number(selected.dataset.productIndex);
      indexRef.current = selectedIndex;
      setIndex(selectedIndex);
    }
    setFocused(stage.contains(document.activeElement));
    setHovered(window.matchMedia("(hover: hover)").matches && stage.matches(":hover"));
    document.dispatchEvent(new Event("enhe:showcase-ready"));
    setReady(true);
  }, []);

  const attachVideo = useCallback((video: HTMLVideoElement | null) => {
    if (!video) return;
    const panel = video.closest<HTMLElement>("[data-product-id]");
    if (!panel?.dataset.productId || panel.hidden) return;
    const id = panel.dataset.productId;
    // A video selected before hydration may already be playing or have failed.
    if (!video.getAttribute("src") && video.dataset.src) video.src = video.dataset.src;
    if (video.error || video.readyState >= 3) {
      const status = video.error ? "error" : "ready";
      setMediaState((current) => updateProductMediaState(current, id, status));
    }
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const updateReducedMotion = () =>
      setPrefersReducedMotion(mediaQuery.matches);

    updateReducedMotion();
    if (!mediaQuery.addEventListener) {
      mediaQuery.addListener(updateReducedMotion);
      return () => mediaQuery.removeListener(updateReducedMotion);
    }
    mediaQuery.addEventListener("change", updateReducedMotion);

    return () => mediaQuery.removeEventListener("change", updateReducedMotion);
  }, []);

  useEffect(() => {
    if (index >= products.length) {
      indexRef.current = 0;
      setIndex(0);
    }
  }, [index, products.length]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = typeof window.IntersectionObserver === "function" ? new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      setInView(entry.isIntersecting && entry.intersectionRatio >= 0.15);
    }, { threshold: [0, 0.15] }) : null;
    observer?.observe(stage);
    const updateVisibility = () => setPageVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  const selectProduct = useCallback((targetIndex: number) => {
    if (targetIndex === indexRef.current || targetIndex < 0 || targetIndex >= products.length || products.length <= 1) return;
    // Only the current panel stays mounted. A return visit starts a new request.
    setAttempt(0);
    setMediaState(current => updateProductMediaState(current, products[targetIndex].id, "loading"));
    indexRef.current = targetIndex;
    setIndex(targetIndex);
  }, [products]);

  const move = useCallback((delta: -1 | 1) => {
    selectProduct(getWrappedProductIndex(indexRef.current, delta, products.length));
  }, [products.length, selectProduct]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLAnchorElement) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
  };

  useEffect(() => {
    if (!isAutoRotating) return;
    // A fresh reading interval follows every manual change or pause.
    const timer = window.setTimeout(() => move(1), PRODUCT_AUTO_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [isAutoRotating, index, move]);

  // Only time visible media. A slow response can still finish on its own.
  const status = mediaState[product.id];
  useEffect(() => {
    if (!ready || !pageVisible || status !== "loading") return;
    if (!inView && (typeof window.IntersectionObserver === "function" || !stageRef.current?.offsetWidth)) return;
    const timer = window.setTimeout(() => {
      setMediaState(current => current[product.id] === "loading"
        ? updateProductMediaState(current, product.id, "slow")
        : current);
    }, MEDIA_RETRY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ready, inView, pageVisible, status, product.id]);

  const renderProduct = (product: HomeProductShowcaseItem, productIndex: number) => {
    const active = productIndex === currentIndex;
    const mediaStatus = mediaState[product.id];
    const source = resolveHomeShowcaseMediaSrc(product.mediaSrc);
    // An explicit retry can use the original cover even while the resized request hangs.
    const unoptimized = attempt > 0 || !DEFAULT_HOME_PRODUCTS.some((item) => item.mediaSrc === product.mediaSrc);
    const pathname = new URL(
      product.detailHref[locale],
      "https://www.enhe-tech.com.cn",
    ).pathname;
    const segments = pathname.split("/").filter(Boolean);
    const productSlug = segments[segments.length - 1];
    const displayName = getLocalizedShowcaseProductName(product, locale);
    const displayAlt = productSlug && getApprovedLocalizedToolName(productSlug, locale)
      ? displayName
      : product.alt[locale];

    return (
      <div
        key={product.id}
        hidden={!active}
        suppressHydrationWarning
        className={`${styles.layer} ${styles.current}`}
        data-product-layer
        data-product-id={product.id}
        data-product-index={productIndex}
        data-product-current={active}
        aria-current={active}
      >
          <div className="redesign-home-product-media-frame">
            <div className="redesign-home-product-media-inner" key={attempt}>
              {(mediaStatus === "error" || mediaStatus === "slow") && (
                <p className="redesign-home-product-media-fallback" role="status">
                  <span>{mediaStatus === "error" ? copy.error : copy.loading}</span>{" "}
                  <button type="button" onClick={() => {
                    setMediaState(current => updateProductMediaState(current, product.id, "loading"));
                    setAttempt(current => current + 1);
                    stageRef.current?.focus({ preventScroll: true });
                  }}>{copy.retry}</button>
                </p>
              )}
              {mediaStatus !== "error" && (
                <>
                  {ready && mediaStatus === "loading" && (
                    <p
                      className="redesign-home-product-media-fallback"
                      role="status"
                      aria-live="polite"
                    >
                      {copy.loading}
                    </p>
                  )}
                  {product.mediaType === "video" ? (
                    <video
                      ref={attachVideo}
                      className="redesign-home-product-media"
                      data-media-status={mediaStatus}
                      suppressHydrationWarning
                      data-src={source}
                      src={productIndex === HOME_PRODUCT_DEFAULT_INDEX ? source : undefined}
                      aria-label={displayAlt}
                      autoPlay={active}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onCanPlay={() =>
                        setMediaState((current) => updateProductMediaState(current, product.id, "ready"))
                      }
                      onError={() =>
                        setMediaState((current) => updateProductMediaState(current, product.id, "error"))
                      }
                    />
                  ) : productIndex !== HOME_PRODUCT_DEFAULT_INDEX ? (
                    <DeferredCover
                      src={source}
                      alt={displayAlt}
                      unoptimized={unoptimized}
                      active={active}
                      status={mediaStatus}
                      report={(status) => setMediaState((current) => updateProductMediaState(current, product.id, status))}
                    />
                  ) : (
                    <Image
                      className="redesign-home-product-media"
                      data-media-status={mediaStatus}
                      src={source}
                      alt={displayAlt}
                      fill
                      sizes={COVER_SIZES}
                      loading="lazy"
                      unoptimized={unoptimized}
                      onLoad={() =>
                        setMediaState((current) => updateProductMediaState(current, product.id, "ready"))
                      }
                      onError={() =>
                        setMediaState((current) => updateProductMediaState(current, product.id, "error"))
                      }
                    />
                  )}
                </>
              )}
          </div>
        </div>

        <div className="redesign-home-product-detail">
          <h3>{displayName}</h3>
          <p>{product.description[locale]}</p>
          <a
            className="redesign-home-product-detail-link"
            href={product.detailHref[locale]}
            data-analytics-event="home_entry_click"
            data-analytics-meta-surface="product_showcase"
            data-analytics-meta-target={product.id}
          >
            {copy.detail}
            <EnheIconfontIcon
              icon="arrow-right"
              className="redesign-home-product-link-triangle"
            />
          </a>
        </div>
      </div>
    );
  };

  return (
    <section
      className="redesign-home redesign-home-products"
      data-locale={locale}
      suppressHydrationWarning
      data-auto-rotating={isAutoRotating ? "true" : "false"}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      aria-labelledby={`redesign-home-products-title-${locale}`}
    >
      <div className="redesign-home-products-inner">
        <div className="redesign-home-products-heading">
          <p className="redesign-home-products-eyebrow redesign-bold-copy">{copy.eyebrow}</p>
          <h2 id={`redesign-home-products-title-${locale}`}>
            {copy.heading}
          </h2>
        </div>

        <div
          ref={attachStage}
          data-ready={ready || undefined}
          className="redesign-home-product-stage"
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          role="region"
          aria-label={
            locale === "zh"
              ? "产品展示，可使用左右方向键切换"
              : "Product showcase, use left and right arrow keys to switch"
          }
        >
          <span className="home-mini-orbit" aria-hidden="true"><span /></span>
          <div
            id={panelId}
            className={`redesign-home-product-content ${styles.viewport}`}
            suppressHydrationWarning
            aria-live={ready ? undefined : "polite"}
          >
            {products.map((item, i) => !ready || i === currentIndex ? renderProduct(item, i) : null)}
          </div>
          <div className="redesign-home-product-controls">
            <button
              type="button"
              className="redesign-home-product-control"
              data-step="-1"
              disabled={products.length <= 1}
              onClick={() => move(-1)}
              aria-label={copy.previous}
              aria-controls={panelId}
            >
              <EnheIconfontIcon
                icon="arrow-left-bold"
                className="redesign-home-product-triangle"
              />
            </button>
            <button
              type="button"
              className="redesign-home-product-control"
              data-step="1"
              disabled={products.length <= 1}
              onClick={() => move(1)}
              aria-label={copy.next}
              aria-controls={panelId}
            >
              <EnheIconfontIcon
                icon="arrow-right-bold"
                className="redesign-home-product-triangle"
              />
            </button>
            <nav className="redesign-home-product-indicators" aria-label={copy.chooseProduct}>
              {products.map((item, itemIndex) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={copy.showProduct(itemIndex + 1)}
                  suppressHydrationWarning
                  aria-current={itemIndex === currentIndex}
                  aria-controls={panelId}
                  onClick={() => selectProduct(itemIndex)}
                />
              ))}
            </nav>
          </div>
          <span className="sr-only" hidden={!ready} aria-live={isAutoRotating ? "off" : "polite"} aria-atomic="true">
            {currentDisplayName}
          </span>
        </div>

        <noscript>
          <ol>
            {products.map((fallbackProduct) => (
              <li key={fallbackProduct.id} data-product-id={fallbackProduct.id}>
                <h3>{fallbackProduct.name[locale]}</h3>
                <p>{fallbackProduct.description[locale]}</p>
                <a href={fallbackProduct.detailHref[locale]}>{copy.detail}</a>
              </li>
            ))}
          </ol>
        </noscript>
      </div>
    </section>
  );
}

function getLocalizedShowcaseProductName(
  product: HomeProductShowcaseItem,
  locale: RedesignLocale,
) {
  const pathname = new URL(
    product.detailHref[locale],
    "https://www.enhe-tech.com.cn",
  ).pathname;
  const segments = pathname.split("/").filter(Boolean);
  const productSlug = segments[segments.length - 1];

  return productSlug
    ? getApprovedLocalizedToolName(productSlug, locale) ?? product.name[locale]
    : product.name[locale];
}
