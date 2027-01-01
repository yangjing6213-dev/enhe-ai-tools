import { expect, test } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { demoPhotos, fingerprint, songOptions, type Letter } from "../../src/lib/words-2027/letter";

const path = "/online-tools/newyear-card";

test("photo letter previews fifteen local photos, ten lines and a replay without checkout", async ({ page, baseURL }) => {
  test.setTimeout(115_000);
  const errors: string[] = [];
  const orders: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/api/words-2027/")) orders.push(url.pathname);
    if (url.origin !== baseURL || route.request().method() !== "GET") return route.abort();
    await route.continue();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path, { timeout: 60_000 });
  await expect(page.locator("h1")).toHaveText("我特别想对你说");
  await expect(page.locator("h1 em")).toHaveText("我特别想");
  await expect(page.getByRole("heading", { name: "我特别想对你说 · 送给 TA 的私人放映票", exact: true })).toBeVisible();
  await expect(page.getByText(/我想对你说·私人放映厅.*情绪价值.*高级定制/)).toBeVisible();
  await expect(page.getByText("把你特别想对 TA 说的话，藏在这张电影票里。", { exact: true })).toBeVisible();
  await expect(page.locator(".wl-headline strong")).toHaveText("我特别想");
  await expect(page.locator(".wl-title")).toHaveText("对你说的话");
  await expect(page.locator(".wl-cinema span")).toHaveText("有效期：一辈子");
  await expect(page.locator(".wl-ticket")).not.toContainText("2027");
  await expect(page.getByText(/网站会员免费.*非会员每份 2 元/)).toBeVisible();
  await expect(page.getByText(/生成链接时才会上传/)).toBeVisible();
  await expect(page.locator(".wl-wall img").first()).toBeVisible({ timeout: 15_000 });
  const audio = page.locator(".wl-player audio");
  await expect(audio).toHaveJSProperty("loop", true);
  await expect(audio).toHaveJSProperty("muted", false);
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).duration)).toBeGreaterThan(35);
  await expect(page.locator('.wl-player [aria-label="暂停音乐"], .wl-player [role="status"]')).toBeVisible();
  await page.locator(".wl-intro").click({ position: { x: 5, y: 80 } });
  await expect(audio).toHaveJSProperty("paused", false);
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  const original = await audio.getAttribute("src");
  await page.getByLabel("送给谁", { exact: true }).fill("阿星");
  await page.getByLabel("你的署名", { exact: true }).fill("知夏");
  await expect(audio).toHaveAttribute("src", original!);
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"), page.getByRole("button", { name: /选择 15 张照片/ }).click(),
  ]);
  expect(picker.isMultiple()).toBe(true);
  await picker.setFiles(demoPhotos.map(name => "public" + name));
  await expect(page.getByText("15 / 15", { exact: true })).toBeVisible({ timeout: 20_000 });
  const caption = (index: number) => page.getByLabel("第 " + index + " 张照片的配文", { exact: true });
  await caption(1).fill("一起看过的晚霞");
  await page.getByLabel("填写英文配文", { exact: true }).click();
  await page.getByLabel("第 1 张照片的英文配文", { exact: true }).fill("We watched the sunset together.");
  await page.getByLabel("填写原文配文", { exact: true }).click();
  await caption(7).fill("第七张的笑脸");
  await caption(8).fill("我们的小路");
  const ticketPhoto = page.locator(".wl-headline figure > div");
  const coverPicker = page.getByRole("button", { name: "选择票面照片" });
  const seventh = await page.getByRole("button", { name: "替换照片 7", exact: true })
    .evaluate(el => (el as HTMLElement).style.backgroundImage);
  await coverPicker.click();
  await page.getByRole("button", { name: "将第 7 张设为票面" }).click();
  const matchesSelected = () => ticketPhoto.evaluate((el, expected) => (el as HTMLElement).style.backgroundImage === expected, seventh);
  await expect.poll(matchesSelected).toBe(true);
  await page.getByRole("button", { name: "移除照片 3", exact: true }).click();
  await expect.poll(matchesSelected).toBe(true);
  await expect(page.getByText("第 6 张", { exact: true })).toBeVisible();
  await expect(caption(6)).toHaveValue("第七张的笑脸");
  await page.getByRole("button", { name: "移除照片 6", exact: true }).click();
  await expect(page.getByText("第 1 张", { exact: true })).toBeVisible();
  await page.locator('input[accept^="image"]').setInputFiles(demoPhotos.slice(0, 2).map(file => "public" + file));
  await expect(page.getByText("15 / 15", { exact: true })).toBeVisible();
  await expect(caption(6)).toHaveValue("我们的小路");
  await expect(caption(15)).toHaveValue("");
  await page.getByRole("button", { name: "想说的话", exact: true }).click();
  await page.getByLabel("第 10 句想说的话").fill("一起去看海吧");
  await page.getByRole("button", { name: "配乐", exact: true }).click();
  const [first] = songOptions(readdirSync("public/words-2027/music"));
  expect(first.name).toBe("Shade - Josh Woodward");
  const preset = page.getByRole("button", { name: first.name + "（默认）" });
  await expect(preset).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "无音乐" }).click();
  await expect(audio).toHaveCount(0);
  await preset.click();
  await expect(audio).toHaveJSProperty("paused", false);
  // Some mobile file pickers return audio/mp3. Verify actual audio decoding too.
  const song = readFileSync("public" + decodeURIComponent(first.src));
  await page.locator('input[accept^="audio/mpeg"]').setInputFiles({
    name: "local.mp3", mimeType: "audio/mp3", buffer: song,
  });
  await expect(page.getByText("local.mp3", { exact: true })).toBeVisible();
  await expect(audio).toHaveAttribute("src", /^blob:/);
  // One second of silence. The site CSP allows blob URLs for playback, but not data URLs.
  const silence = Buffer.alloc(16_044);
  Buffer.from("52494646a43e000057415645666d74201000000001000100401f0000803e00000200100064617461803e0000", "hex").copy(silence);
  // The browser can decode a mislabeled WAV, but a paid share would reject it.
  await page.locator('input[accept^="audio/mpeg"]').setInputFiles({ name: "wrong.mp3", mimeType: "audio/mpeg", buffer: silence });
  await expect(page.getByText("音乐内容与文件格式不符，请重新选择。")).toBeVisible();
  await expect(page.getByText("local.mp3", { exact: true })).toBeVisible();
  await page.locator('input[accept^="audio/mpeg"]').setInputFiles({ name: "silence.wav", mimeType: "audio/wav", buffer: silence });
  await expect(page.getByText("silence.wav", { exact: true })).toBeVisible();
  await expect(audio).toHaveJSProperty("duration", 1);
  await expect(preset).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "全屏预览" }).click();
  const preview = page.getByRole("dialog");
  const ticket = preview.locator(".tear-ticket");
  await expect(ticket).toHaveAttribute("data-orientation", "vertical");
  await expect.poll(() => ticket.evaluate(el => el.clientWidth / el.clientHeight)).toBeGreaterThan(1.45);
  await expect(preview.locator(".wl-headline strong")).toHaveCSS("font-family", /^"?Microsoft YaHei/);
  const stub = await preview.locator(".wl-stub").boundingBox();
  if (!stub) throw new Error("Missing tear-off stub");
  const x = stub.x + stub.width / 3;
  const y = stub.y + stub.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 110, { steps: 10 });
  await page.mouse.up();
  await expect(preview.locator(".wl-dedication")).toHaveText("阿星：");
  const greeting = preview.locator(".wl-dedication");
  const text = preview.locator(".wl-rotate");
  const fontSize = await greeting.evaluate(el => getComputedStyle(el).fontSize);
  await expect(text).toHaveCSS("font-size", fontSize);
  await expect(text).toHaveCSS("background-color", /^rgba\(244, 63, 94, 0\.\d+\)$/);
  await expect.poll(() => preview.evaluate(el => {
    const name = el.querySelector(".wl-dedication")!.getBoundingClientRect();
    const words = el.querySelector(".wl-rotate")!.getBoundingClientRect();
    const colon = el.querySelector(".wl-colon")?.getBoundingClientRect();
    const centerY = words.top + words.height / 2;
    return name.right <= words.left && Math.abs(name.top + name.height / 2 - centerY) < 2
      && !!colon && Math.abs(colon.top + colon.height / 2 - centerY) < 1;
  })).toBe(true);
  await expect(preview.locator("audio")).toHaveJSProperty("paused", false);
  await expect(preview.locator("audio")).toHaveJSProperty("loop", true);
  await expect(preview.locator(".text-rotate-sr-only")).toHaveText("一起去看海吧", { timeout: 45_000 });
  await expect(text).toHaveCSS("font-size", fontSize);
  await expect(preview.locator(".wl-gallery")).toBeVisible({ timeout: 8_000 });
  await expect(preview.locator(".wl-gallery h2")).toHaveText("来自 知夏 的美好记忆");
  await expect(preview.getByText("一起看过的晚霞", { exact: true }).first()).toBeVisible();
  await expect(preview.getByText("第七张的笑脸", { exact: true })).toHaveCount(0);
  await expect(preview.locator(".wl-fold-piece").first()).toHaveCSS("color", "rgb(255, 255, 255)");
  await preview.getByRole("button", { name: "Switch to English" }).click();
  await expect(preview.locator(".wl-gallery h2")).toHaveText("Memories from 知夏");
  await expect(preview.getByText("We watched the sunset together.", { exact: true }).first()).toBeAttached();
  await preview.getByRole("button", { name: "切换至中文" }).click();
  await expect(preview.locator(".wl-gallery")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(preview.getByRole("link", { name: "恩禾 ENHE AI 官网" })).toBeVisible();
  await preview.getByText("再看一次").click();
  await expect(preview.getByLabel("撕开票根")).toBeVisible();
  await preview.getByRole("button", { name: "暂停音乐" }).click();
  await preview.getByRole("slider", { name: "音乐音量" }).press("End");
  await preview.getByText("返回编辑").click();
  await expect(audio).toHaveJSProperty("volume", 1);
  await expect(audio).toHaveJSProperty("paused", true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(orders).toEqual([]);
  expect(errors).toEqual([]);
});

