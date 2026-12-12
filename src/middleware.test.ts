import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "@/middleware";

describe("locale switch redirects", () => {
  it("keeps AI workflow paths when following a saved language choice", () => {
    for (const path of ["/ai-workflows", "/ai-workflows/demo-workflow"]) {
      const response = middleware(new NextRequest(`https://www.enhe-tech.com.cn${path}`, {
        headers: { cookie: "enhe_locale=en", "cf-ipcountry": "CN" },
      }));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`https://www.enhe-tech.com.cn/en${path}`);
    }
  });

  it("preserves an explicit English AI workflow URL with a saved Chinese choice", () => {
    const response = middleware(new NextRequest("https://www.enhe-tech.com.cn/en/ai-workflows", {
      headers: { cookie: "enhe_locale=zh", "cf-ipcountry": "CN" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each([
    ["/ai-news/page/61", "zh-CN", { "accept-language": "en-US", "user-agent": "Mozilla/5.0" }],
    ["/ai-news/page/61", "zh-CN", { "cf-ipcountry": "US" }],
    ["/ai-news/page/2", "zh-CN", { cookie: "enhe_locale=en", "cf-ipcountry": "US" }],
    ["/ai-news?page=61", "zh-CN", { "accept-language": "en-US" }],
    ["/en/ai-news/page/2", "en-US", { cookie: "enhe_locale=zh", "cf-ipcountry": "CN" }],
  ] as const)("keeps the URL language on %s", (pathname, language, headers) => {
    const response = middleware(new NextRequest("https://www.enhe-tech.com.cn" + pathname, { headers }));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("content-language")).toBe(language);
  });

  it("sends a legacy pagination language switch to a safe news index", () => {
    const response = middleware(new NextRequest("https://www.enhe-tech.com.cn/ai-news/page/61?page=61&sort=hot&locale=en"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://www.enhe-tech.com.cn/en/ai-news?sort=hot");
    expect(response.cookies.get("enhe_locale")?.value).toBe("en");
  });

  it("automatically follows country language without saving it as a manual choice", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/software", {
        headers: { "cf-ipcountry": "US", "user-agent": "Mozilla/5.0" },
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://www.enhe-tech.com.cn/en/software");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("does not save an automatically detected Chinese locale", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/software", {
        headers: { "cf-ipcountry": "CN", "user-agent": "Mozilla/5.0" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("preserves an explicit English URL until the visitor has saved a language choice", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/en/software", {
        headers: { "cf-ipcountry": "CN", "user-agent": "Mozilla/5.0" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("preserves an explicit English URL even when saved language and region are Chinese", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/en/software", {
        headers: {
          cookie: "enhe_locale=zh",
          "cf-ipcountry": "CN",
          "user-agent": "Mozilla/5.0",
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("lets an explicit English switch override a saved Chinese language", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/software?locale=en", {
        headers: {
          cookie: "enhe_locale=zh",
          "cf-ipcountry": "CN",
          "user-agent": "Mozilla/5.0",
        },
      }),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.enhe-tech.com.cn/en/software");
    expect(response.headers.get("set-cookie")).toContain("enhe_locale=en");
  });

  it("keeps a manually selected Chinese language when the visitor is outside China", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/software", {
        headers: { cookie: "enhe_locale=zh", "cf-ipcountry": "US", "user-agent": "Mozilla/5.0" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("keeps preview locale parameters and gives the preview page the selected language", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/redesign-preview/software?locale=zh", {
        headers: { cookie: "enhe_locale=en", "cf-ipcountry": "US", "user-agent": "Mozilla/5.0" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-enhe-html-locale")).toBe("zh");
    expect(response.cookies.get("enhe_locale")?.value).toBe("zh");
  });

  it("redirects unauthenticated admin paths before database-backed rendering", () => {
    const response = middleware(new NextRequest("https://www.enhe-tech.com.cn/admin"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("returnTo")).toBe("/admin");
  });

  it("keeps the English admin boundary on the English login path", () => {
    const response = middleware(new NextRequest("https://www.enhe-tech.com.cn/en/admin"));

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/en/login");
    expect(location.searchParams.get("returnTo")).toBe("/en/admin");
  });

  it("preserves the requested admin page and filters through sign-in", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/admin/orders?status=pending&page=2"),
    );

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("returnTo")).toBe("/admin/orders?status=pending&page=2");
  });

  it("preserves nested English admin paths through the English sign-in page", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/en/admin/users?status=active"),
    );

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/en/login");
    expect(location.searchParams.get("returnTo")).toBe("/en/admin/users?status=active");
  });

  it("does not replay an unauthenticated admin action as a POST to the login page", () => {
    const response = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/admin/orders", {
        method: "POST",
        body: "admin-action-payload",
      }),
    );

    expect(response.status).toBe(303);
    expect(new URL(response.headers.get("location")!).searchParams.get("returnTo")).toBe("/admin/orders");
  });

  it("permanently redirects legacy locale query URLs to their canonical path", () => {
    const response = middleware(
      new NextRequest(
        "https://www.enhe-tech.com.cn/en/ai-news/copilot-cli-byok?locale=en",
      ),
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://www.enhe-tech.com.cn/en/ai-news/copilot-cli-byok",
    );
  });

  it("labels machine-readable resources by their actual language", () => {
    const pricing = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/pricing.md"),
    );
    const okf = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/okf/index.md"),
    );
    const llms = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/llms.txt"),
    );

    expect(pricing.headers.get("content-language")).toBe("en-US");
    expect(okf.headers.get("content-language")).toBe("en-US");
    expect(llms.headers.get("content-language")).toBe("zh-CN, en-US");
  });

  it("does not assign a human language to neutral crawl-control resources", () => {
    const robots = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/robots.txt"),
    );
    const sitemap = middleware(
      new NextRequest("https://www.enhe-tech.com.cn/sitemap.xml"),
    );

    expect(robots.headers.has("content-language")).toBe(false);
    expect(sitemap.headers.has("content-language")).toBe(false);
  });
});
