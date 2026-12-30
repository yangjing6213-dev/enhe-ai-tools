import * as React from "react";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EnheBrandLockup } from "@/components/redesign/enhe-brand-lockup";
import { EnheRedesignHero } from "./EnheRedesignHero";

Object.assign(globalThis, { React });

const refreshStyles = readFileSync(join(process.cwd(), "src/styles/redesign/site-refresh.css"), "utf8");

describe("mobile homepage reference", () => {
  it("uses the supplied horizontal logo on mobile and a three-card route set using site content", () => {
    const logo = renderToStaticMarkup(<EnheBrandLockup href="/" label="ENHE AI 首页" />);
    const hero = renderToStaticMarkup(<EnheRedesignHero locale="zh" />);

    expect(logo).toContain("/images/brand/enhe-ai-horizontal-color.webp");
    expect(hero).toContain("redesign-home-mobile-title");
    expect(hero).not.toContain("redesign-home-mobile-mascot");
    expect(hero.match(/class="redesign-home-mobile-card"/g)).toHaveLength(3);
    expect(hero).toContain("探索工具");
    expect(hero).toContain("进入社区");
    expect(hero).toContain("跟进资讯");
  });

  it("discovers responsive WebP artwork early on mobile", () => {
    for (const locale of ["zh", "en"] as const) {
      const hero = renderToStaticMarkup(<EnheRedesignHero locale={locale} />);
      expect(hero).toContain('rel="preload" as="image"');
      expect(hero).toContain('media="(max-width: 767px)"');
      expect(hero).toContain('class="redesign-home-mobile-artwork"');
      expect(hero).toContain('/images/home/mobile-hero-background-540.webp 540w');
      expect(hero).toContain('/images/home/mobile-hero-background-1086.webp 1086w');
    }
    expect(refreshStyles).not.toContain("mobile-hero-background.png");
    for (const width of [540, 1086]) {
      expect(statSync(join(process.cwd(), "public/images/home", `mobile-hero-background-${width}.webp`)).size).toBeLessThan(350_000);
    }
  });

  it("sets the dark brand header, blue mobile hero, yellow action, and white stacked cards", () => {
    expect(refreshStyles).toMatch(/@media\s*\(max-width:\s*767px\)[\s\S]*?\.redesign-header\[data-home="true"\][\s\S]*?background:\s*#(?:071|081|0b1|0c1)/i);
    expect(refreshStyles).toContain(".redesign-home-mobile-cards");
    expect(refreshStyles).toContain("#ffd60a");
  });
});
