import { expect, test } from "@playwright/test";

test("mobile homepage matches the requested layout and keeps the drawer compact and readable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const response = await page.goto("/", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });

    const hero = page.locator(".redesign-home-hero");
    const title = hero.locator(".redesign-home-mobile-title");
    const cta = hero.locator(".redesign-home-cta").first();
    await expect(title).toBeVisible();
    await expect(cta).toBeVisible();

    const typography = await page.evaluate(() => {
      const title = document.querySelector<HTMLElement>(".redesign-home-mobile-title");
      const cta = document.querySelector<HTMLElement>(".redesign-home-cta");
      if (!title || !cta) throw new Error("Mobile homepage typography is missing.");
      return {
        titleWeight: Number(getComputedStyle(title).fontWeight),
        titleSynthesis: getComputedStyle(title).fontSynthesis,
        ctaWeight: Number(getComputedStyle(cta).fontWeight),
      };
    });
    expect(typography.titleWeight).toBeGreaterThanOrEqual(700);
    expect(typography.titleSynthesis).toContain("weight");
    expect(typography.ctaWeight).toBeGreaterThanOrEqual(700);

    await expect(page.locator(".redesign-home-products")).toBeHidden();
    const icons = page.locator(".redesign-home-mobile-card-icon img");
    await expect(icons).toHaveCount(3);
    const iconSources = await icons.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("src") ?? ""),
    );
    expect(iconSources.some((source) => source.includes("mobile-quick-tools.webp"))).toBe(true);
    expect(iconSources.some((source) => source.includes("mobile-quick-community.webp"))).toBe(true);
    expect(iconSources.some((source) => source.includes("mobile-quick-news.webp"))).toBe(true);
    await expect.poll(() => icons.evaluateAll((elements) =>
      elements.every((element) => (element as HTMLImageElement).naturalWidth > 0),
    )).toBe(true);

    const artwork = hero.locator(".redesign-home-mobile-artwork img");
    await expect(artwork).toBeVisible();
    await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(artwork).toHaveAttribute("fetchpriority", "high");
    await expect(page.locator('link[rel="preload"][as="image"][media="(max-width: 767px)"][imagesrcset*="mobile-hero-background"]')).toHaveCount(1);

    const heroGeometry = await page.evaluate(() => {
      const hero = document.querySelector<HTMLElement>(".redesign-home-hero");
      const inner = document.querySelector<HTMLElement>(".redesign-home-hero-inner");
      const cta = document.querySelector<HTMLElement>(".redesign-home-cta");
      const artwork = document.querySelector<HTMLImageElement>(".redesign-home-mobile-artwork img");
      if (!hero || !inner || !cta || !artwork) throw new Error("Mobile homepage hero is missing.");
      const heroRect = hero.getBoundingClientRect();
      const innerRect = inner.getBoundingClientRect();
      const ctaRect = cta.getBoundingClientRect();
      const artworkRect = artwork.getBoundingClientRect();
      return {
        heroRight: heroRect.right,
        heroLeft: heroRect.left,
        artworkWidth: artworkRect.width,
        artworkHeight: artworkRect.height,
        artworkObjectFit: getComputedStyle(artwork).objectFit,
        innerWidth: innerRect.width,
        innerHeight: innerRect.height,
        artworkRight: artworkRect.right,
        artworkSource: artwork.currentSrc,
        ctaLeft: ctaRect.left,
        ctaRight: ctaRect.right,
        ctaWidth: ctaRect.width,
        innerLeft: innerRect.left,
        innerRight: innerRect.right,
      };
    });
    expect(heroGeometry.artworkWidth).toBeGreaterThanOrEqual(heroGeometry.innerWidth - 1);
    expect(heroGeometry.artworkWidth).toBeLessThanOrEqual(width);
    expect(heroGeometry.artworkHeight).toBeGreaterThanOrEqual(heroGeometry.innerHeight - 1);
    expect(heroGeometry.artworkObjectFit).toBe("cover");
    expect(heroGeometry.artworkRight).toBeLessThanOrEqual(heroGeometry.heroRight);
    expect(heroGeometry.artworkSource).toMatch(/mobile-hero-background-(540|1086)\.webp$/);
    expect(heroGeometry.ctaLeft).toBeGreaterThanOrEqual(heroGeometry.innerLeft);
    expect(heroGeometry.ctaRight).toBeLessThanOrEqual(heroGeometry.innerRight);
    if (width <= 380) expect(heroGeometry.ctaWidth).toBeLessThanOrEqual(144);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/mobile-home-refresh-${width}.png` });

    await page.getByRole("button", { name: "菜单", exact: true }).click();
    const drawer = page.locator(".redesign-mobile-drawer");
    await expect(drawer).toBeVisible();
    await expect.poll(() => drawer.evaluate((element) =>
      Math.abs(element.getBoundingClientRect().right - window.innerWidth) < 1,
    )).toBe(true);
    const drawerGeometry = await drawer.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const close = element.querySelector<HTMLElement>(".redesign-drawer-close");
      if (!close) throw new Error("Mobile drawer close control is missing.");
      const closeRect = close.getBoundingClientRect();
      const style = getComputedStyle(element);
      const rgb = (value: string) => value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
      const [fr, fg, fb] = rgb(style.color);
      const [br, bg, bb] = rgb(style.backgroundColor);
      const luminance = (red: number, green: number, blue: number) => {
        const channel = (value: number) => {
          const normalized = value / 255;
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
      };
      const foreground = luminance(fr, fg, fb);
      const background = luminance(br, bg, bb);
      const contrast = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
      return {
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        top: rect.top,
        closeLeft: closeRect.left,
        closeRight: closeRect.right,
        closeTop: closeRect.top,
        contrast,
      };
    });
    expect(drawerGeometry.width).toBeLessThanOrEqual(Math.min(280, width - 72) + 1);
    expect(drawerGeometry.left).toBeGreaterThanOrEqual(8);
    expect(drawerGeometry.right).toBeLessThanOrEqual(width + 1);
    expect(drawerGeometry.height).toBeLessThanOrEqual(844 - 88);
    expect(drawerGeometry.top).toBeGreaterThanOrEqual(0);
    expect(drawerGeometry.closeLeft).toBeGreaterThanOrEqual(drawerGeometry.left);
    expect(drawerGeometry.closeRight).toBeLessThanOrEqual(drawerGeometry.right);
    expect(drawerGeometry.closeTop).toBeLessThanOrEqual(drawerGeometry.top + 24);
    expect(drawerGeometry.contrast).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: `test-results/mobile-home-refresh-${width}-menu.png` });
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".redesign-home-products")).toBeVisible();
  await expect(page.locator(".redesign-home-mobile-artwork img")).toBeHidden();
});
