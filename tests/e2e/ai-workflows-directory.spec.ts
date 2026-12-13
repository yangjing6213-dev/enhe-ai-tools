import { expect, test } from "@playwright/test";

const routes = [
  {
    path: "/comfyui-workflows",
    locale: "zh",
    title: "ComfyUI AI 工作流",
    previewHeading: "工作流目录预览",
  },
  {
    path: "/en/comfyui-workflows",
    locale: "en",
    title: "ComfyUI AI workflows",
    previewHeading: "Workflow catalog preview",
  },
] as const;

for (const route of routes) {
  test(`${route.locale} ComfyUI workflow directory uses the workflow catalog`, async ({ page }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const response = await page.goto(route.path, { waitUntil: "load" });

      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: route.title, exact: true })).toBeVisible();
      await expect(page.locator('[data-catalog-kind="comfyui_workflow"]')).toBeVisible();
      await expect(page.getByRole("heading", { name: route.previewHeading, exact: true })).toBeVisible();
      await expect(page.locator('[data-content-status="UNVERIFIED"]')).toBeVisible();
    }
  });

  test(`${route.locale} ComfyUI workflow language switching stays on the directory`, async ({ page, context }) => {
    await page.route("**/api/analytics", (request) => request.fulfill({ status: 204 }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route.path, { waitUntil: "load" });

    const toggle = page.locator(".redesign-header .enhe-language-toggle:visible");
    const otherLocalePath = route.locale === "en" ? "/comfyui-workflows" : "/en/comfyui-workflows";
    await toggle.locator('a:not([aria-current="page"])').click();
    await expect(page).toHaveURL((url) => url.pathname === otherLocalePath);
    await expect(page.locator('[data-catalog-kind="comfyui_workflow"]')).toBeVisible();
    expect((await context.cookies()).find((cookie) => cookie.name === "enhe_locale")?.value).toBe(route.locale === "en" ? "zh" : "en");
  });
}

test("Projects and Resources remains an empty public directory", async ({ page }) => {
  const response = await page.goto("/projects-resources", { waitUntil: "load" });
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "项目与资料", exact: true })).toBeVisible();
  await expect(page.getByText("当前没有公开的项目或资料。", { exact: true })).toBeVisible();
});
