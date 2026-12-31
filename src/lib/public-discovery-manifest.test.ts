import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  publicDiscoveryRoutes,
  machineReadableResources,
  renderLlmsImportantPages,
  renderLlmsMachineReadableResources,
  renderOkfCanonicalSections,
  renderOkfFiles,
} from "@/lib/public-discovery-manifest";

function read(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");
}

function generatedBlock(source: string, marker: string) {
  const start = `<!-- ${marker}:START -->`;
  const end = `<!-- ${marker}:END -->`;
  return source.slice(source.indexOf(start) + start.length, source.indexOf(end)).trim();
}

describe("public discovery manifest", () => {
  it("lists one photo letter destination with the pay-per-link terms", () => {
    const pages = renderLlmsImportantPages().split("\n").filter(line => line.includes("/online-tools/newyear-card"));
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatch(/特别想对你说.*把你特别想对 TA 说的话，藏在这张电影票里。.*免费预览.*分享链接.*2 元.*会员和原买断用户免费/);
    const llms = read("public/llms.txt");
    expect(llms).toMatch(/Just for You.*CNY 2 each.*members.*lifetime access/);
    expect(llms.split("\n").filter(line => line.includes("/online-tools/newyear-card")).join("\n")).not.toMatch(/2027|跨年/);
    expect(llms).not.toMatch(/跨年贺卡盲盒|blind-box greeting card/);
  });

  it("keeps public canonical routes unique and excludes operational surfaces", () => {
    const paths = publicDiscoveryRoutes.map((route) => route.path);

    expect(new Set(paths).size).toBe(paths.length);
    for (const required of ["/", "/en", "/ai-news", "/ai-trends", "/software", "/ai-skills", "/en/ai-skills", "/ai-workflows", "/en/ai-workflows", "/skill-learning", "/online-tools/seo-geo-audit", "/en/online-tools/seo-geo-audit"]) {
      expect(paths).toContain(required);
    }
    for (const forbidden of ["/admin", "/user", "/checkout", "/orders", "/api"]) {
      expect(paths.some((path) => path === forbidden || path.startsWith(`${forbidden}/`))).toBe(false);
    }
    for (const auditedIndexableRoute of [
      "/build-your-own-x",
      "/en/build-your-own-x",
      "/ai-topics",
      "/en/ai-topics",
      "/ai-topics/ai-agent-automation",
      "/en/ai-topics/ai-agent-automation",
      "/ai-topics/ai-video-image-creation",
      "/en/ai-topics/ai-video-image-creation",
      "/membership",
      "/en/membership",
      "/ai-topics/ai-content-creation-tools",
      "/en/ai-topics/ai-content-creation-tools",
      "/ai-topics/local-ai-deployment",
      "/en/ai-topics/local-ai-deployment",
      "/ai-topics/ai-account-service-compliance",
      "/en/ai-topics/ai-account-service-compliance",
      "/ai-topics/ai-skill-learning-path",
      "/en/ai-topics/ai-skill-learning-path",
      "/product-paths/work-efficiency",
      "/en/product-paths/work-efficiency",
      "/product-paths/media-generation",
      "/en/product-paths/media-generation",
      "/product-demos",
      "/en/product-demos",
      "/product-demos/windows-ai-video-studio",
      "/en/product-demos/windows-ai-video-studio",
      "/product-demos/ai-video",
      "/en/product-demos/ai-video",
      "/product-demos/windows-ai-lumi",
      "/en/product-demos/windows-ai-lumi",
    ]) {
      expect(paths).toContain(auditedIndexableRoute);
    }

    expect(
      publicDiscoveryRoutes.find(
        (route) => route.path === "/product-paths/future-ai",
      )?.indexable,
    ).toBe(false);
  });

  it("does not add supporting sitemap pages to llms or OKF recommendations", () => {
    const renderedSignals = [
      renderLlmsImportantPages(),
      renderLlmsMachineReadableResources(),
      renderOkfFiles(),
      renderOkfCanonicalSections(),
    ].join("\n");

    expect(renderedSignals).not.toMatch(/build-your-own-x|ai-topics|product-demos/);
  });

  it("recommends the ComfyUI workflow catalog and omits the empty project directories", () => {
    expect(publicDiscoveryRoutes.find((route) => route.path === "/comfyui-workflows")?.llmsLabel).toBeTruthy();
    expect(publicDiscoveryRoutes.find((route) => route.path === "/en/comfyui-workflows")?.llmsLabel).toBeTruthy();
    for (const path of ["/projects-resources", "/en/projects-resources"]) {
      expect(publicDiscoveryRoutes.find((route) => route.path === path)?.indexable).toBe(false);
    }
    expect(renderLlmsImportantPages()).not.toContain("/projects-resources");
    expect(renderLlmsImportantPages()).toContain("https://www.enhe-tech.com.cn/comfyui-workflows");
    expect(renderLlmsImportantPages()).toContain("https://www.enhe-tech.com.cn/en/comfyui-workflows");
  });

  it("removes the prompt library route and machine-readable dataset from public discovery", () => {
    expect(publicDiscoveryRoutes.some((route) => route.path.includes("ai-prompt-management"))).toBe(false);
    expect(machineReadableResources.some((resource) => resource.path.includes("ai-prompt-management"))).toBe(false);
    expect(read("public/llms.txt")).not.toMatch(/AI Prompt Library|ai-prompt-management/);
    expect(read("public/okf/index.md")).not.toMatch(/AI Prompt Library|ai-prompt-management/);
    expect(read("public/okf/skill-learning/index.md")).not.toMatch(/AI Prompt Library|ai-prompt-management/);
    expect(JSON.parse(read("package.json")).scripts).not.toHaveProperty("sync:ai-prompts");
    for (const path of [
      "src/app/(zh-public)/skill-learning/ai-prompt-management/page.tsx",
      "src/app/en/skill-learning/ai-prompt-management/page.tsx",
      "src/app/skill-learning/ai-prompt-management/page-shell.tsx",
      "src/components/ai-prompt-management-workbench.tsx",
      "src/lib/ai-prompt-management.ts",
      "src/data/ai-prompt-management-manifest.ts",
      "src/lib/ai-prompt-management-source.test.ts",
      "src/lib/ai-prompt-management-sharing.test.tsx",
      "scripts/sync-ai-prompt-management-data.ts",
      "scripts/lib/ai-prompt-editorial-overrides.json",
      "public/data/ai-prompt-management/zh.json",
      "public/data/ai-prompt-management/en.json",
      "public/okf/ai-prompt-management/index.md",
      "public/redesign/software/prompt-management.png",
      "docs/enhe-redesign/phase-1a/prototype/assets/product-media/prompt-management.png",
      "public/images/naming-20261121/ai-prompt.webp",
      "public/uploads/1784128582916-tool-cover-ai-prompt-ai-prompt-management-enhe-cover-bilingual-v2.png",
    ]) {
      expect(existsSync(join(process.cwd(), path)), path).toBe(false);
    }
  });

  it("retains code-level contextual inbound links without claiming production crawl state", () => {
    const home = read("src/app/page-shell.tsx");
    const header = read("src/components/site-header.tsx");

    expect(home).toContain('href: "/ai-topics"');
    expect(home).toContain('buildLocalePath("/product-demos", forceLocale)');
    expect(header).toContain('buildLocalePath("/build-your-own-x", locale)');
  });

  it("keeps llms and OKF generated blocks synchronized with the manifest", () => {
    const llms = read("public/llms.txt");
    const okf = read("public/okf/index.md");

    expect(generatedBlock(llms, "PUBLIC_DISCOVERY_PAGES")).toBe(renderLlmsImportantPages());
    expect(generatedBlock(llms, "PUBLIC_DISCOVERY_RESOURCES")).toBe(
      renderLlmsMachineReadableResources(),
    );
    expect(generatedBlock(okf, "PUBLIC_DISCOVERY_OKF_FILES")).toBe(renderOkfFiles());
    expect(generatedBlock(okf, "PUBLIC_DISCOVERY_OKF_SECTIONS")).toBe(renderOkfCanonicalSections());
  });

  it("publishes the same support contact in llms and the organization knowledge file", () => {
    for (const path of ["public/llms.txt", "public/okf/enhe-ai-overview.md"]) {
      expect(generatedBlock(read(path), "PUBLIC_CONTACT")).toBe("- Email: amen.enhe@gmail.com");
      expect(read(path)).not.toMatch(/292055066@qq\.com|ENHEAI\.life@protonmail\.com/);
    }
  });

  it("uses the manifest in sitemap and runs discovery generation before builds", () => {
    const sitemap = read("src/app/sitemap.ts");
    const packageJson = read("package.json");
    const generator = read("scripts/generate-public-discovery.ts");

    expect(sitemap).toContain('import { publicDiscoveryRoutes } from "@/lib/public-discovery-manifest"');
    expect(sitemap).toContain("publicDiscoveryRoutes.filter");
    expect(sitemap).toContain("sitemapExcludedPaths");
    expect(sitemap).not.toContain("const staticRoutes =");
    expect(packageJson).toContain("tsx scripts/generate-public-discovery.ts &&");
    expect(generator).toContain("renderLlmsImportantPages");
    expect(generator).toContain("renderOkfCanonicalSections");
  });
});
