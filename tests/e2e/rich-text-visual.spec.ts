import { execFileSync } from "node:child_process";
import { expect, test, type Locator } from "@playwright/test";

test.beforeEach(async ({ context, baseURL }) => {
  test.skip(process.env.ENHE_ADMIN_VISUAL_FIXTURE !== "1", "Requires the isolated local admin fixture.");
  await context.addCookies([{ name: "enhe_session", value: "fixture-only", url: baseURL! }]);
});

async function selectText(surface: Locator, start: number, end: number) {
  await surface.evaluate((root, offsets) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const locate = (offset: number) => {
      for (const node of nodes) {
        if (offset <= node.length) return { node, offset };
        offset -= node.length;
      }
      return { node: nodes[nodes.length - 1], offset: nodes[nodes.length - 1].length };
    };
    const first = locate(offsets.start);
    const last = locate(offsets.end);
    const range = document.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset);
    (root as HTMLElement).focus();
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
  }, { start, end });
}

for (const route of ["/admin/software/local-visual-tool", "/admin/forum/local-visual-forum-post/edit", "/forum/new"]) {
  for (const width of [390, 1440]) {
    test(`editor controls sit below the content and stay still during formatting on ${route} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(route, { waitUntil: "networkidle" });
      const editor = page.locator(".rich-text-editor");
      const surface = editor.locator(".rich-text-editor__surface");
      const bold = editor.getByRole("button", { name: "加粗", exact: true });
      await surface.fill("静态编辑 ENHE");
      await surface.focus();
      await expect(surface).toBeFocused();
      await expect(surface).toHaveCSS("transform", "none");
      await surface.scrollIntoViewIfNeeded();
      const bounds = await surface.boundingBox();
      if (!bounds) throw new Error("The visible editor has no bounds.");
      const toolbar = editor.getByRole("toolbar", { name: "文字格式工具" });
      await expect(toolbar).toBeVisible();
      const toolbarBounds = await toolbar.boundingBox();
      expect(toolbarBounds?.y, "The formatting toolbar starts below the editing area").toBeGreaterThanOrEqual(bounds.y + bounds.height);
      await page.mouse.move(bounds.x + 8, bounds.y + 8);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(page.locator(".enhe-edge-effect")).toHaveCount(0);
      await bold.hover();
      await expect(bold).toHaveCSS("transform", "none");
      await page.mouse.down();
      try {
        await expect(bold).toHaveCSS("transform", "none");
        expect(await editor.evaluate(root => root.getAnimations({ subtree: true }).filter(animation => animation.playState === "running" || animation.pending).length)).toBe(0);
      } finally {
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
      await surface.selectText();
      await bold.click();
      expect(await surface.evaluate(root => {
        const firstText = document.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
        return firstText?.parentElement ? getComputedStyle(firstText.parentElement).fontWeight : null;
      })).toBe("700");
      await expect(page.locator('textarea[name="content"]')).toHaveValue("**静态编辑 ENHE**");
    });
  }
}

test("keeps text entry visible when hovering and typing", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/forum/new", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  const cursorImage = await page.request.get("/images/text-input-cursor.png");
  expect(cursorImage.ok()).toBe(true);
  expect(cursorImage.headers()["content-type"]).toContain("image/png");
  const title = page.locator('input[name="title"]');
  const content = page.locator(".rich-text-editor__surface");
  for (const field of [title, content]) {
    await field.hover();
    await expect(field).toHaveCSS("cursor", /\/images\/text-input-cursor\.png/);
  }

  await content.fill("输入颜色核对");
  const colors = await title.evaluate(node => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, text: style.color, caret: style.caretColor };
  });
  await expect(content).toHaveCSS("background-color", colors.background);
  await expect(content).toHaveCSS("color", colors.text);
  await expect(content).toHaveCSS("caret-color", colors.caret);

  await page.emulateMedia({ forcedColors: "active" });
  await expect(content).toHaveCSS("cursor", "text");
});

test("formats selected product text visually and saves the actual combined formatting", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  await expect(surface).toHaveAttribute("contenteditable", "true");
  await expect(field).toBeHidden();
  await surface.fill("Modern ENHE");
  await surface.selectText();
  await page.getByRole("button", { name: "加粗", exact: true }).click();
  await surface.selectText();
  await page.getByRole("combobox", { name: "字体大小", exact: true }).selectOption("24");
  await surface.selectText();
  await page.getByRole("combobox", { name: "文字背景", exact: true }).selectOption("#dbeafe");
  await surface.selectText();
  page.once("dialog", dialog => void dialog.accept("https://example.test/visual"));
  await page.getByRole("button", { name: "超链接", exact: true }).click();

  await expect(surface).toHaveText("Modern ENHE");
  await expect(surface.locator("a")).toHaveAttribute("href", "https://example.test/visual");
  await expect(surface.locator("a")).toHaveCSS("color", "rgb(4, 98, 194)");
  await expect(surface.locator("a")).toHaveCSS("-webkit-text-fill-color", "rgb(4, 98, 194)");
  const ink = await surface.evaluate(root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.textContent === "Modern ENHE") {
        const style = getComputedStyle(walker.currentNode.parentElement!);
        return { weight: style.fontWeight, size: style.fontSize };
      }
    }
    return null;
  });
  expect(ink).toEqual({ weight: "700", size: "24px" });
  await expect(surface.locator('[style*="background-color"]').first()).toHaveCSS("background-color", "rgb(219, 234, 254)");
  const saved = await field.inputValue();
  expect(saved).toContain("**");
  expect(saved).toContain("[[size=24]]");
  expect(saved).toContain("[[bg=#dbeafe]]");
  expect(saved).toContain("https://example.test/visual");
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("content"))).toBe(saved);

  const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(ToolRichContent,{content:${JSON.stringify(saved)}})));`;
  const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  await page.evaluate(html => {
    const node = document.createElement("section");
    node.id = "saved-rich-text-preview";
    node.innerHTML = html;
    document.body.append(node);
  }, markup);
  const preview = page.locator("#saved-rich-text-preview");
  await expect(preview).toHaveText("Modern ENHE");
  await expect(preview.locator("strong")).toHaveText("Modern ENHE");
  await expect(preview.locator("a")).toHaveAttribute("href", "https://example.test/visual");
  await expect(preview.locator('[style*="font-size"]')).toHaveCSS("font-size", "24px");
  await expect(preview.locator('[style*="background-color"]')).toHaveCSS("background-color", "rgb(219, 234, 254)");
});

test("existing rich content is displayed as formatting and untouched saved text keeps exact spacing", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const field = page.locator('textarea[name="content"]');
  const surface = page.locator(".rich-text-editor__surface");
  const original = "  **Existing**\n\n[[size=24]]Large[[/size]] [[bg=#dbeafe]]Marked[[/bg]]\n\n  Ending 👩🏽‍💻";
  await field.evaluate((node, value) => { (node as HTMLTextAreaElement).value = value; node.dispatchEvent(new Event("input", { bubbles: true })); }, original);
  await expect(surface.locator("strong")).toHaveText("Existing");
  await expect(surface).not.toContainText("[[size=");
  await expect(surface).not.toContainText("**Existing**");
  await expect(surface.locator('[style*="font-size"]')).toHaveCSS("font-size", "24px");
  await field.evaluate(node => {
    const form = (node as HTMLTextAreaElement).form!;
    form.addEventListener("submit", event => { event.preventDefault(); event.stopPropagation(); }, { once: true });
    form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
  });
  expect(await field.inputValue()).toBe(original);
});

