import { expect, test, type Locator } from "@playwright/test";

// Product names can repeat. Verify exactly one active card at the expected offset.
async function trackReview(section: Locator) {
  const cards = section.locator(".redesign-home-review-card");
  const active = section.locator('[data-active="true"]');
  await expect(active).toHaveCount(1);
  const count = await cards.count();
  expect(count).toBeGreaterThan(1);
  const initial = await cards.evaluateAll(nodes => nodes.findIndex(node => node.getAttribute("data-active") === "true"));
  return async (steps: number) => {
    await expect(cards.nth((initial + steps) % count)).toHaveAttribute("data-active", "true");
    await expect(active).toHaveCount(1);
  };
}

for (const route of ["/", "/en"]) {
  test(`review carousel preserves early input on ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (/hydration|hydrated|did not match/i.test(message.text())) errors.push(message.text());
    });
    await page.clock.install();
    let release!: () => void;
    const scripts = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async request => {
      await scripts;
      await request.continue();
    });
    const section = page.locator(".redesign-home-reviews");
    const control = section.locator(".redesign-home-reviews-rotation");
    const track = section.locator(".redesign-home-reviews-track");
    let expectReview: (steps: number) => Promise<void>;
    try {
      await page.goto(route, { waitUntil: "commit" });
      expectReview = await trackReview(section);
      await section.focus();
      await page.keyboard.press("ArrowRight");
      await control.evaluate((button: HTMLButtonElement) => button.click());
      await section.dispatchEvent("pointerdown", { pointerId: 1, clientX: 70 });
    } finally {
      release();
    }
    await expect(control).toHaveAttribute("aria-pressed", "true");
    await expect(track).toHaveAttribute("aria-live", "polite");
    await expectReview(1);
    await expect(section).toHaveAttribute("data-motion-modality", "keyboard");
    await page.locator("header").first().dispatchEvent("pointerup", { pointerId: 1, clientX: 125 });
    await expectReview(0);
    await expect(section).toHaveAttribute("data-motion-modality", "pointer");
    await control.evaluate((button: HTMLButtonElement) => button.click());
    await expect(control).toHaveAttribute("aria-pressed", "false");
    await page.clock.fastForward(3_100);
    await expectReview(0);
    await page.locator("header a").first().focus();
    await expect(track).toHaveAttribute("aria-live", "off");
    await page.clock.fastForward(3_100);
    await expectReview(1);
    expect(errors).toEqual([]);
  });
}

test("review drags ending outside the carousel only resume with the matching pointer", async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const section = page.locator(".redesign-home-reviews");
  const track = section.locator(".redesign-home-reviews-track");
  const outside = page.locator("header").first();
  await expect(section.locator(".redesign-home-reviews-rotation")).toBeDisabled();
  const expectReview = await trackReview(section);
  await section.dispatchEvent("pointerdown", { pointerId: 4, clientX: 125 });
  await outside.dispatchEvent("pointerup", { pointerId: 4, clientX: 70 });
  await expectReview(1);
  await page.clock.fastForward(9_100);
  await expectReview(1);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(track).toHaveAttribute("aria-live", "off");
  await section.dispatchEvent("pointerdown", { pointerId: 4, clientX: 70 });
  await outside.dispatchEvent("pointerup", { pointerId: 4, clientX: 125 });
  await expectReview(0);
  await page.clock.fastForward(3_100);
  await expect(track).toHaveAttribute("aria-live", "polite");
  await page.clock.fastForward(3_000);
  await expect(track).toHaveAttribute("aria-live", "off");
  await page.clock.fastForward(3_100);
  await expectReview(1);

  await section.dispatchEvent("pointerdown", { pointerId: 5, clientX: 125 });
  await expect(track).toHaveAttribute("aria-live", "polite");
  await outside.dispatchEvent("pointerup", { pointerId: 6, clientX: 25 });
  await page.clock.fastForward(3_100);
  await expectReview(1);
  await outside.dispatchEvent("pointercancel", { pointerId: 5 });
  await expect(track).toHaveAttribute("aria-live", "off");
  await page.clock.fastForward(3_100);
  await expectReview(2);

  await section.dispatchEvent("pointerdown", { pointerId: 7, clientX: 125 });
  await expect(track).toHaveAttribute("aria-live", "polite");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(track).toHaveAttribute("aria-live", "off");
  await section.dispatchEvent("pointerdown", { pointerId: 8, clientX: 125 });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(track).toHaveAttribute("aria-live", "polite");
  await page.clock.fastForward(3_100);
  await expectReview(2);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(track).toHaveAttribute("aria-live", "off");
  await page.clock.fastForward(3_100);
  await expectReview(3);
});

test.describe("mobile review gestures", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("horizontal touch swipes change one review and vertical swipes still scroll", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const section = page.locator(".redesign-home-reviews");
    await expect(section.locator(".redesign-home-reviews-rotation")).toBeDisabled();
    const expectReview = await trackReview(section);
    const area = section.locator(".redesign-home-reviews-window");
    await area.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const { x, y } = await area.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    // A synthetic pointerup bypasses the browser's decision to cancel a gesture.
    const session = await page.context().newCDPSession(page);
    const swipe = async (dx: number, dy: number) => {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (const step of [0.15, 0.65, 1]) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ x: x + step * dx, y: y + step * dy }],
        });
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(-105, 0);
    await expectReview(1);
    const before = await page.evaluate(() => window.scrollY);
    await swipe(0, -105);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    await expectReview(1);
  });
});
