import { HomeOrbitBackdrop } from "./HomeOrbitBackdrop";
import { HOME_COPY } from "@/lib/redesign/home/home-copy";
import type { RedesignLocale } from "@/components/redesign/types";
import Image, { getImageProps } from "next/image";
import cityTexture from "../../../../public/redesign/home/blue-energy-city.webp";
import MaskedHeading from "@/components/MaskedHeading";
import StarBorder from "@/components/StarBorder";
import { ArrowRight } from "lucide-react";

const mobileHeroMedia = "(max-width: 767px)";
const mobileHeroSrcSet = "/images/home/mobile-hero-background-540.webp 540w, /images/home/mobile-hero-background-1086.webp 1086w";
const desktopHeroSrc = typeof cityTexture === "string" ? cityTexture : cityTexture.src;
// Match MaskedHeading's responsive image exactly so both lines reuse one desktop-only preload.
const { props: desktopHero } = getImageProps({ src: desktopHeroSrc, alt: "", fill: true, sizes: "100vw" });

export function EnheRedesignHero({ locale }: { locale: RedesignLocale }) {
  const copy = HOME_COPY[locale];
  const titleBreak = copy.h1.indexOf(" ");
  const titleLines = locale === "zh" && titleBreak >= 0
    ? [copy.h1.slice(0, titleBreak), copy.h1.slice(titleBreak + 1)]
    : copy.h1.split(/(?<=\.) /);
  const mobileCards = locale === "zh" ? [
    { href: copy.cta.href, title: "探索工具", description: "找到适合当前任务的 AI 工具", iconSrc: "/images/home/mobile-quick-tools.webp" },
    { href: copy.forumCta.href, title: "进入社区", description: "分享经验，与创作者交流", iconSrc: "/images/home/mobile-quick-community.webp" },
    { href: "/ai-news", title: "跟进资讯", description: "了解 AI 产品与行业动态", iconSrc: "/images/home/mobile-quick-news.webp" },
  ] : [
    { href: copy.cta.href, title: "Build with AI", description: "Find tools for your next task.", iconSrc: "/images/home/mobile-quick-tools.webp" },
    { href: copy.forumCta.href, title: "Grow together", description: "Share ideas with the community.", iconSrc: "/images/home/mobile-quick-community.webp" },
    { href: "/en/ai-news", title: "Stay informed", description: "Follow AI products and industry updates.", iconSrc: "/images/home/mobile-quick-news.webp" },
  ];

  return (
    <section className="redesign-home redesign-home-hero" data-locale={locale} aria-labelledby={`redesign-home-title-${locale}`}>
      <link rel="preload" as="image" type="image/webp" media={mobileHeroMedia} imageSrcSet={mobileHeroSrcSet} imageSizes="100vw" fetchPriority="high" />
      <link rel="preload" as="image" media="(min-width: 768px)" href={desktopHero.src} imageSrcSet={desktopHero.srcSet} imageSizes={desktopHero.sizes} fetchPriority="high" />
      <link rel="preload" as="image" type="image/webp" media="(min-width: 768px) and (prefers-color-scheme: light)" href="/redesign/home/ai-orbit/star.webp" />
      <HomeOrbitBackdrop />
      <div className="redesign-home-hero-inner">
        <picture className="redesign-home-mobile-artwork">
          <source type="image/webp" media={mobileHeroMedia} srcSet={mobileHeroSrcSet} sizes="100vw" />
          <source media={mobileHeroMedia} srcSet="/images/home/mobile-hero-background.png" />
          <img
            src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
            alt=""
            width={1086}
            height={1448}
            fetchPriority="high"
          />
        </picture>
        <h1 id={`redesign-home-title-${locale}`} aria-label={copy.h1}>
          {titleLines.map((line, index) => (
            <MaskedHeading
              key={`${index}-${line}`}
              tag="span"
              className="redesign-home-animated-line"
              style={{ fontFamily: '"Microsoft YaHei", Arial, sans-serif' }}
              text={line}
              src={desktopHeroSrc}
              initialFallback={false}
              fillScale={1.25}
              parallax={26}
              drift={18}
              brightness={1}
              saturation={1}
              grayscale={false}
              reveal="rise"
              trigger="view"
              duration={1.1}
              stagger={0.09}
              align="center"
              weight={800}
              tracking={-0.03}
              lineHeight={1.06}
              textScale={locale === "zh" ? 0.105 : 0.065}
            />
          ))}
          <span className="redesign-home-mobile-title" aria-hidden="true">
            {titleLines.map((line, index) => <span key={`mobile-${index}`}>{line}</span>)}
          </span>
        </h1>
        <p className="redesign-home-subtitle">
          {copy.brandDefinition && <span className="redesign-brand-definition">{copy.brandDefinition}</span>}
          {copy.subtitle}
        </p>
        <div className="redesign-home-cta-row">
          {[copy.cta, copy.forumCta, copy.groupChatCta].map((cta) => (
            <StarBorder
              key={cta.href}
              as="a"
              className="redesign-home-cta"
              href={cta.href}
              data-analytics-event="home_entry_click"
              data-analytics-meta-surface="hero"
              data-analytics-meta-target={cta === copy.cta ? "tools" : cta === copy.forumCta ? "forum" : "group-chat"}
              color="#ffffff"
              trailColor="#ffffff"
              textColor="#ffffff"
              duration={4}
              direction="clockwise"
              stars={1}
              trailLength={0.3}
              thickness={1}
              radius={12}
              glow={0.6}
              hover="lap"
              sparkle={false}
              clickPulse
              theme="dark"
            >
              {cta.label}
            </StarBorder>
          ))}
        </div>
      </div>
      <nav className="redesign-home-mobile-cards" aria-label={locale === "en" ? "Explore ENHE AI" : "探索 ENHE AI"}>
        {mobileCards.map(({ href, title, description, iconSrc }) => <a className="redesign-home-mobile-card" key={href} href={href}>
          <span className="redesign-home-mobile-card-icon"><Image src={iconSrc} alt="" aria-hidden="true" width={58} height={58} sizes="58px" /></span>
          <span className="redesign-home-mobile-card-copy"><strong>{title}</strong><span>{description}</span></span>
          <ArrowRight aria-hidden="true" className="redesign-home-mobile-card-arrow" size={21} />
        </a>)}
      </nav>
    </section>
  );
}