// Exercise the real editor across redirects without creating users, orders or public links.
test("photo letter keeps drafts through login, charges once and restores a generated link on another device", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const [song] = songOptions(readdirSync("public/words-2027/music"));
  const result = await build({
    stdin: {
      contents: `
        import { createRoot } from "react-dom/client";
        import { LetterEditor } from "./src/components/words-2027/editor";
        const params = new URLSearchParams(location.search);
        createRoot(document.querySelector("#app")).render(<LetterEditor
          owner={params.has("guest") ? undefined : "mock-owner"}
          orderId={params.get("orderId") || undefined} resume={params.has("resume")}
          freeAccess={params.has("member")} songs={[${JSON.stringify(song)}]}/>);
      `,
      resolveDir: process.cwd(), loader: "tsx",
    },
    define: { "process.env": JSON.stringify({ NODE_ENV: "production" }) },
    format: "iife", bundle: true, write: false, outfile: "editor.js", jsx: "automatic", minify: true,
  });
  const link = "https://www.enhe-tech.com.cn" + path + "/share#" + "a".repeat(64);
  const requests: string[] = [];
  const shares: { letter: Letter; orderId?: string }[] = [];
  let confirmed = false;
  let existing = false;
  let newlyEligible = false;
  let checkout: { digest: string; paymentMethod: string } | undefined;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (value: string) => { document.body.dataset.copied = value; } },
    });
  });
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === path) return route.fulfill({
      contentType: "text/html; charset=utf-8",
      // The isolated editor needs the public layout's standards mode and globals.css box sizing.
      // Quirks mode matches distinct CSS module class names such as .h and .H.
      body: '<!doctype html><style>* { box-sizing: border-box }</style><link rel="stylesheet" href="/editor.css"><div id="app"></div><script src="/editor.js"></script>',
    });
    if (url.pathname === "/editor.js" || url.pathname === "/editor.css") return route.fulfill({
      contentType: url.pathname.endsWith(".js") ? "text/javascript" : "text/css",
      body: result.outputFiles.find(f => f.path.endsWith(url.pathname.slice(1)))!.text,
    });
    if (url.pathname === "/words-2027/enhe-logo.png" || url.pathname === song.src || demoPhotos.includes(url.pathname)) {
      return route.fulfill({ path: "public" + decodeURIComponent(url.pathname) });
    }
    if (url.pathname === "/login") return route.fulfill({
      contentType: "text/html", body: `<script>location.replace(${JSON.stringify(url.searchParams.get("returnTo"))})</script>`,
    });
    requests.push(request.method() + " " + url.pathname + url.search);
    if (url.pathname === "/api/words-2027/checkout") {
      checkout = request.postDataJSON();
      if (newlyEligible) return route.fulfill({ json: { free: true } });
      return route.fulfill({ json: { orderId: "mock-order", url: path + "?orderId=mock-order" } });
    }
    if (url.pathname === "/api/words-2027/share") {
      if (request.method() === "GET") return route.fulfill({ json: { url: existing ? link : null } });
      shares.push(request.postDataJSON());
      if (!confirmed) return route.fulfill({ status: 403, json: { error: "订单尚未支付" } });
      return route.fulfill({ json: { url: link } });
    }
    return route.abort();
  });
  async function prepare() {
    await page.getByLabel("送给谁", { exact: true }).fill("小夏");
    await page.locator('input[accept^="image"]').setInputFiles(demoPhotos.map(file => "public" + file));
    await expect(page.getByText("15 / 15", { exact: true })).toBeVisible({ timeout: 20_000 });
  }
  await page.goto(path + "?guest=1");
  await prepare();
  await expect(page.locator("#app dialog")).toHaveCount(1);
  await expect(page.locator("#app dialog")).toBeHidden();
  await page.getByRole("button", { name: "选择票面照片" }).click();
  await page.getByRole("button", { name: "将第 15 张设为票面" }).click();
  const lastCaption = page.getByLabel("第 15 张照片的配文", { exact: true });
  await lastCaption.fill("去看没看完的海");
  await page.getByRole("button", { name: /登录后生成/ }).click();
  await page.waitForURL(/resume=1/);
  await expect(page.getByLabel("送给谁", { exact: true })).toHaveValue("小夏");
  expect(requests).toEqual([]);
  await expect(lastCaption).toHaveValue("去看没看完的海");
  await page.getByLabel("支付方式").selectOption("wechat");
  await page.getByRole("button", { name: /支付 2 元/ }).click();
  await page.waitForURL(/orderId=mock-order/);
  await expect(page.getByLabel("送给谁", { exact: true })).toHaveValue("小夏");
  await expect(page.getByLabel("送给谁", { exact: true })).toBeDisabled();
  expect(checkout).toEqual({ paymentMethod: "wechat", digest: expect.stringMatching(/^[a-f0-9]{64}$/) });
  expect(shares).toHaveLength(0);
  const generate = page.getByRole("button", { name: "生成分享链接" });
  await generate.click();
  await expect(page.getByText("订单尚未支付")).toBeVisible();
  await expect(page.getByLabel("分享链接", { exact: true })).toHaveCount(0);
  const qr = page.getByRole("img", { name: "作品分享二维码" });
  const save = page.getByRole("link", { name: "保存二维码" });
  await expect(qr).toHaveCount(0);
  await expect(save).toHaveCount(0);
  confirmed = true;
  await generate.click();
  await expect(page.getByLabel("分享链接", { exact: true })).toHaveValue(link);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(qr).toBeVisible();
  await expect(qr).toHaveAttribute("src", /^data:image\/png;base64,/);
  const png = await qr.getAttribute("src");
  await expect(save).toHaveAttribute("href", png!);
  const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  expect(readFileSync(await download.path()).toString("base64")).toBe(png!.split(",")[1]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(requests.filter(r => r.includes("/checkout"))).toHaveLength(1);
  expect(shares).toHaveLength(2);
  expect(shares[1].orderId).toBe("mock-order");
  expect(shares[1].letter.coverIndex).toBe(14);
  expect(shares[1].letter.photoCaptions).toEqual([...Array(14).fill(""), "去看没看完的海"]);
  expect(shares[1].letter.song?.src).toMatch(/^data:audio\/mpeg;base64,/);
  expect(await fingerprint(shares[1].letter)).toBe(checkout!.digest);
  await page.getByRole("button", { name: "复制链接" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-copied", link);
  await expect(page.getByRole("link", { name: "打开作品" })).toHaveAttribute("href", link);
  existing = true;
  await page.goto(path + "?orderId=another-order");
  await expect(page.getByLabel("分享链接", { exact: true })).toHaveValue(link);
  expect(shares).toHaveLength(2);
  await expect(qr).toHaveAttribute("src", png!);
  expect(requests).toContain("GET /api/words-2027/share?orderId=another-order");
  await page.goto(path + "?member=1");
  await prepare();
  await expect(page.getByLabel("支付方式")).toHaveCount(0);
  await page.getByRole("button", { name: "免费生成分享链接" }).click();
  await expect(page.getByLabel("分享链接", { exact: true })).toHaveValue(link);
  await expect(qr).toHaveAttribute("src", png!);
  expect(shares).toHaveLength(3);
  expect(shares[2].orderId).toBeUndefined();
  expect(requests.filter(r => r.includes("/checkout"))).toHaveLength(1);
  // The user's entitlement can change while they are editing.
  newlyEligible = true;
  await page.goto(path);
  await prepare();
  await page.getByRole("button", { name: /支付 2 元/ }).click();
  await expect(page.getByLabel("分享链接", { exact: true })).toHaveValue(link);
  expect(shares).toHaveLength(4);
  expect(shares[3].orderId).toBeUndefined();
  expect(requests.filter(r => r.includes("/checkout"))).toHaveLength(2);
});


test("shared photo letter opens its selected cover and keeps playback state as the remaining photos stream in", async ({ page, baseURL }) => {
  const siteFonts: string[] = [];
  page.on("request", req => {
    if (new URL(req.url()).pathname.startsWith("/fonts/")) siteFonts.push(new URL(req.url()).pathname);
  });
  const token = "e".repeat(64);
  const [song] = songOptions(readdirSync("public/words-2027/music"));
  const first = {
    to: "小禾", from: "知夏", lines: Array(10).fill("你好"), coverIndex: 6, song,
    photos: demoPhotos.map((photo, i) => [0, 1, 6].includes(i) ? photo : ""),
  };
  const rest = { photos: demoPhotos.map((photo, i) => first.photos[i] ? "" : photo), song: null };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", route => {
    const req = route.request();
    return new URL(req.url()).origin === baseURL && req.method() === "GET" ? route.continue() : route.abort();
  });
  await page.addInitScript(({ first, rest }) => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname !== "/api/words-2027/open") return original(input, init);
      const request = new Request(input, init);
      Object.assign(window, { letterRequest: {
        method: request.method, accept: request.headers.get("Accept"), body: await request.json(),
      } });
      const line = (value: unknown) => new TextEncoder().encode(JSON.stringify(value) + "\n");
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(line(first));
          window.addEventListener("photos-ready", () => {
            controller.enqueue(line(rest));
            controller.close();
          }, { once: true });
        },
      });
      return new Response(body, { headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8", "X-Words-Music": "featured",
      } });
    };
  }, { first, rest });
  const wallPhotos = () => page.locator(".wl-wall img").evaluateAll(images =>
    Array.from(new Set(images.filter(img => (img as HTMLImageElement).naturalWidth).map(img => img.getAttribute("src")))).sort());
  await page.goto(path + "/share#" + token);
  await expect(page.locator(".wl-headline figure > div")).toHaveCSS("background-image", /07\.webp/, { timeout: 20_000 });
  expect(await page.evaluate(() => Reflect.get(window, "letterRequest"))).toEqual({
    method: "POST", accept: "application/x-ndjson", body: { token },
  });
  await expect.poll(wallPhotos).toEqual(first.photos.filter(Boolean));
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.locator(".wl-stub b").click();
  await page.getByRole("button", { name: "Pause slideshow" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("photos-ready")));
  await expect.poll(wallPhotos).toEqual(demoPhotos);
  expect(siteFonts).toEqual([]);
  await expect(page.getByRole("button", { name: "Resume slideshow" })).toBeVisible();
  await expect(page.locator(".wl-player audio")).toHaveAttribute("src", song.src);
});

