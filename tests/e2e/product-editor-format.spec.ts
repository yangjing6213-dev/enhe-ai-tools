import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(process.env.ENHE_ADMIN_VISUAL_FIXTURE !== "1", "Requires isolated read-only admin fixture.");
  await context.addCookies([{ name: "enhe_session", value: "fixture-only", url: baseURL! }]);
});

test("product copy has no emoji menu and preserves typed emoji in submitted form data", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const field = page.locator('textarea[name="content"]');
  await expect(field).toBeVisible();
  await field.fill("First\n\n  Second 👨‍👩‍👧‍👦");
  const root = field.locator("..");
  await expect(root.locator("summary")).toHaveCount(0);
  await expect(field).toHaveAccessibleName(/\S/);
  await expect(field).toHaveValue("First\n\n  Second 👨‍👩‍👧‍👦");
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("content"))).toBe("First\n\n  Second 👨‍👩‍👧‍👦");
  expect(await field.evaluate(node => getComputedStyle(node).fontFamily)).toContain("Segoe UI Emoji");
  const images = page.locator('input[name="existingScreenshots"]');
  expect(await images.count()).toBe(2);
  const before = await images.evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value));
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).getAll("existingScreenshots"))).toEqual(before);
  await expect(page.locator('input[name="screenshotFiles"]')).toHaveCount(0);
  await expect(page.getByText("详细介绍商品图", { exact: true })).toHaveCount(0);
});

for (const path of ["software", "online-tools", "skill-learning", "ai-skills", "ai-models", "comfyui-workflows", "ai-workflows"]) {
  test(`${path} creation exposes rich introductions and blank-name guidance`, async ({ page }) => {
    await page.goto(`/admin/${path}/new`, { waitUntil: "networkidle" });
    const content = page.locator('textarea[name="content"]');
    await expect(content).toBeVisible();
    await expect(content).toHaveAccessibleName(/\S/);
    const editor = page.locator(".rich-text-editor").filter({ has: content });
    await expect(editor.getByRole("button", { name: "代码块", exact: true })).toBeVisible();
    await expect(editor.getByLabel("插入图片或视频", { exact: true })).toHaveCount(1);
    await expect(page.locator('input[name="priceSpecName_0"]')).toHaveAttribute("placeholder", "留空自动使用工具名称");
    await expect(page.locator('input[name="screenshotFiles"]')).toHaveCount(0);
  });
}

test("product introduction inserts images and videos at the caret and blocks unfinished uploads", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/admin/upload", async route => {
    await pending;
    await route.fulfill({ json: { fileUrl: "/uploads/product-example.webp" } });
  });
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const content = page.locator('textarea[name="content"]');
  await content.fill("前文后文");
  await content.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(2, 2));
  const upload = page.getByLabel("插入图片或视频", { exact: true });
  await upload.setInputFiles({ name: "example.webp", mimeType: "image/webp", buffer: Buffer.from("local simulated image") });
  await expect(content).toHaveJSProperty("validationMessage", "请等待上传完成。");
  release();
  await expect(content).toHaveValue("前文\n\n![example.webp](/uploads/product-example.webp)\n\n后文");
  await expect(content).toHaveJSProperty("validationMessage", "");
  await page.unroute("**/api/admin/upload");
  await page.route("**/api/admin/upload", route => route.fulfill({ json: { fileUrl: "/uploads/product-example.mp4" } }));
  await content.evaluate(node => {
    const field = node as HTMLTextAreaElement;
    field.setSelectionRange(field.value.length, field.value.length);
  });
  await upload.setInputFiles({ name: "example.mp4", mimeType: "video/mp4", buffer: Buffer.from("local simulated video") });
  await expect(content).toHaveValue(/!video\[example.mp4\]\(\/uploads\/product-example.mp4\)/);
  await content.fill("console.log('ENHE');");
  await content.selectText();
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(content).toHaveValue("```\nconsole.log('ENHE');\n```");
  await content.fill("前文console.log('ENHE');后文");
  await content.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(2, 22));
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(content).toHaveValue("前文\n\n```\nconsole.log('ENHE');\n```\n\n后文");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("button", { name: "代码块", exact: true })).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(upload.locator("..")).toHaveCSS("background-color", await page.getByRole("button", { name: "代码块", exact: true }).evaluate(node => getComputedStyle(node).backgroundColor));
  const uploadedAndFormatted = await content.inputValue();
  expect(await content.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("content"))).toBe(uploadedAndFormatted);
  await page.screenshot({ path: test.info().outputPath("product-introduction-rich-editor.png"), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const editor = page.locator(".rich-text-editor").filter({ has: content });
  expect(await editor.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("video uploads block premature saves and bind the finished URL", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/admin/tool-video-upload", async route => {
    await pending;
    await route.fulfill({ json: { videoUrl: "/uploads/local-demo.mp4", message: "Local simulated upload complete" } });
  });
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  await page.locator('input[aria-label="本地上传视频 1"]').setInputFiles({ name: "local.mp4", mimeType: "video/mp4", buffer: Buffer.from("local fixture video") });
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  expect(await page.locator(".enhe-admin-tool-editor-form").evaluate(node => node.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true })))).toBe(false);
  release();
  await expect(page.locator('input[name="videoUrl"]')).toHaveValue("/uploads/local-demo.mp4");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
});

