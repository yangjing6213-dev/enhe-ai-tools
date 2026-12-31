import * as React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as zh from "@/app/(zh-public)/online-tools/newyear-card/page";
import * as en from "@/app/en/online-tools/newyear-card/page";

vi.mock("@/components/public-site-chrome", () => ({ PublicSiteChrome: vi.fn() }));
vi.mock("@/components/ui", () => ({ Container: vi.fn() }));
vi.mock("@/components/words-2027/editor", () => ({ LetterEditor: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => ({ id: "owner" }) }));
vi.mock("@/lib/words-2027/orders", () => ({ hasFreeAccess: async () => true }));

beforeEach(() => { vi.stubGlobal("React", React); });
afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  { route: zh, locale: "zh", path: "/online-tools/newyear-card" },
  { route: en, locale: "en", path: "/en/online-tools/newyear-card" },
])("keeps $locale language links on the editor and preserves order and draft recovery", async ({ route, locale, path }) => {
  const searchParams = Promise.resolve({ orderId: "order-1", resume: "1", next: "/other-page" });
  const page = await route.default({ searchParams });
  expect(page.props.forceLocale).toBe(locale);
  expect(page.props.languageHrefs).toEqual({
    zh: "/online-tools/newyear-card?orderId=order-1&resume=1",
    en: "/en/online-tools/newyear-card?orderId=order-1&resume=1",
  });
  expect(page.props.children.props.children.props).toMatchObject({
    owner: "owner", orderId: "order-1", resume: true, freeAccess: false, english: locale === "en",
  });
  const { alternates, title, description } = route.generateMetadata();
  expect(title).toContain(locale === "zh" ? "特别想对你说" : "Just for You");
  expect(`${title} ${description}`).not.toMatch(/2027|AI 想对你说|AI Words for You/);
  const origin = new URL(String(alternates?.canonical)).origin;
  expect(alternates?.canonical).toBe(origin + path);
  expect(alternates?.languages).toMatchObject({
    "zh-CN": origin + "/online-tools/newyear-card",
    "en-US": origin + "/en/online-tools/newyear-card",
  });
});

it("keeps the English editor on its own clean URL without a valid resume or order", async () => {
  const page = await en.default({ searchParams: Promise.resolve({ resume: "0", orderId: ["a", "b"] }) });
  expect(page.props.languageHrefs).toEqual({ zh: "/online-tools/newyear-card", en: "/en/online-tools/newyear-card" });
  expect(page.props.children.props.children.props).toMatchObject({ english: true, freeAccess: true, resume: false });
});