test("code blocks and tables remain editable visual content", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  await surface.fill("console.log('ENHE');");
  await surface.selectText();
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(surface.locator("pre code")).toHaveText("console.log('ENHE');");
  await expect(surface.locator("pre code")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(surface.locator("pre code")).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
  await expect(surface).not.toContainText("```");
  await page.getByRole("button", { name: "插入表格", exact: true }).click();
  await expect(surface.locator("table")).toBeVisible();
  await surface.locator("td").first().fill("Edited cell");
  await expect(field).toHaveValue(/\| Edited cell \|/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await surface.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("image uploads preview through the admin media route and retain their original saved URL", async ({ page }) => {
  const original = "https://bucket.cos.region.myqcloud.com/files/visual.webp";
  await page.route("**/api/admin/upload", route => route.fulfill({ json: { fileUrl: original } }));
  await page.route("**/api/product-content-media**", route => route.fulfill({ path: "public/images/home/flowing-menu/productivity.webp", contentType: "image/webp" }));
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("BeforeAfter");
  await selectText(surface, 6, 6);
  await page.getByLabel("插入图片或视频", { exact: true }).setInputFiles({ name: "visual.webp", mimeType: "image/webp", buffer: Buffer.from("fixture upload") });
  const image = surface.getByRole("img", { name: "visual.webp" });
  await expect(image).toHaveAttribute("src", `/api/product-content-media?preview=1&src=${encodeURIComponent(original)}`);
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(surface).not.toContainText("![");
  const saved = await page.locator('textarea[name="content"]').inputValue();
  expect(saved).toContain(`![visual.webp](${original})`);
  expect(saved.indexOf("Before")).toBeLessThan(saved.indexOf("![visual.webp]"));
  expect(saved.indexOf("![visual.webp]")).toBeLessThan(saved.indexOf("After"));
  expect(saved).not.toContain("preview=1");
});

test("forum attachment insertion and removal update the visual editor", async ({ page }) => {
  await page.route("**/api/forum/media/visual-attachment", route => route.fulfill({ path: "public/images/home/flowing-menu/productivity.webp", contentType: "image/webp" }));
  await page.goto("/admin/forum/local-visual-forum-post/edit", { waitUntil: "networkidle" });
  const field = page.locator('textarea[name="content"]');
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("Forum introduction");
  await surface.click();
  await field.evaluate(node => node.dispatchEvent(new CustomEvent("rich-text-insert", { bubbles: true, detail: { text: "[[media:visual-attachment]]\n", media: { id: "visual-attachment", kind: "image", name: "Attachment preview" } } })));
  await expect(surface.getByRole("img", { name: "Attachment preview" })).toBeVisible();
  await expect(field).toHaveValue(/\[\[media:visual-attachment\]\]/);
  await field.evaluate(node => { const field = node as HTMLTextAreaElement; field.value = field.value.replace("[[media:visual-attachment]]", ""); field.dispatchEvent(new Event("input", { bubbles: true })); });
  await expect(surface.getByRole("img", { name: "Attachment preview" })).toHaveCount(0);
});

test("required content focuses the visible surface and pasted HTML stays inert text", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("");
  expect(await page.locator(".enhe-admin-tool-editor-form").evaluate(node => node.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true })))).toBe(false);
  await expect(page.locator(".rich-text-editor").getByRole("alert")).toHaveText("请填写内容。");
  await expect(surface).toBeFocused();
  await surface.evaluate(node => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", '<img src=x onerror="window.__visualPasteProbe=1">');
    clipboardData.setData("text/html", '<img src=x onerror="window.__visualPasteProbe=1">');
    node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  });
  await expect(surface).toContainText("<img src=x");
  await expect(surface.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __visualPasteProbe?: number }).__visualPasteProbe)).toBeUndefined();
  await surface.fill("");
  await surface.evaluate(node => {
    const dataTransfer = new DataTransfer();
    dataTransfer.setData("text/plain", '<img src=x onerror="window.__visualDropProbe=1">');
    dataTransfer.setData("text/html", '<img src=x onerror="window.__visualDropProbe=1">');
    node.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(surface).toContainText("<img src=x");
  await expect(surface.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __visualDropProbe?: number }).__visualDropProbe)).toBeUndefined();
});