test("related copy editors preserve text and bound labels without emoji menus", async ({ page }) => {
  for (const [route, field, label] of [["tutorials/local-visual-tutorial", "content", "教程正文"], ["faqs/local-visual-faq", "answer", "答案"], ["changelogs/local-visual-changelog", "content", "更新内容"]]) {
    await page.goto(`/admin/${route}`, { waitUntil: "networkidle" });
    const input = page.locator(`textarea[name="${field}"]`);
    await expect(input).toBeVisible();
    await expect(input).toHaveAccessibleName(label);
    await input.fill("Hello ✅\n\n  Details 🚀");
    expect(await input.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get((node as HTMLTextAreaElement).name))).toBe("Hello ✅\n\n  Details 🚀");
    await expect(input.locator("..").locator("summary")).toHaveCount(0);
  }
});


test("rendered card copy preserves exact text, line breaks and emoji on desktop and mobile", async ({ page }) => {
  const copy = "Hello 👩🏽‍💻\n\n  First line ✅\n    Second line 👍🏽\n\n\nhttps://example.test/download";
  const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(ToolRichContent,{content:${JSON.stringify(copy)}})));`;
  const html = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  await page.goto("/admin", { waitUntil: "networkidle" });
  await page.locator("main").evaluate((node, markup) => {
    const probe = document.createElement("div");
    probe.id = "format-probe";
    probe.style.cssText = "width:100%;max-width:600px";
    probe.innerHTML = markup;
    document.body.append(probe);
  }, html);
  const text = page.locator("#format-probe .enhe-authored-text");
  expect(await text.textContent()).toBe(copy);
  await expect(text).toHaveCSS("white-space", "pre-wrap");
  await expect(text.locator("a")).toHaveAttribute("href", "https://example.test/download");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await text.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  expect(await text.textContent()).toBe(copy);

  const richCopy = "**Before**\n\n![产品图](/uploads/product-example.webp)\n\nMiddle\n\n!video[产品视频](/uploads/product-example.mp4)\n\n```js\nconsole.log('ENHE');\n```\n\nAfter";
  const richScript = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(ToolRichContent,{content:${JSON.stringify(richCopy)}})));`;
  const richHtml = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", richScript], { encoding: "utf8" });
  await page.route("**/api/uploads/product-example.webp", route => route.fulfill({ path: "public/images/home/flowing-menu/productivity.webp", contentType: "image/webp" }));
  await page.route("**/api/uploads/product-example.mp4", route => route.fulfill({ path: "tests/fixtures/forum-media-video.mp4", contentType: "video/mp4" }));
  await page.locator("#format-probe").evaluate((node, markup) => { node.innerHTML = markup; }, richHtml);
  const rich = page.locator("#format-probe .rich-text-content");
  await rich.scrollIntoViewIfNeeded();
  await expect(rich.locator("strong")).toHaveText("Before");
  await expect(rich.getByRole("img", { name: "产品图" })).toBeVisible();
  await expect.poll(() => rich.getByRole("img", { name: "产品图" }).evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(rich.locator("video[controls]")).toBeVisible();
  await expect(rich.locator("pre code")).toHaveText("console.log('ENHE');");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await rich.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
});
