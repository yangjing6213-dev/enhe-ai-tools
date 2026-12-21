import { test, expect, type Page } from "@playwright/test";

async function delayScripts(page: Page) {
  let resume!: () => void;
  const blocked = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await blocked;
    await route.continue();
  });
  return resume;
}

test("desktop Support works on the first click and stays open as scripts arrive", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const resume = await delayScripts(page);
  const nav = page.locator(".redesign-desktop-nav");
  const trigger = nav.getByRole("button", { name: "支持", exact: true });
  const contact = nav.getByRole("link", { name: "联系我们", exact: true });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await trigger.click();
    await expect(contact).toBeVisible({ timeout: 2000 });
    await expect(nav.getByRole("link", { name: "24/7在线支持" })).toBeVisible();
  } finally {
    resume();
  }
  await expect(page.locator(".redesign-menu-trigger[popovertarget]")).toHaveCount(0, { timeout: 15000 });
  await expect(contact).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(contact).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await contact.click();
  await expect(page.locator("main h1")).toHaveText("联系我们");
  expect(errors).toEqual([]);
});

test.describe("first desktop visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("a pending announcement waits for an early Support menu to close", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const resume = await delayScripts(page);
    const contact = page.locator(".redesign-desktop-nav").getByRole("link", { name: "Contact Us" });
    try {
      await page.goto("/en", { waitUntil: "commit" });
      await page.getByRole("button", { name: "Support", exact: true }).click();
      await expect(contact).toBeVisible();
    } finally {
      resume();
    }
    await expect(page.locator(".redesign-menu-trigger[popovertarget]")).toHaveCount(0, { timeout: 15000 });
    await expect(contact).toBeVisible();
    const notice = page.getByRole("dialog", { name: "Latest Site Announcement" });
    await expect(notice).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(contact).toBeHidden();
    await expect(notice).toBeVisible();
  });
});

test("support routes to the group invitation and localized contact page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/contact");
  await expect(page.locator(".redesign-desktop-nav button.redesign-nav-link").filter({ hasText: "支持" })).toBeVisible();
  await page.getByRole("button", { name: "支持", exact: true }).click();
  const dropdown = page.locator(".redesign-nav-menu-content");
  const group = dropdown.getByRole("link", { name: "24/7在线支持" });
  await expect(group).toHaveAttribute("href", /^\/chat\/invite\/[\w-]+$/);
  await expect(page.locator('main a[href^="/chat/invite/"]')).toHaveAttribute("href", (await group.getAttribute("href"))!);
  await expect(dropdown.getByRole("link", { name: "联系我们" })).toHaveAttribute("href", "/contact");
  await page.keyboard.press("Escape");
  await expect(page.locator("main h1")).toHaveText("联系我们");
  await expect(page.locator("main a[href^='tel:']")).toHaveCount(0);
  await page.locator('.redesign-header .redesign-language-link[lang="en"]:visible').click();
  await expect(page).toHaveURL(/\/en\/contact(?:\?|$)/);
  await expect(page.locator("main h1")).toHaveText("Contact Us");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator("main")).toContainText("27720250582");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test("the message button uses white text and glyph fill on the blue surface", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/contact");
  await page.locator(".customer-support-widget button.customer-support-launcher").click();
  const panel = page.locator("#customer-support-panel");
  await panel.locator(".divide-y button").first().click();
  await panel.getByRole("button", { name: "提交其他问题" }).click();
  const submit = panel.getByRole("button", { name: "发送留言" });
  await expect(submit).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(submit).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
});
