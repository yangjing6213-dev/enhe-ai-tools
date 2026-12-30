import { describe, expect, it } from "vitest";
import { REDESIGN_NAV_ITEMS, isCurrentNavigationItem, isExactCurrentPage } from "./navigation";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const headerSource = readFileSync(
  join(process.cwd(), "src/components/redesign/enhe-redesign-header.tsx"),
  "utf8",
);
const mobileMenuSource = readFileSync(
  join(process.cwd(), "src/components/redesign/enhe-redesign-mobile-menu.tsx"),
  "utf8",
);
const globalStyles = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const navigationMenuSource = readFileSync(join(process.cwd(), "src/components/ui/navigation-menu.tsx"), "utf8");
const shellStyles = readFileSync(join(process.cwd(), "src/styles/redesign/shell.css"), "utf8");

describe("public navigation current-page state", () => {
  it("marks only the exact destination as the current page", () => {
    expect(isExactCurrentPage("/ai-news", "/ai-news")).toBe(true);
    expect(isExactCurrentPage("/ai-news/topics", "/ai-news")).toBe(false);
    expect(isExactCurrentPage("/ai-news/topics/ai-agent", "/ai-news")).toBe(false);
    expect(isExactCurrentPage("/en/ai-news/topics", "/en/ai-news")).toBe(false);
  });

  it("keeps a top-level navigation item active on its nested pages", () => {
    const forum = REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/forum");
    const resources = REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/ai-skills");
    expect(isCurrentNavigationItem("/forum/topic/example", forum!)).toBe(true);
    expect(isCurrentNavigationItem("/comfyui-workflows/example", resources!)).toBe(true);
    expect(isCurrentNavigationItem("/contact", REDESIGN_NAV_ITEMS.zh.at(-1)!)).toBe(true);
    expect(isCurrentNavigationItem("/about/team", REDESIGN_NAV_ITEMS.zh.at(-1)!)).toBe(false);
    expect(isCurrentNavigationItem("/software", forum!)).toBe(false);
  });

  it("draws an active blue underline only as wide as the navigation label", () => {
    expect(headerSource).toContain('className="redesign-nav-label"');
    expect(shellStyles).toMatch(/\.redesign-nav-label::after\s*\{[\s\S]*?width:\s*100%/);
    expect(shellStyles).toMatch(/\.redesign-nav-link\[aria-current="page"\]\s+\.redesign-nav-label::after/);
  });

  it("puts Home first and removes the old Search link in both locale menus", () => {
    expect(REDESIGN_NAV_ITEMS.zh[0]).toMatchObject({ label: "首页", href: "/" });
    expect(REDESIGN_NAV_ITEMS.en[0]).toMatchObject({ label: "Home", href: "/en" });
    expect(REDESIGN_NAV_ITEMS.zh.some((item) => String(item.href) === "/search")).toBe(false);
    expect(REDESIGN_NAV_ITEMS.en.some((item) => String(item.href) === "/en/search")).toBe(false);
    expect(headerSource).not.toContain("redesign-search-icon");
    expect(mobileMenuSource).not.toContain("redesign-search-icon");
  });

  it("places AI Models between Tools and Community and nests Use Cases under Resources", () => {
    const zh = REDESIGN_NAV_ITEMS.zh;
    const en = REDESIGN_NAV_ITEMS.en;
    const zhTools = zh.findIndex((item) => item.href === "/software");
    const zhModels = zh.findIndex((item) => item.href === "/ai-models");
    const zhCommunity = zh.findIndex((item) => item.href === "/forum");
    const enTools = en.findIndex((item) => item.href === "/en/software");
    const enModels = en.findIndex((item) => item.href === "/en/ai-models");
    const enCommunity = en.findIndex((item) => item.href === "/en/forum");
    const zhResources = zh.find((item) => item.href === "/ai-skills");
    const enResources = en.find((item) => item.href === "/en/ai-skills");

    expect(zhModels).toBe(zhTools + 1);
    expect(zhCommunity).toBe(zhModels + 1);
    expect(enModels).toBe(enTools + 1);
    expect(enCommunity).toBe(enModels + 1);
    expect(zhResources?.children).toContainEqual({ label: "AI应用场景", href: "/ai-trends" });
    expect(enResources?.children).toContainEqual({ label: "AI Use Cases", href: "/en/ai-trends" });
    expect(zhResources?.children).toContainEqual({
      label: "AI表格清洗",
      href: "/online-tools/table-cleaner",
    });
    expect(enResources?.children).toContainEqual({
      label: "AI Table Cleaner",
      href: "/en/online-tools/table-cleaner",
    });
    expect(zh.some((item) => String(item.href) === "/ai-trends")).toBe(false);
    expect(en.some((item) => String(item.href) === "/en/ai-trends")).toBe(false);
  });

  it("keeps the language switch at the far right after the account control", () => {
    const accountControlIndex = headerSource.indexOf("<EnheAccountMenu>");
    const languageSwitchIndex = headerSource.indexOf("<EnheRedesignLanguageSwitch");

    expect(accountControlIndex).toBeGreaterThanOrEqual(0);
    expect(headerSource).not.toContain("ThemeToggle");
    expect(languageSwitchIndex).toBeGreaterThan(accountControlIndex);
  });

  it("ends both menus with support and places About last in the account menus", () => {
    for (const locale of ["zh", "en"] as const) {
      const en = locale === "en";
      const items = REDESIGN_NAV_ITEMS[locale];
      expect(items.some(item => item.href.endsWith("/about"))).toBe(false);
      expect(items.at(-1)).toMatchObject({ label: en ? "Support" : "支持", children: [
        { label: en ? "24/7 Online Support" : "24/7在线支持", href: expect.stringMatching(/^\/chat\/invite\/[\w-]+$/) },
        { label: en ? "Contact Us" : "联系我们", href: en ? "/en/contact" : "/contact" },
      ] });
    }
    for (const source of [headerSource, mobileMenuSource]) {
      expect(source.indexOf("关于恩禾")).toBeGreaterThan(source.indexOf("account.adminLabel"));
    }
  });

  it("omits the automatic all-items link from the AI Skill dropdown", () => {
    expect(headerSource).not.toContain("查看全部");
  });

  it("keeps AI resource destinations under the renamed resource menu in both locales", () => {
    expect(REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/ai-skills")).toMatchObject({
      label: "AI资源",
    });
    expect(REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/ai-skills")?.children)
      .toContainEqual({ label: "AI 工作流", href: "/comfyui-workflows" });
    expect(REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/ai-skills")?.children)
      .not.toContainEqual({ label: "项目与资料", href: "/projects-resources" });
    expect(REDESIGN_NAV_ITEMS.en.find((item) => item.href === "/en/ai-skills")?.children)
      .toContainEqual({ label: "AI Workflow", href: "/en/comfyui-workflows" });
    expect(REDESIGN_NAV_ITEMS.en.find((item) => item.href === "/en/ai-skills")?.children)
      .not.toContainEqual({ label: "Projects & Resources", href: "/en/projects-resources" });
  });

  it("uses distinct AI Resources and AI Community labels without duplicate parent and child names", () => {
    expect(REDESIGN_NAV_ITEMS.zh.find((item) => item.href === "/forum")?.label).toBe("AI社区");
    expect(REDESIGN_NAV_ITEMS.en.find((item) => item.href === "/en/forum")?.label).toBe("AI Community");
    const zhResourcesMenu = REDESIGN_NAV_ITEMS.zh.find((item) => "children" in item);
    const enResourcesMenu = REDESIGN_NAV_ITEMS.en.find((item) => "children" in item);
    const zhResources = zhResourcesMenu?.children ?? [];
    const enResources = enResourcesMenu?.children ?? [];
    expect(zhResourcesMenu?.label).toBe("AI资源");
    expect(enResourcesMenu?.label).toBe("AI Resources");
    expect(zhResources.map((item) => item.label)).toEqual(["AI Skills", "AI 工作流", "AI服务", "AI表格清洗", "AI 想对你说", "AI应用场景", "SEO智能巡检"]);
    expect(enResources.map((item) => item.label)).toEqual(["AI Skills", "AI Workflow", "AI Services", "AI Table Cleaner", "AI Words for You", "AI Use Cases", "Smart SEO Audit"]);
    expect(zhResources).toContainEqual({ label: "AI 想对你说", href: "/online-tools/newyear-card" });
    expect(enResources).toContainEqual({ label: "AI Words for You", href: "/en/online-tools/newyear-card" });
    expect(isCurrentNavigationItem("/online-tools/newyear-card", zhResourcesMenu!)).toBe(true);
    expect(isCurrentNavigationItem("/en/online-tools/newyear-card", enResourcesMenu!)).toBe(true);
    expect(zhResources).toContainEqual({ label: "AI服务", href: "/account-services" });
    expect(enResources).toContainEqual({ label: "AI Services", href: "/en/account-services" });
    expect(isCurrentNavigationItem("/account-services", zhResourcesMenu!)).toBe(true);
    expect(isCurrentNavigationItem("/en/account-services", enResourcesMenu!)).toBe(true);
    expect(zhResources.at(-1)?.href).toBe("/online-tools/seo-geo-audit");
    expect(enResources.at(-1)?.href).toBe("/en/online-tools/seo-geo-audit");
    expect(isCurrentNavigationItem("/online-tools/seo-geo-audit", zhResourcesMenu!)).toBe(true);
    expect(isCurrentNavigationItem("/en/online-tools/seo-geo-audit", enResourcesMenu!)).toBe(true);
  });

  it("allows desktop dropdown content to float without expanding the header", () => {
    const dropdownRule = globalStyles.match(/\.site-nav-menu-content\s*\{[^}]*\}/)?.[0] ?? "";

    expect(dropdownRule).not.toMatch(/position:\s*relative/);
    expect(navigationMenuSource).toContain("md:absolute");
  });
});