test("the opt-in visual reply surface retains the site sticker picker and serialized insertion", async ({ page }) => {
  await page.goto("/admin/forum/local-visual-forum-post/edit", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("BeforeAfter");
  await expect(page.getByRole("button", { name: "插入表情", exact: true })).toHaveCount(0);
  // The admin fixture opts out; emulate the reply's tested opt-in without a database write.
  await surface.evaluate(node => { (node as HTMLElement).dataset.emojiPicker = "on"; (node as HTMLElement).blur(); });
  await selectText(surface, 6, 6);
  await page.getByRole("button", { name: "插入表情", exact: true }).click();
  const sticker = page.getByRole("dialog", { name: "选择站内表情" }).getByRole("button", { name: /^插入.+表情$/ }).first();
  await expect(sticker).toBeVisible();
  await sticker.click();
  await expect(page.locator('textarea[name="content"]')).toHaveValue(/^Before:[a-z0-9_-]+:After$/i);
  await expect(surface).toBeFocused();
});

test("a selected font size applies to text typed at a collapsed caret", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  await surface.fill("Start ");
  await surface.press("End");
  await page.getByRole("combobox", { name: "字体大小", exact: true }).selectOption("24");
  await surface.pressSequentially("New");
  await expect(surface.locator('[style*="font-size"]')).toHaveCSS("font-size", "24px");
  await expect(page.locator('textarea[name="content"]')).toHaveValue("Start [[size=24]]New[[/size]]");
});

