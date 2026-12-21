import { test, expect } from "@playwright/test";

test("support routes to the group invitation and localized contact page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/contact");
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
