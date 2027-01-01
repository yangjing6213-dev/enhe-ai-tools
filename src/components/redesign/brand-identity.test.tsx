import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateAiModelPageMetadata } from "@/app/ai-models/page-shell";
import { wordsEditorMetadata } from "@/app/online-tools/newyear-card/page-shell";
import { LetterEditor } from "@/components/words-2027/editor";
import { EnheRedesignHero } from "./home/EnheRedesignHero";
import { EnheRedesignPublicFooter } from "./enhe-production-public-shell";

const request = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => request }));
vi.mock("@/components/MaskedHeading", () => ({ default: () => null }));
vi.mock("@/components/words-2027/scene", () => ({ LetterScene: () => null }));

beforeEach(() => { vi.stubGlobal("React", React); });
afterEach(() => { vi.unstubAllGlobals(); });

it.each(["zh", "en"] as const)("uses one brand suffix for %s model metadata and sharing", async locale => {
  const title = locale === "zh" ? "本地部署 AI 模型 | 恩禾 ENHE AI" : "AI models for local deployment | ENHE AI";
  const meta = await generateAiModelPageMetadata(locale, Promise.resolve({ page: "2" }));
  expect(meta).toMatchObject({ title, openGraph: { title }, twitter: { title } });
  expect(String(meta.alternates?.canonical)).toMatch(/\/ai-models\?page=2$/);
});

it("shows the same brand definition in the home hero and core page footers without repeating it on home", async () => {
  const sentence = "恩禾 ENHE AI 是一站式 AI 工具与模型平台，官网为 www.enhe-tech.com.cn。";
  expect(renderToStaticMarkup(<EnheRedesignHero locale="zh" />)).toContain(sentence);
  for (const path of ["/software", "/ai-models", "/about", "/online-tools/newyear-card", "/forum", "/ai-news", "/ai-skills", "/ai-trends"]) {
    request.set("x-enhe-pathname", path);
    const footer = renderToStaticMarkup(await EnheRedesignPublicFooter({ locale: "zh" }));
    expect(footer).toContain(sentence);
    expect(footer).toContain('data-brand-definition="true"');
  }
  request.set("x-enhe-pathname", "/");
  expect(renderToStaticMarkup(await EnheRedesignPublicFooter({ locale: "zh" }))).not.toContain(sentence);
  expect(renderToStaticMarkup(<EnheRedesignHero locale="en" />)).not.toContain(sentence);
});

it("matches the visible Chinese photo letter name to the title and preserves the price", () => {
  const title = "我特别想对你说 · 送给 TA 的私人放映票";
  const html = renderToStaticMarkup(<LetterEditor songs={[]} freeAccess={false} resume={false} />);
  expect(wordsEditorMetadata("zh").title).toBe(title + " | 恩禾 ENHE AI");
  for (const text of [title, "我想对你说·私人放映厅", "高级定制", "情绪价值", "网站会员免费，非会员每份 2 元"]) {
    expect(html.includes(text), text).toBe(true);
  }
  expect(renderToStaticMarkup(<LetterEditor songs={[]} freeAccess={false} resume={false} english />)).not.toContain(title);
});
