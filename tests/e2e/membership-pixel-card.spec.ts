import { expect, test, type Locator, type Page } from "@playwright/test";

test("membership and login language links override a stale preference before hydration", async ({ browser, baseURL }) => {
  // Next normalizes IPv4 loopback to localhost on middleware redirects.
  const origin = new URL(baseURL!);
  origin.hostname = "localhost";
  const context = await browser.newContext({
    baseURL: origin.href, javaScriptEnabled: false, viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    // Only the server-rendered links and their redirects are under test.
    await page.route("**/*", route => route.request().isNavigationRequest() ? route.continue() : route.abort());
    const plan = "enhe-member-super-v1";
    const path = `/membership?plan=${plan}#${plan}`;
    for (const login of [false, true]) {
      const destination = (prefix: string) => login
        ? `${prefix}/login?returnTo=${encodeURIComponent(prefix + path)}`
        : prefix + path;
      await context.addCookies([{ name: "enhe_locale", value: "en", url: origin.href }]);
      await page.goto(destination("/en"), { waitUntil: "domcontentloaded" });
      for (const lang of ["zh", "en"]) {
        const href = await page.locator(`.redesign-header .redesign-language-link[lang="${lang}"]`).first().getAttribute("href");
        expect(href).toBeTruthy();
        await page.goto(href!, { waitUntil: "domcontentloaded" });
        expect(page.url()).toBe(new URL(destination(lang === "en" ? "/en" : ""), origin).href);
        expect((await context.cookies()).find(cookie => cookie.name === "enhe_locale")?.value).toBe(lang);
      }
    }
  } finally {
    await context.close();
  }
});

test("membership language links preserve the chosen plan on mobile and desktop", async ({ page }) => {
  const plan = "enhe-member-super-v1";
  const path = `/membership?plan=${plan}#${plan}`;
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path);
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
    for (const locale of ["en", "zh"]) {
      await page.locator(`.redesign-header .redesign-language-link[lang="${locale}"]:visible`).click();
      await expect(page).toHaveURL((locale === "en" ? "/en" : "") + path);
      await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
      await expect(page.locator(`article#${plan}[aria-current="true"]`)).toBeInViewport();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    }
  }
});

function hasDrawnPixels(canvas: Locator) {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext("2d");
    if (!context || !element.width || !element.height) return false;
    return context.getImageData(0, 0, element.width, element.height).data
      .some((value, index) => index % 4 === 3 && value > 12);
  });
}

async function visiblePixelChanges(page: Page, idle: Buffer, hovered: Buffer) {
  return page.evaluate(async ({ idle, hovered }) => {
    const decode = (png: string) => createImageBitmap(new Blob([
      Uint8Array.from(atob(png), character => character.charCodeAt(0)),
    ], { type: "image/png" }));
    const [before, after] = await Promise.all([decode(idle), decode(hovered)]);
    const { width, height } = before;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d")!;
    context.drawImage(before, 0, 0);
    const first = context.getImageData(0, 0, width, height).data;
    context.drawImage(after, 0, 0);
    const second = context.getImageData(0, 0, width, height).data;
    let changed = 0;
    // The first 10 px include the outline. Compare the visible interior instead.
    for (let y = 10; y < height - 10; y++) {
      for (let x = 10; x < width - 10; x++) {
        const offset = (y * width + x) * 4;
        const difference = Math.max(
          Math.abs(first[offset] - second[offset]),
          Math.abs(first[offset + 1] - second[offset + 1]),
          Math.abs(first[offset + 2] - second[offset + 2]),
        );
        if (difference > 5) changed++;
      }
    }
    before.close();
    after.close();
    return changed;
  }, { idle: idle.toString("base64"), hovered: hovered.toString("base64") });
}

test("membership hover draws visible pixels over the light card surface", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/membership", { waitUntil: "domcontentloaded" });

  const cards = page.locator(".enhe-membership-plan-grid .pixel-card");
  await expect(cards).toHaveCount(3);
  const card = cards.first();
  const canvas = card.locator("canvas");
  const position = { x: 70, y: 125 };

  // Enter once to cancel the intro, then let the hover effect fade out.
  await card.hover({ position });
  await expect(card).toHaveAttribute("data-active", "true");
  await page.mouse.move(0, 0);
  await expect.poll(() => hasDrawnPixels(canvas)).toBe(false);
  const idle = await card.screenshot({ scale: "css" });

  await card.hover({ position });
  await expect.poll(() => hasDrawnPixels(canvas)).toBe(true);
  await expect.poll(async () => {
    const hovered = await card.screenshot({ scale: "css" });
    return visiblePixelChanges(page, idle, hovered);
  }).toBeGreaterThan(500);

  await expect(card).toHaveCSS("width", "300px");
  await expect(card).toHaveCSS("height", "400px");
  await expect(card).toHaveCSS("border-radius", "24px");
  await expect(card).toHaveCSS("background-image", /^linear-gradient\(/);
});
