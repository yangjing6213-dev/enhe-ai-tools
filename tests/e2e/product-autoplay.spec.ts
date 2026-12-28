import { expect, test } from "@playwright/test";

test("recommendations rotate while scripts stall and keep the selection after startup", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.install();
  let release!: () => void;
  const scripts = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await scripts;
    await route.continue();
  });
  const section = page.locator(".redesign-home-products");
  const stage = section.locator(".redesign-home-product-stage");
  const current = stage.locator('[data-product-current="true"]');
  try {
    await page.goto("/", { waitUntil: "commit" });
    await stage.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.mouse.move(0, 0);
    await expect(stage).not.toHaveAttribute("data-ready", "true");
    await expect(section).toHaveAttribute("data-auto-rotating", "true");
    await expect(stage.locator(".redesign-home-product-content")).toHaveAttribute("aria-live", "off");
    await page.clock.fastForward(6100);
    await expect(current).toHaveAttribute("data-product-index", "1");
    await stage.focus();
    await expect(stage.locator(".redesign-home-product-content")).toHaveAttribute("aria-live", "polite");
    await page.clock.fastForward(12000);
    await expect(current).toHaveAttribute("data-product-index", "1");
  } finally {
    release();
  }
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 15000 });
  await expect(current).toHaveAttribute("data-product-index", "1");
  await expect(stage.locator("[data-product-layer]")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(current).toHaveAttribute("data-product-index", "2");
});

test("recommendations recover from a failed cover without reloading the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let fail = true;
  await page.route("**/*infinitetalk-ai.webp*", route =>
    fail ? route.abort("failed") : route.continue(),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const stage = page.locator(".redesign-home-product-stage");
  await expect(stage).toHaveAttribute("data-ready", "true");
  await stage.getByRole("button", { name: "下一个推荐" }).click();
  await expect(stage.getByText("推荐内容暂时无法加载。")).toBeVisible();
  await expect(stage.getByRole("link")).toHaveAttribute("href", /infinitetalk/);
  fail = false;
  await stage.getByRole("button", { name: "重新加载" }).click({ timeout: 3000 });
  await expect(stage.locator("img")).toHaveAttribute("data-media-status", "ready");
  await stage.getByRole("button", { name: "下一个推荐" }).click();
  await expect(stage.locator('[data-product-current="true"]')).toHaveAttribute("data-product-index", "2");
});

test("a slow cover offers a retry and a late successful response still appears", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  let release!: () => void;
  const cover = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/*infinitetalk-ai.webp*", async route => {
    await cover;
    await route.continue();
  });
  const stage = page.locator(".redesign-home-product-stage");
  const retry = stage.getByRole("button", { name: "Retry" });
  try {
    await page.goto("/en", { waitUntil: "domcontentloaded" });
    await expect(stage).toHaveAttribute("data-ready", "true");
    await stage.getByRole("button", { name: "Next Recommendation" }).click();
    await expect(stage.getByText("Loading featured content…")).toBeVisible();
    await expect(stage).toBeInViewport({ ratio: 0.15 });
    await page.clock.fastForward(12100);
    await expect(retry).toBeVisible();
    await expect(stage.getByRole("link")).toHaveAttribute("href", /infinitetalk/);
  } finally {
    release();
  }
  await expect(stage.locator("img")).toHaveAttribute("data-media-status", "ready");
  await expect(retry).toHaveCount(0);
});

test("a revisited cover can be retried before automatic rotation even if its request hangs", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 854, height: 820 });
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let hold = false;
  await page.route("**/*infinitetalk-ai.webp*", async route => {
    if (hold) await blocked;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const stage = page.locator(".redesign-home-product-stage");
    const section = page.locator(".redesign-home-products");
    await expect(stage).toHaveAttribute("data-ready", "true");
    const next = stage.getByRole("button", { name: "下一个推荐" });
    await next.click();
    await expect(stage.locator("img")).toHaveAttribute("data-media-status", "ready");
    const initialCover = await stage.locator("img").evaluate((image: HTMLImageElement) => image.currentSrc);
    await next.click();
    // Request a larger candidate on return. Chromium can reuse the decoded
    // image at the same size without ever reaching the stalled network route.
    await page.setViewportSize({ width: 1440, height: 820 });
    hold = true;
    const stalled = page.waitForRequest("**/*infinitetalk-ai.webp*");
    await stage.getByRole("button", { name: "上一个推荐" }).click();
    expect((await stalled).url()).not.toBe(initialCover);
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await expect(section).toHaveAttribute("data-auto-rotating", "true");
    await page.clock.fastForward(5000);
    const retry = stage.getByRole("button", { name: "重新加载" });
    await expect(retry).toBeVisible();
    await expect(stage.locator('[data-product-current="true"]')).toHaveAttribute("data-product-index", "1");
    hold = false;
    await retry.click();
    await expect(stage.locator("img")).toHaveAttribute("data-media-status", "ready");
  } finally {
    release();
  }
});

