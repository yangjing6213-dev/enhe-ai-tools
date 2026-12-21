import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "src");

function readCandidate(relativePath: string) {
  const path = join(root, relativePath);
  return existsSync(path) ? readFileSync(path, "utf8").replace(/\r\n/g, "\n") : "";
}

describe("ENHE redesign public shell candidate", () => {
  it("defines the approved independent visual tokens without forbidden effects", () => {
    const tokens = readCandidate("styles/redesign/tokens.css");

    expect(tokens).toContain("--enhe-page-bg: var(--background, #ffffff)");
    expect(tokens).toContain("--enhe-text: var(--foreground, #000000)");
    expect(tokens).toContain("--enhe-action: var(--primary, #0462C2)");
    expect(tokens).toContain("--enhe-footer: #0D3A6D");
    expect(tokens).toContain("--enhe-focus: var(--ring, #0462C2)");
    expect(tokens).toContain("--enhe-motion-fast: 170ms");
    expect(tokens).toContain("--enhe-z-focus: 60");
    expect(tokens).not.toMatch(/gradient|glow|glass|glitch|neon/i);
  });

  it("keeps blue state labels readable with white text", () => {
    const shell = readCandidate("styles/redesign/shell.css");
    const labelRule = shell.match(/\.redesign-preview-state-label\s*\{([^}]*)\}/)?.[1] ?? "";

    expect(labelRule).toContain("background: var(--enhe-yellow)");
    expect(labelRule).toContain("color: #fff");
  });

  it("keeps the approved desktop navigation order and explicit account boundary", () => {
    const header = readCandidate("components/redesign/enhe-redesign-header.tsx");
    const navigation = readCandidate("components/redesign/navigation.ts");
    const desktopNavStart = header.indexOf('<NavigationMenu\n          className="redesign-desktop-nav"');
    const desktopNav = header.slice(desktopNavStart, header.indexOf("</NavigationMenu>", desktopNavStart));

    const expectedOrder = [
      "首页",
      "AI工具",
      "AI模型",
      "AI社区",
      "AI资源",
      "AI Skills",
      "AI 工作流",
      "AI应用场景",
      "AI资讯",
      "支持",
      "24/7在线支持",
      "联系我们",
    ];
    let lastIndex = -1;
    for (const label of expectedOrder) {
      const nextIndex = navigation.indexOf(label);
      expect(nextIndex, `missing or out-of-order label: ${label}`).toBeGreaterThan(lastIndex);
      lastIndex = nextIndex;
    }

    expect(header).toContain('languageAriaLabel = "中文 / EN"');
    expect(desktopNav.indexOf("account.loginLabel")).toBeLessThan(desktopNav.indexOf("EnheRedesignLanguageSwitch"));
    expect(desktopNav).not.toContain("ThemeToggle");
    expect(header).toContain("account.isAdmin");
    expect(header).toContain("adminHref");
    expect(header).toContain("account.isAdmin ?");
    expect(header).not.toContain("getCurrentLocale");
    expect(header).not.toContain("prisma");
    expect(header).not.toContain("File.fileUrl");
    expect(header).not.toContain("File.filePath");
  });

  it("uses explicit typed locale hrefs for the language switch", () => {
    const languageSwitch = readCandidate("components/redesign/enhe-redesign-language-switch.tsx");

    expect(languageSwitch).toContain("RedesignLanguageHrefs");
    expect(languageSwitch).toContain("useState(localeHrefs)");
    expect(languageSwitch).toContain("hrefs={currentHrefs}");
    const toggle = readCandidate("components/language-toggle.tsx");
    expect(toggle).toContain("const href = hrefs[next]");
    expect(toggle).toContain("if (!explicitLocale) return href");
    expect(toggle).toContain('href={link("zh")}');
    expect(toggle).toContain('href={link("en")}');
    expect(languageSwitch).toContain("CustomEvent<RedesignLanguageHrefs>");
    expect(toggle).toContain("中文");
    expect(toggle).toContain("EN");
    expect(toggle).toContain("SquishSwitch");
    expect(languageSwitch).not.toContain("window.location");
    expect(languageSwitch).not.toContain("pathname");
  });

  it("implements an accessible mobile drawer with focus and scroll lifecycle", () => {
    const menu = readCandidate("components/redesign/enhe-redesign-mobile-menu.tsx");

    expect(menu).toContain('aria-expanded={open}');
    expect(menu).toContain("aria-controls={menuId}");
    expect(menu).toContain("Escape");
    expect(menu).toContain("focus()");
    expect(menu).not.toContain("previouslyFocusedElement");
    expect(menu).toContain("mountedTrigger");
    expect(menu).toContain("overflow");
    expect(menu).toContain("close(getClickModality(event))");
    expect(menu).toContain("aria-label={triggerLabel}");
    const redundantCloseGuard = menu.indexOf("if (!openRef.current) return;");
    const closeIntentUpdate = menu.indexOf(
      "openRef.current = false;",
      redundantCloseGuard,
    );
    const animationFreeze = menu.indexOf(
      "freezeActiveAnimations();",
      redundantCloseGuard,
    );
    expect(redundantCloseGuard).toBeGreaterThan(-1);
    expect(closeIntentUpdate).toBeGreaterThan(redundantCloseGuard);
    expect(animationFreeze).toBeGreaterThan(closeIntentUpdate);
  });

  it("keeps the mobile menu trigger at the locked 48px touch target", () => {
    const shellStyles = readCandidate("styles/redesign/shell.css");

    expect(shellStyles).toMatch(
      /\.redesign-menu-trigger\s*\{[\s\S]*?width:\s*48px;[\s\S]*?height:\s*48px;/,
    );
  });

  it("marks the active route and keeps the mobile overlay non-interactive", () => {
    const header = readCandidate("components/redesign/enhe-redesign-header.tsx");
    const adapter = readCandidate("components/redesign/enhe-production-public-shell.tsx");
    const menu = readCandidate("components/redesign/enhe-redesign-mobile-menu.tsx");

    expect(adapter).toContain("currentPathname={pathname}");
    expect(header).toContain("currentPathname");
    expect(header).toContain('aria-current={isCurrentNavigationItem(currentPathname, item) ? "page" : undefined}');
    expect(menu).toContain("pathname");
    expect(menu).toContain('aria-current={isCurrentNavigationItem(pathname, item) ? "page" : undefined}');
    expect(menu).toMatch(/<div[\s\S]*?className="redesign-menu-overlay"/);
    expect(menu).not.toMatch(/<button\s+[^>]*className="redesign-menu-overlay"/);
  });

  it("gives the locale-aware brand home link a home-specific accessible name", () => {
    const lockup = readCandidate("components/redesign/enhe-brand-lockup.tsx");
    const header = readCandidate("components/redesign/enhe-redesign-header.tsx");

    expect(lockup).toContain("aria-label={label}");
    expect(header).toContain('label={locale === "en" ? "ENHE AI home" : "ENHE AI 首页"}');
    expect(header).not.toContain("label={brandLabel}");
  });

  it("keeps the footer as accessible expandable groups without shell duplication", () => {
    const footer = readCandidate("components/redesign/enhe-redesign-footer.tsx");

    for (const label of ["ENHE AI", "帮助与服务", "合规条款", "公司信息"]) {
      expect(footer).toContain(label);
    }
    expect(footer).toContain("footer-grid");
    expect(footer).toContain('<details className="footer-group">');
    expect(footer).not.toContain('<details className="footer-group" open>');
    expect(footer).not.toContain("backToTop");
    expect(footer).not.toContain('href="#top"');
    expect(footer).not.toContain("AI工具");
    expect(footer).not.toContain("中文 / EN");
    expect(footer).not.toContain("电话");
    expect(footer).not.toContain("地址");
    expect(footer).not.toContain("内部预览");
  });

  it("keeps the standalone preview as a valid root layout", () => {
    const layout = readCandidate("app/redesign-preview/shell/layout.tsx");

    expect(layout).toContain("<html lang=\"zh-CN\">");
    expect(layout).toContain("<body>");
  });

  it("provides complete typed Chinese and English footer copy without language leakage", () => {
    const footer = readCandidate("components/redesign/enhe-redesign-footer.tsx");
    const previewFiling = readCandidate("components/redesign/preview-filing.ts");
    const chineseCopy = footer.slice(footer.indexOf("zh: {"), footer.indexOf("en: {"));
    const englishCopy = footer.slice(footer.indexOf("en: {"));

    for (const label of [
      "帮助与服务",
      "常见问题与联系",
      "工具使用教程",
      "AI教程与课程",
      "浏览 AI 工具",
      "AI资讯",
      "合规条款",
      "用户协议",
      "隐私政策",
      "退款规则",
      "版权投诉",
      "未成年人保护",
      "公司信息",
      "品牌档案",
      "联系邮箱",
      "网站页脚",
    ]) {
      expect(chineseCopy).toContain(label);
    }

    for (const label of [
      "Help & Support",
      "FAQs & Contact",
      "Tool Guides",
      "AI Tutorials & Courses",
      "Browse AI Tools",
      "AI News",
      "Legal",
      "Terms of Use",
      "Privacy Policy",
      "Refund Policy",
      "Copyright Complaints",
      "Protection of Minors",
      "Company",
      "Brand Profile",
      "Contact Email",
      "Site footer",
    ]) {
      expect(englishCopy).toContain(label);
    }

    for (const label of ["帮助与服务", "合规条款", "公司信息", "用户协议", "隐私政策"]) {
      expect(englishCopy).not.toContain(label);
    }
    for (const label of ["Help & Support", "Legal", "Company", "Terms of Use", "Privacy Policy"]) {
      expect(chineseCopy).not.toContain(label);
    }
    expect(footer).not.toContain("ICP备案 · 公安备案");
    expect(footer).not.toContain("ICP filing · Public-security filing");
    expect(previewFiling).toContain("ICP备案");
    expect(previewFiling).toContain("Public-security filing");
  });

  it("keeps the preview header and footer on the same explicit locale specimen", () => {
    const page = readCandidate("app/redesign-preview/shell/page.tsx");
    const zhSection = page.slice(page.indexOf('<section id="zh"'), page.indexOf('<section id="en"'));
    const enSection = page.slice(page.indexOf('<section id="en"'));

    expect(zhSection).toContain('locale="zh"');
    expect(zhSection).toContain('<EnheRedesignFooter locale="zh" filing={REDESIGN_PREVIEW_FILING.zh} />');
    expect(enSection).toContain('locale="en"');
    expect(enSection).toContain('<EnheRedesignFooter locale="en" filing={REDESIGN_PREVIEW_FILING.en} />');
    expect(page).not.toContain('<EnheRedesignFooter\n        locale="zh"');
  });

  it("keeps footer links accessible and renders filing only when supplied", () => {
    const footer = readCandidate("components/redesign/enhe-redesign-footer.tsx");

    expect(footer).toContain('aria-label={copy.ariaLabel}');
    expect(footer).toContain("{link.label}");
    expect(footer).toContain("filingEntries.map");
    expect(footer).toContain("{entry.label}");
    expect(footer).not.toContain("language-switch");
    expect(footer).not.toContain("AI tools");
    expect(footer).not.toContain("AI Skill");
    expect(footer).not.toContain("AI news");
    expect(footer).not.toContain("AI trends");
  });

  it("exposes only the routable preview directory and keeps the old private folder absent", () => {
    const oldLayoutPath = join(root, "app/__redesign-preview/shell/layout.tsx");
    const newLayoutPath = join(root, "app/redesign-preview/shell/layout.tsx");
    const oldPagePath = join(root, "app/__redesign-preview/shell/page.tsx");
    const newPagePath = join(root, "app/redesign-preview/shell/page.tsx");

    expect(existsSync(oldLayoutPath)).toBe(false);
    expect(existsSync(oldPagePath)).toBe(false);
    expect(existsSync(newLayoutPath)).toBe(true);
    expect(existsSync(newPagePath)).toBe(true);
  });

  it("keeps the preview local-only, guarded, and fully excluded from indexing", () => {
    const layout = readCandidate("app/redesign-preview/shell/layout.tsx");
    const page = readCandidate("app/redesign-preview/shell/page.tsx");
    const sitemap = readCandidate("app/sitemap.ts");
    const navigation = readCandidate("components/redesign/navigation.ts");

    expect(layout).toContain("index: false");
    expect(layout).toContain("follow: false");
    expect(layout).toContain("noarchive: true");
    expect(layout).toContain("noimageindex: true");
    expect(page).toContain("notFound");
    expect(page).toContain('process.env.NODE_ENV === "production"');
    expect(page).toContain("EnheRedesignHeader");
    expect(page).toContain("EnheRedesignFooter");
    expect(sitemap).not.toContain("redesign-preview");
    expect(navigation).not.toContain("redesign-preview");
    expect(page).not.toMatch(/File\.file(?:Url|Path)|https?:\/\/|orders|payment|download/i);
    expect(page).not.toContain("secret");
    expect(page).not.toContain("git");
  });
});
