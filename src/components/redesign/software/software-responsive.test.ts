import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const srcRoot = join(process.cwd(), "src");

function readCandidate(relativePath: string) {
  const path = join(srcRoot, relativePath);
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

describe("AI tools candidate responsive browsing", () => {
  it("keeps the desktop grid, shows full bilingual titles, and preserves the mobile rail", () => {
    const css = readCandidate("styles/redesign/software.css");

    expect(css).toMatch(/\.redesign-software\s*\{[^}]*background-color:\s*var\(--enhe-page-bg\)/);
    expect(css).toMatch(/\.redesign-software-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    expect(css).toMatch(/@media\s*\(max-width:\s*768px\)[\s\S]*\.redesign-software-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(css).not.toContain(":nth-child(");
    expect(css).toContain(".redesign-software-card-identity");
    expect(css).toMatch(/\.redesign-software-card-identity\s*\{[^}]*min-height:\s*0/);
    expect(css).toMatch(/\.redesign-software-card-secondary\s*\{[^}]*overflow:\s*visible/);
    expect(css).not.toMatch(/\.redesign-software-card-secondary\s*\{[^}]*-webkit-line-clamp/);
    expect(css).toMatch(/\.redesign-software-card-badges\s*\{[^}]*justify-content:\s*space-between;/);
    expect(css).toMatch(/\.redesign-software-card-full-link\s*\{[^}]*display:\s*flex;/);
    expect(css).toMatch(/width\s*<\s*768px/);
    expect(css).not.toMatch(/max-width:\s*767px/);
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("scroll-snap-type: x mandatory");
    expect(css).toContain("scroll-snap-align: start");
    expect(css).toContain("gap: 18px");
    expect(css).toContain("grid-template-columns: 1fr");
    expect(css).toContain("scroll-padding-inline");
    expect(css).toContain("min-width: 0");
    expect(css).toContain("--redesign-software-mobile-page-padding: 20px");
    expect(css).toContain("padding-inline: var(--redesign-software-mobile-page-padding)");
  });

  it("does not impose a fixed card height", () => {
    const css = readCandidate("styles/redesign/software.css");
    const catalog = readCandidate("components/redesign/software/EnheRedesignSoftwareCatalog.tsx");

    expect(css).toContain("padding: 144px 24px 120px");
    expect(css).toContain("font-size: clamp(0.9rem, 2vw, 1.5rem)");
    expect(css).toContain("min-height: 0;");
    expect(css).not.toMatch(/\.redesign-software-card\s*\{[^}]*min-height:\s*600px/);
    expect(css).not.toMatch(/\.redesign-software-card\s*\{[^}]*height:\s*600px/);
    expect(css).toContain("font-weight: 900;");
    expect(catalog).not.toContain("按公开发布时间展示最新上架的工具入口。");
    expect(catalog).not.toContain("通过已跟踪的编辑推荐字段筛选公开产品。");
  });

  it("keeps AI Skill cards at one measured height and omits inline download metrics", () => {
    const page = readCandidate("app/ai-skills/page-shell.tsx");
    const card = readCandidate("components/redesign/software/EnheRedesignSoftwareCard.tsx");
    const layout = readCandidate("components/redesign/software/EnheRedesignSoftwareLayout.tsx");

    expect(page).toContain("EnheRedesignSoftwareLayout");
    expect(page).toContain("<EnheRedesignSoftwareLayout");
    expect(card).toMatch(/getVisibleToolMetrics\(product\)\.filter/);
    expect(card).toContain('product.type !== "ai_skill"');
    expect(card).toContain('metric.type !== "download"');
    expect(layout).toContain("--redesign-software-card-height");
  });

  it("keeps primary and secondary catalogue controls at the locked 48px height", () => {
    const css = readCandidate("styles/redesign/software.css");

    expect(css).toMatch(
      /\.redesign-software-category-trigger,\s*\.redesign-software-load-more-button,\s*\.redesign-software-next-link\s*\{\s*min-height:\s*48px;/,
    );
    expect(css).toMatch(
      /\.redesign-software-category-button\s*\{[\s\S]*?min-height:\s*44px;/,
    );
  });

  it("keeps category dropdown behavior without a decorative arrow glyph", () => {
    const selector = readCandidate("components/redesign/software/EnheRedesignSoftwareCategorySelector.tsx");

    expect(selector).toContain("aria-expanded={open}");
    expect(selector).not.toContain("▾");
  });

  it("uses the shared 48px button token for the primary card action", () => {
    const css = readCandidate("styles/redesign/software.css");

    expect(css).toMatch(
      /\.redesign-software-card-link\[data-support-exclusion\]\s*\{[^}]*min-height:\s*var\(--enhe-button-h,\s*48px\);/,
    );
  });

  it("wraps long card titles at arbitrary word boundaries", () => {
    const css = readCandidate("styles/redesign/software.css");
    const titleBlock = css.match(
      /\.redesign-software-card-body h3\s*\{([^}]*)\}/,
    )?.[1] ?? "";

    expect(titleBlock).toMatch(/overflow-wrap:\s*anywhere;/);
  });

  it("contains the mobile category sheet within the viewport box", () => {
    const css = readCandidate("styles/redesign/software.css");
    const mobilePanelBlock = css.match(
      /@media\s*\(width\s*<\s*768px\)[\s\S]*?\.redesign-software-category-panel\s*\{([^}]*)\}/,
    )?.[1] ?? "";

    expect(mobilePanelBlock).toMatch(/box-sizing:\s*border-box;/);
    expect(mobilePanelBlock).toMatch(/max-width:\s*100vw;/);
  });

  it("keeps catalogue controls on the locked focus ring and dark guard", () => {
    const css = readCandidate("styles/redesign/software.css");
    const focusBlock = css.match(
      /\.redesign-software-category-trigger:focus-visible,[\s\S]*?\.redesign-software-rail:focus-visible\s*\{([^}]*)\}/,
    )?.[1] ?? "";

    expect(focusBlock).toMatch(/outline:\s*3px solid var\(--enhe-focus,\s*#ffd60a\);/);
    expect(focusBlock).toMatch(/outline-offset:\s*4px;/);
    expect(focusBlock).toMatch(/box-shadow:\s*0 0 0 3px var\(--enhe-text,\s*#080808\);/);
  });

  it("removes the category cross while preserving dismissal and category focus", () => {
    const selector = readCandidate("components/redesign/software/EnheRedesignSoftwareCategorySelector.tsx");
    expect(selector).not.toContain('data-category-close="true"');
    expect(selector).toContain('event.key === "Escape"');
    expect(selector).toContain('document.addEventListener("pointerdown", handlePointerDown)');
    expect(selector).toContain('const FOCUSABLE_CATEGORY_CONTROLS = ".redesign-software-category-button"');
  });

  it("uses the rail only for new releases and featured products", () => {
    const catalog = readCandidate("components/redesign/software/EnheRedesignSoftwareCatalog.tsx");

    expect(catalog).toContain("EnheRedesignSoftwareRail");
    expect(catalog).toContain('rail="new"');
    expect(catalog).toContain('rail="featured"');
    expect(catalog).not.toContain('rail="all"');
  });

  it("keeps the rail keyboard-focusable without timers or automatic motion", () => {
    const rail = readCandidate("components/redesign/software/EnheRedesignSoftwareRail.tsx");

    expect(rail).toContain('"use client"');
    expect(rail).toContain("tabIndex={0}");
    expect(rail).toContain('role="region"');
    expect(rail).toContain("aria-label");
    expect(rail).toContain("ArrowLeft");
    expect(rail).toContain("ArrowRight");
    expect(rail).toContain("scrollBy");
    expect(rail).not.toContain("setInterval");
    expect(rail).not.toContain("setTimeout");
    expect(rail).not.toContain("requestAnimationFrame");
  });

  it("does not hide or disable the intended rail overflow at document level", () => {
    const css = readCandidate("styles/redesign/software.css");

    expect(css).not.toMatch(/overflow-x:\s*hidden/);
  });

  it("keeps only the original safety review badge and likes borderless beside downloads", () => {
    const css = readCandidate("styles/redesign/software.css");
    const card = readCandidate("components/redesign/software/EnheRedesignSoftwareCard.tsx");
    const actions = readCandidate("components/card-like-action.tsx");
    const actionCss = readCandidate("components/card-like-action.css");

    expect(css).toContain(".redesign-software-card-trust-list");
    expect(css).toContain(".redesign-software-card-trust {");
    expect(card).toContain('downloadCount={product.downloadCount}');
    expect(card).toContain('"通过人工和AI安全验证"');
    expect(card).toContain('"Passed human and AI safety checks"');
    expect(card).toContain("Boolean(product.securityReviewedAt)");
    expect(card).not.toContain("本站人工检查记录");
    expect(card).not.toContain('"安全审核通过"');
    expect(card).toContain("data-trust-safety");
    expect(card).not.toContain("data-trust-price");
    expect(card).not.toContain("data-trust-refund");
    expect(css).toContain("border-radius: 12px;");
    expect(css).toContain("background: color-mix(in srgb, #00a875 5%, var(--enhe-page-bg));");
    expect(card).not.toContain("reviewDate");
    expect(card).not.toContain("管理员人工确认");
    expect(actions).toContain('className="card-download-count"');
    expect(actionCss).toContain(".redesign-software-card .card-like-action .pulse-heart__pill { background: transparent; box-shadow: none; }");
  });

  it("keeps the mobile sheet viewport-anchored outside transformed fade animation", () => {
    const css = readCandidate("styles/redesign/software.css");

    expect(css).toContain(
      ".enhe-redesign-production > .fade-in:has(.redesign-software)",
    );
    expect(css).toContain("animation-name: redesign-software-fade-in");
    expect(css).toMatch(
      /@keyframes redesign-software-fade-in\s*{[\s\S]*?opacity:\s*0[\s\S]*?opacity:\s*1[\s\S]*?}/,
    );
  });
});