test("a preloaded WeChat bridge starts music before photos arrive and preserves a manual pause", async ({ page, baseURL }) => {
  const [song] = songOptions(readdirSync("public/words-2027/music"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/words-2027/open") return route.fulfill({
      headers: { "X-Words-Music": "featured" },
      json: { to: "小禾", from: "知夏", photos: demoPhotos, lines: Array(10).fill("你好"), song },
    });
    if (url.pathname === "/open-letter") return route.fulfill({
      contentType: "text/html", body: '<a href="' + path + '/share#' + "b".repeat(64) + '">Open</a>',
    });
    return req.method() === "GET" ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    // Model an already injected WeChat bridge and a slow JSON body after the response headers.
    const json = Response.prototype.json;
    Response.prototype.json = async function () {
      if (this.url.endsWith("/api/words-2027/open")) {
        await new Promise(resolve => window.addEventListener("photos-ready", resolve, { once: true }));
      }
      return json.call(this);
    };
    let ready = false;
    Object.defineProperty(window, "WeixinJSBridge", { value: {
      invoke(method: string, _: unknown, done: (result: object) => void) {
        if (method !== "getNetworkType") return;
        setTimeout(() => { ready = true; done({ err_msg: "network_type:wifi" }); }, 80);
      },
    } });
    Object.defineProperty(HTMLMediaElement.prototype, "autoplay", { writable: true, value: false });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!ready) return Promise.reject(new DOMException("Not ready", "NotAllowedError"));
      return play.call(this);
    };
  });
  await page.goto("/open-letter");
  await page.getByRole("link", { name: "Open" }).click();
  const audio = page.locator(".wl-player audio");
  await expect(audio).toHaveCount(1, { timeout: 12_000 });
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  await expect(page.locator(".wl-ticket")).toHaveCount(0);
  await page.getByRole("button", { name: "暂停音乐" }).click();
  const paused = await audio.evaluate(el => (el as HTMLAudioElement).currentTime);
  await page.evaluate(() => window.dispatchEvent(new Event("photos-ready")));
  await expect(page.locator(".wl-ticket")).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event("WeixinJSBridgeReady")));
  await page.locator(".wl-stub b").click();
  await expect(page.locator(".wl-dedication")).toBeVisible();
  await expect(audio).toHaveJSProperty("paused", true);
  expect(await audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeCloseTo(paused, 1);
});