test("selecting all and deleting removes text and inserted images and videos", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  const content = "Before\n\n![Image](/uploads/visual.webp)\n\n!video[Video](/uploads/visual.webm)";
  await field.evaluate((node, value) => { (node as HTMLTextAreaElement).value = value; node.dispatchEvent(new Event("input", { bubbles: true })); }, content);
  await expect(surface.locator("img")).toHaveCount(1);
  await expect(surface.locator("video")).toHaveCount(1);
  await surface.focus();
  await surface.press("ControlOrMeta+A");
  await surface.press("Backspace");
  await expect(surface.locator("img, video")).toHaveCount(0);
  await expect(field).toHaveValue("");
  await surface.pressSequentially("Replacement");
  await expect(field).toHaveValue("Replacement");
  await field.evaluate((node, value) => { (node as HTMLTextAreaElement).value = value; node.dispatchEvent(new Event("input", { bubbles: true })); }, content);
  await surface.focus();
  await surface.press("ControlOrMeta+A");
  await surface.pressSequentially("Typed replacement");
  await expect(surface.locator("img, video")).toHaveCount(0);
  await expect(field).toHaveValue("Typed replacement");
});

test("partial selections retain their surrounding text when inserting inline code or a code block", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  const original = "前文console.log('ENHE');后文";
  await surface.fill(original);
  await selectText(surface, 2, 22);
  await page.getByRole("button", { name: "行内代码", exact: true }).click();
  await expect(surface.locator("p code")).toHaveText("console.log('ENHE');");
  await expect(field).toHaveValue("前文`console.log('ENHE');`后文");
  await field.evaluate((node, value) => { (node as HTMLTextAreaElement).value = value; node.dispatchEvent(new Event("input", { bubbles: true })); }, original);
  await selectText(surface, 2, 22);
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await expect(surface.locator("pre code")).toHaveText("console.log('ENHE');");
  await expect(surface.locator("pre code")).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
  await expect(field).toHaveValue("前文\n\n```\nconsole.log('ENHE');\n```\n\n后文");
  const saved = await field.inputValue();
  const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {ToolRichContent} from './src/components/tool-rich-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(ToolRichContent,{content:${JSON.stringify(saved)}})));`;
  const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  await page.evaluate(html => { const preview = document.createElement("section"); preview.id = "partial-code-preview"; preview.innerHTML = html; document.body.append(preview); }, markup);
  const preview = page.locator("#partial-code-preview");
  await expect(preview.locator("p").first()).toHaveText("前文");
  await expect(preview.locator("pre code")).toHaveText("console.log('ENHE');");
  await expect(preview.locator("pre code")).toHaveCSS("-webkit-text-fill-color", "rgb(255, 255, 255)");
  await expect(preview.locator("p").last()).toHaveText("后文");
});

test("formatting paragraphs as code keeps one intentional blank line through publication", async ({ page }) => {
  await page.goto("/admin/software/local-visual-tool", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  const source = "第一段提示词。\n\n第二段提示词。\n第三行。";
  await field.evaluate((node, value) => {
    (node as HTMLTextAreaElement).value = value;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }, source);
  await surface.selectText();
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  const saved = "```\n" + source + "\n```";
  await expect(field).toHaveValue(saved);
  expect(await surface.locator("pre code").textContent()).toBe(source);
  expect(await field.evaluate(node => new FormData((node as HTMLTextAreaElement).form!).get("content"))).toBe(saved);

  const script = `import React from 'react'; import {renderToStaticMarkup} from 'react-dom/server'; import {RichTextContent} from './src/components/rich-text-content.tsx'; globalThis.React=React; process.stdout.write(renderToStaticMarkup(React.createElement(RichTextContent,{content:${JSON.stringify(saved)}})));`;
  const markup = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" });
  await page.evaluate(html => {
    const preview = document.createElement("section");
    preview.id = "saved-code-block-preview";
    preview.innerHTML = html;
    document.body.append(preview);
  }, markup);
  expect(await page.locator("#saved-code-block-preview pre code").textContent()).toBe(source);
});

test("pasting in a forum code block preserves literal text and line breaks", async ({ page }) => {
  await page.goto("/admin/forum/local-visual-forum-post/edit", { waitUntil: "networkidle" });
  const surface = page.locator(".rich-text-editor__surface");
  const field = page.locator('textarea[name="content"]');
  const pasted = "\tconst html = '<tag>';\n\n\n  **literal**  ";
  await surface.fill("Example:");
  await surface.selectText();
  await page.getByRole("button", { name: "代码块", exact: true }).click();
  await surface.evaluate((node, value) => {
    (node as HTMLElement).focus();
    const code = node.querySelector("pre code")!;
    const range = document.createRange();
    range.selectNodeContents(code);
    range.collapse(false);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "\n" + value);
    node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }, pasted);
  await expect(field).toHaveValue("```\nExample:\n" + pasted + "\n```");
  await expect(surface.locator("pre")).toHaveCount(1);
  await expect(surface.locator("pre strong")).toHaveCount(0);
});
