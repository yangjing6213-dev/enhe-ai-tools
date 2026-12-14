import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function delayScripts(page: Page) {
  let release!: () => void;
  const scripts = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await scripts;
    await route.continue();
  });
  return release;
}

for (const { path, trigger, panel, destination } of [
  { path: "/", trigger: ".redesign-menu-trigger", panel: ".redesign-mobile-drawer", destination: "/software" },
  { path: "/software", trigger: ".site-floating-mobile-menu-toggle", panel: ".site-floating-mobile-menu", destination: "/user#orders" },
]) {
  test(`first tap opens ${trigger} before the page scripts arrive and stays open`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error" && /hydrat/i.test(message.text())) errors.push(message.text());
    });
    const release = await delayScripts(page);
    const button = page.locator(trigger);
    const menu = page.locator(panel);
    try {
      await page.goto(path, { waitUntil: "commit" });
      await expect(button).toBeVisible();
      await expect(menu).toBeHidden();
      await button.tap();
      await expect(menu).toBeVisible({ timeout: 2000 });
      await expect(menu.locator(`a[href="${destination}"]`)).toBeVisible();
    } finally {
      release();
    }

    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 15000 });
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await button.tap();
    await expect(menu).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test.describe("first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("switching from quick links to navigation does not trigger the notice mid-tap", async ({ page }) => {
    const release = await delayScripts(page);
    const links = page.locator(".site-floating-mobile-menu-toggle");
    const menu = page.locator(".redesign-menu-trigger");
    try {
      await page.goto("/", { waitUntil: "commit" });
      await links.tap();
    } finally {
      release();
    }
    await expect(links).toHaveAttribute("aria-expanded", "true", { timeout: 15000 });
    const box = await menu.boundingBox();
    if (!box) throw new Error("Missing navigation button");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.up();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(links).toHaveAttribute("aria-expanded", "false");
    await page.locator(".redesign-drawer-close").tap();
    await expect(page.getByRole("dialog", { name: "本站最新公告通知" })).toBeVisible();
  });

  for (const trigger of [".redesign-menu-trigger", ".site-floating-mobile-menu-toggle"]) {
    test(`the entry notice waits for ${trigger} to close`, async ({ page }) => {
      const release = await delayScripts(page);
      const button = page.locator(trigger);
      try {
        await page.goto("/en", { waitUntil: "commit" });
        await button.tap();
      } finally {
        release();
      }
      await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 15000 });
      const close = trigger === ".redesign-menu-trigger" ? page.locator(".redesign-drawer-close") : button;
      await close.tap({ timeout: 3000 });
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await expect(page.getByRole("dialog", { name: "Latest Site Announcement" })).toBeVisible();
    });
  }
});