test("shared photo letter recovers an interrupted start on the first interaction", async ({ page, baseURL }) => {
  const [preset] = songOptions(readdirSync("public/words-2027/music"));
  const data = readFileSync("public" + decodeURIComponent(preset.src)).toString("base64");
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/words-2027/open") return route.fulfill({ json: {
      to: "阿星", from: "夏天", photos: demoPhotos, lines: Array(10).fill("你好"),
      song: { name: preset.name, src: "data:audio/mpeg;base64," + data },
    } });
    return request.method() === "GET" ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    // Simulate a browser that ignores native autoplay and interrupts the initial play request.
    Object.defineProperty(HTMLMediaElement.prototype, "autoplay", { writable: true, value: false });
    let interacted = false;
    window.addEventListener("pointerdown", () => { interacted = true; }, { capture: true, once: true });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement && !interacted) {
        if (this.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) this.dataset.retried = "true";
        return Promise.reject(new DOMException("Interrupted startup", "AbortError"));
      }
      return play.call(this);
    };
  });
  await page.goto(path + "/share#" + "a".repeat(64));
  const audio = page.locator(".wl-player audio");
  await expect(audio).toHaveAttribute("src", /^blob:/, { timeout: 20_000 });
  await expect(audio).toHaveAttribute("data-retried", "true");
  await expect(page.getByText("轻点画面播放音乐", { exact: true })).toBeVisible();
  await expect(audio).toHaveJSProperty("paused", true);
  await expect(audio).toHaveJSProperty("muted", false);
  await expect(audio).toHaveJSProperty("loop", true);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pause music" }).click();
  await page.locator(".wl-stub b").click();
  await expect(page.locator(".wl-dedication")).toBeVisible();
  await expect(audio).toHaveJSProperty("paused", true);
});

