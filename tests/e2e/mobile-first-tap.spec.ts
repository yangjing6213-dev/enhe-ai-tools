import { expect, test, type Page } from "@playwright/test";
import { parse } from "postcss";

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

// Removing JS methods alone doesn't disable Chromium's declarative popover action.
async function emulateOlderWebView(page: Page) {
  // Next's dev overlay requires ResizeObserver even when the app doesn't.
  await page.addInitScript(withoutResizeObserver => {
    window.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("button[popovertarget]")) {
        event.preventDefault();
      }
    }, true);
    for (const name of ["popover", "showPopover", "hidePopover", "togglePopover"]) {
      Reflect.deleteProperty(HTMLElement.prototype, name);
    }
    Reflect.deleteProperty(HTMLButtonElement.prototype, "popoverTargetElement");
    if (withoutResizeObserver) Reflect.deleteProperty(window, "ResizeObserver");
    const media = window.matchMedia.bind(window);
    window.matchMedia = query => {
      const list = media(/[<>]/.test(query) ? "not all" : query);
      Object.defineProperties(list, {
        addEventListener: { value: undefined, writable: true },
        removeEventListener: { value: undefined, writable: true },
      });
      return list;
    };
  }, process.env.PLAYWRIGHT_USE_PRODUCTION_SERVER === "1");
  await page.route("**/*.css*", async route => {
    const response = await route.fetch();
    const sheet = parse(await response.text());
    sheet.walkAtRules("media", rule => {
      if (/[<>]/.test(rule.params)) rule.remove();
    });
    sheet.walkRules(rule => {
      if (/:has\(|:popover-open/.test(rule.selector)) rule.remove();
    });
    await route.fulfill({ response, body: sheet.toString() });
  });
}

test.describe("legacy mobile engines", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const { path, width, trigger, panel, href } of [
    { path: "/software", width: 360, trigger: ".redesign-menu-trigger", panel: ".redesign-mobile-drawer", href: "/forum" },
    { path: "/en/software", width: 820, trigger: ".redesign-menu-trigger", panel: ".redesign-mobile-drawer", href: "/en/forum" },
    { path: "/", width: 390, trigger: ".site-floating-mobile-menu-toggle", panel: ".site-floating-mobile-menu", href: "/user#orders" },
    { path: "/", width: 375, trigger: ".redesign-menu-trigger", panel: ".redesign-mobile-drawer", href: "/software" },
  ]) {
    test(`early tap, dismissal and handoff on ${path} at ${width}px`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", err => errors.push(err.message));
      page.on("console", m => {
        if (m.type() === "error" && /hydrat|Minified React error/.test(m.text())) errors.push(m.text());
      });
      await page.setViewportSize({ width, height: 844 });
      await emulateOlderWebView(page);
      const release = await delayScripts(page);
      const button = page.locator(trigger);
      const menu = page.locator(panel);
      const close = panel === ".redesign-mobile-drawer" ? page.locator(".redesign-drawer-close") : button;
      try {
        await page.goto(path, { waitUntil: "commit" });
        await expect(button).toBeVisible();
        await expect(menu).toBeHidden();
        await button.tap();
        await expect(menu.locator(`a[href="${href}"]`)).toBeVisible({ timeout: 1500 });
        await close.tap();
        await expect(menu).toBeHidden();
        await button.tap();
        await expect(menu).toBeVisible();
      } finally {
        release();
      }
      await expect(button).not.toHaveAttribute("popovertarget", /.+/, { timeout: 15000 });
      await expect(button).toHaveAttribute("aria-expanded", "true");
      await expect(menu).toBeVisible();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await close.tap();
      await expect(menu).toBeHidden();
      if (path === "/") await expect(page.locator("#site-entry-notice-title")).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});

test.describe("WeChat WebView with inactive popover buttons", () => {
  test.use({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.42",
    storageState: { cookies: [], origins: [] },
  });

  test("switches menus before hydration and lets the announcement wait", async ({ page }) => {
    await page.addInitScript(() => {
      window.addEventListener("click", event => {
        if (event.target instanceof Element && event.target.closest("button[popovertarget]")) event.preventDefault();
      }, true);
    });
    const release = await delayScripts(page);
    const quick = page.locator(".site-floating-mobile-menu-toggle");
    const trigger = page.locator(".redesign-menu-trigger");
    const drawer = page.locator(".redesign-mobile-drawer");
    try {
      await page.goto("/", { waitUntil: "commit" });
      await quick.tap();
      await expect(page.locator('.site-floating-mobile-menu a[href="/user#notifications"]')).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(".site-floating-mobile-menu")).toBeHidden();
      await quick.tap();
      await trigger.tap();
      await expect(drawer).toBeVisible();
      await expect(quick).toBeHidden();
      await drawer.locator("summary").filter({ hasText: /^AI资源$/ }).tap();
      await expect(drawer.locator('a[href="/ai-trends"]')).toBeVisible();
      await drawer.locator("summary").filter({ hasText: /^支持$/ }).tap();
      await expect(drawer.locator('a[href^="/chat/invite/"]')).toHaveText("24/7在线支持");
      await expect(drawer.locator('a[href="/contact"]')).toBeVisible();
    } finally {
      release();
    }
    await expect(trigger).toHaveAttribute("aria-expanded", "true", { timeout: 15000 });
    await expect(drawer.locator('a[href="/ai-trends"]')).toBeVisible();
    await expect(drawer.locator('a[href^="/chat/invite/"]')).toBeVisible();
    await expect(drawer.locator('a[href="/contact"]')).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.locator(".redesign-drawer-close").tap();
    await expect(page.locator("#site-entry-notice-title")).toBeVisible();
  });
});