test("featured products autoplay, pause for reading and focus, and resume automatically", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.install({ time: new Date("2026-10-23T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-10-23T00:00:01Z"));
  await page.goto("/");
  const section = page.locator(".redesign-home-products");
  const current = section.locator('[data-product-current="true"]');
  await expect(section.locator(".redesign-home-product-autoplay")).toHaveCount(0);
  await expect(section.locator(".redesign-home-products-heading")).toHaveCSS("text-align", "center");
  await expect(section.locator(".redesign-home-products-heading")).toHaveCSS("flex-direction", "column");
  expect(
    await section.locator(".redesign-home-products-eyebrow").evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    ),
  ).toBe(32);
  await expect(section.locator(".redesign-home-product-indicators")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await section.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(section).toHaveAttribute("data-auto-rotating", "true");
  await page.clock.runFor(1);
  const first = await current.getAttribute("data-product-id");
  // This test checks timer state, not every animation frame during the wait.
  await page.clock.fastForward(6100);
  await expect(current).not.toHaveAttribute("data-product-id", first!);
  const second = await current.getAttribute("data-product-id");

  await section.hover();
  await expect(section).toHaveAttribute("data-auto-rotating", "false");
  await page.clock.fastForward(12000);
  await expect(current).toHaveAttribute("data-product-id", second!);
  await page.mouse.move(0, 0);
  await expect(section).toHaveAttribute("data-auto-rotating", "true");
  await page.clock.fastForward(5900);
  await expect(current).toHaveAttribute("data-product-id", second!);
  await page.clock.fastForward(200);
  await expect(current).not.toHaveAttribute("data-product-id", second!);

  const stage = section.locator(".redesign-home-product-stage");
  await stage.focus();
  await expect(section).toHaveAttribute("data-auto-rotating", "false");
  await page.keyboard.press("ArrowRight");
  const manual = await current.getAttribute("data-product-id");
  await page.clock.fastForward(12000);
  await expect(current).toHaveAttribute("data-product-id", manual!);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.mouse.move(0, 0);
  await stage.scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute("data-auto-rotating", "true");
  await page.clock.runFor(1);
  await page.clock.fastForward(6100);
  await expect(current).not.toHaveAttribute("data-product-id", manual!);

  const beforeHidden = await current.getAttribute("data-product-id");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(section).toHaveAttribute("data-auto-rotating", "false");
  await page.clock.fastForward(12000);
  await expect(current).toHaveAttribute("data-product-id", beforeHidden!);
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(section).toHaveAttribute("data-auto-rotating", "true");

  await page.locator(".redesign-header").scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute("data-auto-rotating", "false");
  const offscreen = await current.getAttribute("data-product-id");
  await page.clock.fastForward(12000);
  await expect(current).toHaveAttribute("data-product-id", offscreen!);
});

test("reduced motion disables automatic rotation but keeps manual product selection", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install({ time: new Date("2026-10-23T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-10-23T00:00:01Z"));
  await page.goto("/en");
  const section = page.locator(".redesign-home-products");
  await section.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(section).toHaveAttribute("data-auto-rotating", "false");
  const current = section.locator('[data-product-current="true"]');
  await expect(section.locator(".redesign-home-product-autoplay")).toHaveCount(0);
  await page.clock.runFor(12000);
  await expect(current).toHaveAttribute("data-product-id", "ultimate-edition");
  await section.locator(".redesign-home-product-control").nth(1).click();
  await expect(current).toHaveAttribute("data-product-id", "infinitetalk");
});