test("shared photo letter keeps the ENHE link through playback and uses a private access code", async ({ page, baseURL }) => {
  test.setTimeout(65000);
  const token = "f".repeat(64);
  const [song] = songOptions(readdirSync("public/words-2027/music"));
  const outbound: string[] = [];
  let opened = false;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== baseURL) return route.abort();
    if (url.search.includes(token) || url.pathname.includes(token)) outbound.push(url.pathname);
    if (url.pathname === "/api/words-2027/open") {
      expect(req.method()).toBe("POST");
      expect(req.postDataJSON()).toEqual({ token });
      opened = true;
      return route.fulfill({ json: {
        to: "阿星", from: "夏天", photos: demoPhotos, coverIndex: 6, song,
        lines: Array.from({ length: 10 }, (_, i) => "写给你的第" + (i + 1) + "句话"),
      } });
    }
    if (req.method() !== "GET") return route.abort();
    await route.continue();
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(path + "/share#" + token);
  const mark = page.getByRole("link", { name: "恩禾 ENHE AI 官网" });
  await expect(mark).toBeVisible({ timeout: 20000 });
  expect(opened).toBe(true);
  await expect(page.locator(".wl-headline figure > div")).toHaveCSS("background-image", /07\.webp/);
  await expect(mark).toHaveAttribute("href", "https://www.enhe-tech.com.cn/");
  await expect(mark).toHaveCSS("background-image", /enhe-logo\.png/);
  expect(await mark.evaluate(async el => {
    const image = new Image();
    image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
    await image.decode();
    return image.naturalWidth > 0;
  })).toBe(true);
  expect((await mark.boundingBox())?.width).toBeLessThanOrEqual(48);
  const audio = page.locator(".wl-player audio");
  await expect(audio).toHaveJSProperty("loop", true);
  await expect(audio).toHaveJSProperty("autoplay", true);
  const pause = page.getByRole("button", { name: "暂停音乐" });
  const blocked = page.getByText("轻点画面播放音乐", { exact: true });
  await expect(pause.or(blocked)).toBeVisible();
  if (await blocked.isVisible()) {
    await page.locator(".wl-intro").click({ position: { x: 5, y: 105 } });
  }
  await expect(audio).toHaveJSProperty("paused", false);
  await page.getByRole("button", { name: "暂停音乐" }).click();
  await expect(audio).toHaveJSProperty("paused", true);
  await page.locator(".wl-stub b").click();
  await expect(page.locator(".wl-dedication")).toHaveText("阿星：");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator(".text-rotate-sr-only")).toHaveText("写给你的第1句话");
  await expect(audio).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "切换至中文" }).click();
  await expect(mark).toBeVisible();
  await expect(audio).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "播放音乐" }).click();
  await expect(audio).toHaveJSProperty("paused", false);
  // A recipient who follows a same-site link can start playback without tapping the ticket.
  await page.route("**/open-letter", route => route.fulfill({
    contentType: "text/html", body: '<a href="' + path + '/share#' + token + '">Open</a>',
  }));
  await page.goto("/open-letter");
  await page.getByRole("link", { name: "Open" }).click();
  await expect(pause).toBeVisible({ timeout: 15000 });
  await expect.poll(() => audio.evaluate(el => (el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  expect(outbound).toEqual([]);
});
