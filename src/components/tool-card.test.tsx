import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { wordsPrice } from "@/lib/words-2027/product";
import { ToolCard } from "./tool-card";

vi.stubGlobal("React", React);
vi.mock("next/navigation", () => ({ useRouter: () => ({ prefetch: () => undefined }) }));

const software = {
  name: "示例工具",
  slug: "sample-tool",
  type: "software" as const,
  shortDescription: "示例工具介绍",
  isVipRequired: false,
  downloadCount: 0,
  usageCount: 0,
};

describe("ToolCard pricing", () => {
  it("shows free previews and the member and non-member rates for a photo letter link", () => {
    const html = renderToStaticMarkup(
      <ToolCard tool={{
        ...software,
        type: "online",
        slug: "newyear-card",
        name: "特别想对你说",
        priceSpecs: [{ price: wordsPrice, status: "active" }],
      }} />,
    );

    expect(html).toContain('href="/online-tools/newyear-card"');
    expect(html).toContain('src="/api/product-covers/newyear-card?v=letter-1"');
    expect(html).toContain("¥2.00");
    expect(html).toContain("免费预览");
    expect(html).toContain("会员免费");
    expect(html).toContain("分享链接");
    expect(html).not.toMatch(/账号服务|会员专享|买断|盲盒|HTML 文件/);
  });

  it.each([
    ["default", 30],
    ["default", 0],
    ["compact", 30],
    ["compact", 0],
  ] as const)("shows membership access as the price badge in a %s card with a stored price of %s", (variant, downloadPrice) => {
    const html = renderToStaticMarkup(
      <ToolCard
        variant={variant}
        tool={{ ...software, isMemberOnly: true, isDownloadPaid: downloadPrice > 0, downloadPrice }}
      />,
    );

    expect(html).toContain(">会员专享</span>");
    expect(html).not.toContain(">免费</span>");
    expect(html).not.toContain("¥30.00");
    expect(html).not.toContain("免费体验");
    expect(html).not.toContain("付费下载");
  });

  it("keeps paid and free labels on ordinary product cards", () => {
    const paid = renderToStaticMarkup(
      <ToolCard tool={{ ...software, isDownloadPaid: true, downloadPrice: 30 }} />,
    );
    const free = renderToStaticMarkup(
      <ToolCard tool={{ ...software, isDownloadPaid: false }} />,
    );

    expect(paid).toContain("¥30.00");
    expect(free).toContain(">免费</span>");
  });
});
