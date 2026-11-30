import { execFileSync } from "node:child_process";
import { expect, test, type Locator } from "@playwright/test";
import { getRichTextMedia } from "../../src/lib/rich-text-media";

async function selectRange(surface: Locator, start: number, end: number) {
  await surface.evaluate((root, offsets) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const point = (offset: number) => {
      for (const node of nodes) {
        if (offset <= node.length) return { node, offset };
        offset -= node.length;
      }
      return { node: nodes[nodes.length - 1], offset: nodes[nodes.length - 1].length };
    };
    const first = point(offsets.start);
    const last = point(offsets.end);
    const range = document.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset);
    (root as HTMLElement).focus();
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    root.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  }, { start, end });
}

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(process.env.ENHE_ADMIN_VISUAL_FIXTURE !== "1", "Requires isolated read-only admin fixture.");
  await context.addCookies([{ name: "enhe_session", value: "fixture-only", url: baseURL! }]);
});

test("product copy has no emoji menu and preserves typed emoji in submitted form data", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const field = page.locator('textarea[name="content"]');
  const surface = page.locator(".rich-text-editor__surface");
  await expect(field).toBeHidden();
  await expect(surface).toBeVisible();
  await surface.fill("First\n\n  Second 👨‍👩‍👧‍👦");
  const root = field.locator("..");
  await expect(root.locator("summary")).toHaveCount(0);
  await expect(surface).toHaveAccessibleName(/\S/);
  await expect(field).toHaveValue("First\n\n  Second 👨‍👩‍👧‍👦");
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("content"))).toBe("First\n\n  Second 👨‍👩‍👧‍👦");
  expect(await surface.evaluate(node => getComputedStyle(node).fontFamily)).toContain("Segoe UI Emoji");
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
    await expect(content).toBeHidden();
    const editor = page.locator(".rich-text-editor").filter({ has: content });
    await expect(editor.getByRole("textbox")).toBeVisible();
    await expect(editor.getByRole("textbox")).toHaveAccessibleName(/\S/);
    await expect(editor.getByRole("button", { name: "代码块", exact: true })).toBeVisible();
    await expect(editor.getByLabel("插入图片或视频", { exact: true })).toHaveCount(1);
    await expect(page.locator('input[name="priceSpecName_0"]')).toHaveAttribute("placeholder", "留空自动使用工具名称");
    await expect(page.locator('input[name="screenshotFiles"]')).toHaveCount(0);
  });
}

test("product introduction inserts images and videos at the caret and blocks unfinished uploads", async ({ page }) => {
  await page.route("**/api/uploads/product-example.webp", route => route.fulfill({ path: "public/images/home/flowing-menu/productivity.webp", contentType: "image/webp" }));
  await page.route("**/api/uploads/product-example.mp4", route => route.fulfill({ path: "tests/fixtures/forum-media-video.mp4", contentType: "video/mp4" }));
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/admin/upload", async route => {
    await pending;
    await route.fulfill({ json: { fileUrl: "/uploads/product-example.webp" } });
  });
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const content = page.locator('textarea[name="content"]');
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("前文后文");
  await selectRange(surface, 2, 2);
  const upload = page.getByLabel("插入图片或视频", { exact: true });
  await upload.setInputFiles({ name: "example.webp", mimeType: "image/webp", buffer: Buffer.from("local simulated image") });
  expect(await page.locator(".enhe-admin-tool-editor-form").evaluate(node => node.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true })))).toBe(false);
  await expect(page.locator(".rich-text-editor").getByRole("alert")).toHaveText("请等待上传完成。");
  release();
  await expect(surface.getByRole("img", { name: "example.webp" })).toBeVisible();
  const imageCopy = await content.inputValue();
  expect(imageCopy).toContain("![example.webp](/uploads/product-example.webp)");
  expect(imageCopy.indexOf("前文")).toBeLessThan(imageCopy.indexOf("![example.webp]"));
  expect(imageCopy.indexOf("![example.webp]")).toBeLessThan(imageCopy.indexOf("后文"));
  await expect(surface).not.toContainText("![example.webp]");
  await expect(content).toHaveJSProperty("validationMessage", "");
  await page.unroute("**/api/admin/upload");
  await page.route("**/api/admin/upload", route => route.fulfill({ json: { fileUrl: "/uploads/product-example.mp4" } }));
  await surface.evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    (node as HTMLElement).focus();
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await upload.setInputFiles({ name: "example.mp4", mimeType: "video/mp4", buffer: Buffer.from("local simulated video") });
  await expect(content).toHaveValue(/!video\[example.mp4\]\(\/uploads\/product-example.mp4\)/);
  await expect(surface.locator("video[controls]")).toBeVisible();
  expect(getRichTextMedia(await content.inputValue()).map(item => ({ kind: item.kind, source: item.originalSrc }))).toEqual([
    { kind: "image", source: "/uploads/product-example.webp" },
    { kind: "video", source: "/uploads/product-example.mp4" },
  ]);
  // Code formatting starts from a fresh document rather than replacing noneditable media with Playwright's fill helper.
  await page.reload({ waitUntil: "networkidle" });
  await surface.fill("console.log('ENHE');");
  await surface.selectText();
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(content).toHaveValue("```\nconsole.log('ENHE');\n```");
  await expect(surface.locator("pre code")).toHaveText("console.log('ENHE');");
  await expect(surface).not.toContainText("```");
  await page.reload({ waitUntil: "networkidle" });
  await surface.fill("前文console.log('ENHE');后文");
  await selectRange(surface, 2, 22);
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(surface.locator("pre code")).toHaveText("console.log('ENHE');");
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

test("controlled English article content keeps visual formatting and news heading levels", async ({ page }) => {
  await page.goto("/admin/ai-news/new", { waitUntil: "networkidle" });
  const surface = page.getByRole("textbox", { name: "English content", exact: true });
  const field = page.locator('textarea[name="englishContent"]');
  await expect(field).toBeHidden();
  await surface.fill("Modern story");
  await surface.selectText();
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await surface.selectText();
  await page.getByRole("combobox", { name: "Font size", exact: true }).selectOption("24");
  await surface.selectText();
  await page.getByRole("combobox", { name: "Text background", exact: true }).selectOption("#dbeafe");
  await surface.selectText();
  page.once("dialog", dialog => void dialog.accept("https://example.test/news-source"));
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(surface).toHaveText("Modern story");
  await expect(surface.locator("a")).toHaveAttribute("href", "https://example.test/news-source");
  await expect(surface.locator("[style*='font-size']")).toHaveCSS("font-size", "24px");
  await expect(surface.locator("[style*='background-color']")).toHaveCSS("background-color", "rgb(219, 234, 254)");
  const saved = await field.inputValue();
  expect(saved).toContain("**");
  expect(saved).toContain("[[size=24]]");
  expect(saved).toContain("[[bg=#dbeafe]]");
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("englishContent"))).toBe(saved);

  await field.evaluate((node, content) => {
    (node as HTMLTextAreaElement).value = content;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }, `## Main heading\n\n### Detail heading\n\n${saved}`);
  await expect(surface.getByRole("heading", { name: "Main heading", level: 2 })).toBeVisible();
  await expect(surface.getByRole("heading", { name: "Detail heading", level: 3 })).toBeVisible();
  await expect(surface).not.toContainText("[[size=");
  await expect(surface.locator("a")).toHaveText("Modern story");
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
