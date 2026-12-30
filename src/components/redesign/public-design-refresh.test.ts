import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_FEATURES } from "@/components/redesign/home/EnheRedesignFeatures";

function read(relativePath: string) {
  const path = join(process.cwd(), relativePath);
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

const globalStyles = read("src/app/globals.css").replace(/\r\n/g, "\n");
const tokens = read("src/styles/redesign/tokens.css");
const refreshStyles = read("src/styles/redesign/site-refresh.css");
const accountStyles = read("src/styles/redesign/account.css");
const home = read("src/components/redesign/home/EnheRedesignHome.tsx");
const featureCards = read("src/components/redesign/home/EnheRedesignFeatures.tsx");
const brandLockup = read("src/components/redesign/enhe-brand-lockup.tsx");
const authLayout = read("src/app/(auth)/layout.tsx");
const loginPage = read("src/app/(auth)/login/page-shell.tsx");
const registerPage = read("src/app/(auth)/register/page-shell.tsx");
const userPage = read("src/app/user/page-shell.tsx");
const footer = read("src/components/redesign/enhe-redesign-footer.tsx");
const trendPage = read("src/app/ai-trends/page-shell.tsx");
const productPage = read("src/app/tools/[slug]/page-shell.tsx");

describe("ENHE public visual refresh contract", () => {
  it("keeps the original headline asset and applies the approved language-specific UI fonts", () => {
    expect(globalStyles).toMatch(/@font-face\s*\{[\s\S]*?ENHERounded[\s\S]*?\.woff2[\s\S]*?font-display:\s*swap/);
    expect(globalStyles).toContain("--font-sans: 'OPPO Sans 4.0'");
    expect(tokens).toContain('--enhe-font-zh: "OPPO Sans 4.0"');
    expect(tokens).toContain('--enhe-font-en: "MiSans"');
  });

  it("adds four factual linked benefit cards below the home hero", () => {
    expect(home).toContain("<EnheRedesignFeatures locale={locale} />");
    expect(HOME_FEATURES).toHaveLength(4);
    expect(new Set(HOME_FEATURES.map((feature) => feature.href.zh)).size).toBe(4);
    expect(new Set(HOME_FEATURES.map((feature) => feature.href.en)).size).toBe(4);
    expect(featureCards).toContain('aria-label=');
  });

  it("uses a white, image-free hero, white cards, and a dark-blue footer", () => {
    expect(brandLockup).toContain("/images/brand/enhe-ai-horizontal-color.webp");
    expect(footer).toContain("/images/brand/enhe-ai-vertical-white.webp");
    expect(read("src/app/ai-news/page-shell.tsx")).toContain("/images/brand/enhe-ai-meeting-room.webp");
    expect(read("src/app/about/page-shell.tsx")).toContain("/images/brand/enhe-ai-storefront.webp");
    expect(read("src/components/forum/forum-ui.tsx")).toContain("/images/brand/enhe-ai-conference.webp");
    expect(read("src/styles/redesign/forum.css")).toContain("aspect-ratio: 1448 / 620");
    expect(refreshStyles).toMatch(/\.redesign-home-hero\s*\{[^}]*background-image:\s*none/);
    expect(refreshStyles).toMatch(/\.redesign-home-hero\s*\{[^}]*color:\s*var\(--enhe-text\)/);
    expect(tokens).toContain("--enhe-page-bg: var(--background, #ffffff)");
    expect(tokens).toContain("--enhe-surface-elevated: var(--popover, #ffffff)");
    expect(tokens).toContain("--enhe-action: var(--primary, #0462C2)");
    expect(refreshStyles).toContain(".redesign-footer");
    expect(tokens).toContain("--enhe-footer: #0D3A6D");
    expect(refreshStyles).toContain(".enhe-redesign-production :is(.glass, .evidence-card, .dossier-card, .surface-panel");
    expect(globalStyles).toContain("select {\n  color-scheme: inherit;");
    expect(refreshStyles).toContain("font-size: clamp(1.25rem, 3.5vw, 3.75rem);");
  });

  it("applies the new shell and light-blue visual rules to login, AI Trends, and product details", () => {
    expect(authLayout).toContain("EnheRedesignPublicHeader");
    expect(authLayout).toContain("EnheRedesignPublicFooter");
    expect(loginPage).toContain('className="login-submit-button mt-8 w-full text-base"');
    expect(registerPage).toContain('className="login-submit-button mt-8 w-full text-base"');
    expect(refreshStyles).toContain(".enhe-auth-page");
    expect(refreshStyles).toMatch(/\.enhe-redesign-production \.enhe-auth-page \.login-submit-button\s*\{[^}]*background:\s*var\(--enhe-action\)\s*!important/);
    expect(refreshStyles).toContain(".ai-trends-page");
    expect(trendPage).toContain('className="ai-trends-primary-action"');
    expect(trendPage).toContain('className="ai-trends-secondary-action"');
    expect(refreshStyles).toContain(".enhe-redesign-production .ai-trends-page .ai-trends-primary-action");
    expect(refreshStyles).toContain(".tool-detail-hero-stack");
    expect(trendPage).toContain('className="ai-trends-page"');
    expect(productPage).toContain("tool-detail-hero-stack");
  });

  it("keeps account identifiers flexible and fixes profile and footer presentation", () => {
    expect(registerPage).toContain('type="text"');
    expect(registerPage).toContain('placeholder={locale === "en" ? "Enter your account" : "请输入注册账号"}');
    expect(registerPage).toContain("字母和数字");
    expect(loginPage).toContain('type="text"');
    expect(userPage).toContain("resolveUserAvatarSrc(user.avatar)");
    expect(userPage).toContain("<UserAvatar");
    expect(refreshStyles).toMatch(/\.enhe-redesign-production \.enhe-auth-page::before\s*\{[^}]*display:\s*none/);
    expect(refreshStyles).toMatch(/\.enhe-redesign-production \.enhe-auth-page \.login-submit-button[\s\S]*?-webkit-text-fill-color:\s*#fff\s*!important/);
    expect(accountStyles).toMatch(/\.enhe-redesign-production \.user-center-page :is\(button\[data-variant="default"\][\s\S]*?-webkit-text-fill-color:\s*#fff\s*!important/);
    expect(accountStyles).toContain('button[data-variant="outline"]:not(:disabled)');
    expect(footer).toContain('<nav className="footer-social-links"');
    expect(refreshStyles).toMatch(/@media \(width >= 1280px\)[\s\S]*?\.redesign-footer \.footer-grid\s*\{[^}]*min-height:\s*192px/);
  });

  it("adds restrained hover, press, focus, and reduced-motion handling", () => {
    expect(refreshStyles).toContain(":hover");
    expect(refreshStyles).toContain(":active");
    expect(refreshStyles).toContain(":focus-visible");
    expect(refreshStyles).toContain("prefers-reduced-motion: reduce");
    expect(refreshStyles).toContain(".enhe-redesign-production .customer-support-launcher-label");
    expect(refreshStyles).toMatch(/\.enhe-redesign-production \.customer-support-launcher\s*\{[^}]*transition-property:\s*border-color\s*!important/);
    expect(refreshStyles).toContain(".enhe-redesign-production .enhe-contentless-page .enhe-contentless-action-primary");
    expect(refreshStyles).toContain(".enhe-redesign-production :is(button:not(:disabled)");
    expect(refreshStyles).toMatch(/\.enhe-redesign-production :is\(button:not\(:disabled\)[\s\S]*?\.enhe-contentless-action,[\s\S]*?:hover\s*\{/);
  });
});
