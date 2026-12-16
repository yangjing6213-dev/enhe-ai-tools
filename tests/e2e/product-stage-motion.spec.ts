import { expect, test, type Locator, type Page } from "@playwright/test";

const viewports = [1440, 1024, 768, 480, 390, 320] as const;
const locales = [
  {
    route: "/",
    previous: "上一个推荐",
    next: "下一个推荐",
    firstName: "AI视频生成｜用文字或图片制作视频",
    secondName: "InfiniteTalk｜数字人口播视频制作",
    thirdName: "AI配音｜旁白与多角色对话",
  },
  {
    route: "/en",
    previous: "Previous Recommendation",
    next: "Next Recommendation",
    firstName: "AI Video Workspace | Text-to-Video & Image-to-Video",
    secondName: "InfiniteTalk | Talking Avatar Videos",
    thirdName: "AI Voice Generator | Narration & Dialogue",
  },
] as const;

async function openFormalRoute(page: Page, route: string) {
  await page.route("**/api/analytics", (request) =>
    request.fulfill({ status: 204 }),
  );
  const response = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(response?.status(), `${route} response status`).toBe(200);
}

function currentProduct(stage: Locator) {
  return stage.locator('[data-product-current="true"]');
}

for (const locale of locales) {
  test(`first recommendation clicks work before scripts and survive handoff on ${locale.route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (/hydration|hydrated|did not match/i.test(message.text())) errors.push(message.text());
    });
    let release!: () => void;
    const scripts = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async route => {
      await scripts;
      await route.continue();
    });
    const stage = page.locator(".redesign-home-product-stage");
    const current = currentProduct(stage);
    const next = stage.getByRole("button", { name: locale.next });
    const previous = stage.getByRole("button", { name: locale.previous });
    const dots = stage.locator(".redesign-home-product-indicators button");
    const cover = current.locator("img");
    let earlyCover;
    try {
      await page.goto(locale.route, { waitUntil: "commit" });
      await expect(stage).not.toHaveAttribute("data-ready", "true");
      await next.click();
      await expect(current).toContainText(locale.secondName, { timeout: 2000 });
      await expect(current).toBeVisible();
      await expect(stage.locator("[data-product-layer]:visible")).toHaveCount(1);
      await expect(current.getByRole("link")).toHaveAttribute("href", /infinitetalk/);
      await dots.first().click();
      await previous.click();
      await expect(current).toHaveAttribute("data-product-id", "faceswap-studio");
      await stage.press("ArrowRight");
      await expect(current).toContainText(locale.firstName);
      await next.click();
      await next.click();
      await previous.click();
      await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
      await expect(current).toContainText(locale.secondName);
      await cover.evaluate((image: HTMLImageElement) => image.decode());
      earlyCover = await cover.elementHandle();
    } finally {
      release();
    }
    await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 15000 });
    await expect(current).toContainText(locale.secondName);
    expect(await cover.evaluate((image, before) => image === before, earlyCover)).toBe(true);
    await expect(cover).toHaveAttribute("data-media-status", "ready");
    await expect(stage.locator(".redesign-home-product-media")).toHaveCount(1);
    await next.click();
    await expect(current).toContainText(locale.thirdName);
    expect(errors).toEqual([]);
  });
}

for (const width of viewports) {
  for (const locale of locales) {
    test(`${width < 768 ? "mobile recommendations stay hidden" : "showcase stays compact, borderless, and switchable"} on ${locale.route} at ${width}px`, async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("pageerror", (error) => pageErrors.push(error.message));

      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await openFormalRoute(page, locale.route);

      const products = page.locator(".redesign-home-products");
      if (width < 768) {
        await expect(products).toBeHidden();
        expect(consoleErrors).toEqual([]);
        expect(pageErrors).toEqual([]);
        return;
      }

      const stage = page.locator(".redesign-home-product-stage");
      const previous = page.getByRole("button", { name: locale.previous });
      const next = page.getByRole("button", { name: locale.next });
      await stage.scrollIntoViewIfNeeded();
      await stage.hover();
      await expect(products).toHaveAttribute(
        "data-auto-rotating",
        "false",
      );

      const content = page.locator(".redesign-home-product-content");
      const widthRatio = await content.evaluate((element) => {
        const stageElement = element.closest(".redesign-home-product-stage");
        if (!stageElement) return 0;
        const stageStyle = window.getComputedStyle(stageElement);
        const stageContentWidth =
          stageElement.clientWidth -
          Number.parseFloat(stageStyle.paddingLeft) -
          Number.parseFloat(stageStyle.paddingRight);
        const sideMargin = window.innerWidth < 768
          ? 40
          : Math.min(80, Math.max(44, window.innerWidth * 0.06));
        return element.getBoundingClientRect().width / (stageContentWidth - 2 * sideMargin);
      });
      expect(widthRatio).toBeGreaterThan(0.73);
      expect(widthRatio).toBeLessThan(0.77);

      const frame = currentProduct(stage).locator(
        ".redesign-home-product-media-frame",
      );
      await expect(frame).toHaveCSS("border-top-width", "0px");
      await expect(frame).toHaveCSS("border-radius", "0px");
      await expect(frame).toHaveCSS("box-shadow", "none");
      await expect(frame).toHaveCSS("transition-duration", "0s");
      await expect(frame).toHaveCSS("transform", "none");

      await expect(currentProduct(stage)).toHaveAttribute(
        "data-product-id",
        "ultimate-edition",
      );
      await expect(currentProduct(stage)).toContainText(locale.firstName);
      await next.click();
      await expect(currentProduct(stage)).toHaveCount(1);
      await expect(currentProduct(stage)).toHaveAttribute(
        "data-product-id",
        "infinitetalk",
      );
      await expect(currentProduct(stage)).toContainText(locale.secondName);
      await expect(stage.locator('[data-product-previous="true"]')).toHaveCount(0);
      await expect(stage.locator("[data-motion-variant]")).toHaveCount(0);

      await previous.click();
      await expect(currentProduct(stage)).toHaveAttribute(
        "data-product-id",
        "ultimate-edition",
      );
      await stage.focus();
      await stage.press("ArrowRight");
      await expect(currentProduct(stage)).toHaveAttribute(
        "data-product-id",
        "infinitetalk",
      );
      await stage.getByRole("button", { name: locale.route === "/" ? "显示第 3 个推荐" : "Show recommendation 3" }).click();
      await expect(currentProduct(stage)).toHaveAttribute(
        "data-product-id",
        "ai-voice",
      );
      await expect(currentProduct(stage)).toContainText(locale.thirdName);

      const rootOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(rootOverflow, `${locale.route} ${width}px root overflow`).toBe(0);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }
}

test("reduced motion keeps manual switching while pausing automatic switching", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openFormalRoute(page, "/");

  const stage = page.locator(".redesign-home-product-stage");
  await stage.scrollIntoViewIfNeeded();
  await stage.hover();
  await expect(page.locator(".redesign-home-products")).toHaveAttribute(
    "data-auto-rotating",
    "false",
  );
  await page.getByRole("button", { name: "下一个推荐" }).click();
  await expect(currentProduct(stage)).toHaveAttribute(
    "data-product-id",
    "infinitetalk",
  );
  await expect(currentProduct(stage)).toHaveCount(1);
  await expect(stage.locator('[data-product-previous="true"]')).toHaveCount(0);
});

for (const locale of locales) {
  test(`server HTML marks only the default product current on ${locale.route}`, async ({
    request,
  }) => {
    const response = await request.get(locale.route);
    expect(response.status()).toBe(200);
    const html = await response.text();
    const serverMarkup = html.replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/gi,
      "",
    );
    const currentProductIds = [
      ...serverMarkup.matchAll(
        /<div\b(?=[^>]*\bdata-product-current="true")[^>]*\bdata-product-id="([^"]+)"/g,
      ),
    ].map((match) => match[1]);

    expect(currentProductIds).toEqual(["ultimate-edition"]);
  });
}
