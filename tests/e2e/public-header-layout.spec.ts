import { expect, test } from "@playwright/test";
import { getAuthSecret, signHeaderUserCookieValue } from "@/lib/auth-security";
import { headerUserCookieName } from "@/lib/header-user-cookie";

for (const route of ["/", "/en", "/software", "/en/software"]) {
  test(`phone header aligns the logo, controls and search on ${route}`, async ({ page }) => {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const header = page.locator(".redesign-header-inner");
    for (const width of [390, 320, 375, 380, 381, 414, 419, 420, 430, 767]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await header.evaluate(el => {
        const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
        const logo = box(".redesign-brand-mark");
        const menu = box(".redesign-menu-trigger");
        const language = box(".redesign-mobile-actions .redesign-language-switch");
        const theme = box(".redesign-mobile-actions .redesign-theme-switch");
        const search = box(".redesign-header-search");
        return {
          edges: [logo.left, innerWidth - theme.right],
          gaps: [language.left - menu.right, theme.left - language.right],
          logoGap: menu.left - logo.right,
          search: search.width ? [search.left, innerWidth - search.right] : [],
        };
      });
      const margin = width <= 380 ? 12 : 16;
      expect(layout.edges, `${width}px navigation`).toEqual([margin, margin]);
      expect(layout.gaps, `${width}px controls`).toEqual([5, 5]);
      expect(layout.logoGap).toBeGreaterThan(0);
      expect(layout.search).toEqual(route.endsWith("/software") ? [margin, margin] : []);
    }
  });
}

for (const [locale, signedIn] of [["zh", false], ["zh", true], ["en", false], ["en", true]] as const) {
  const language = locale === "zh" ? "Chinese" : "English";
  test(`${language} tablet navigation stays inside the header for ${signedIn ? "a long account name" : "guests"}`, async ({ page, baseURL }) => {
    if (signedIn) {
      const payload = Buffer.from(JSON.stringify({
        email: "visitor@example.com",
        nickname: "Alexandria Long Display Name",
        role: "user",
      })).toString("base64url");
      await page.context().addCookies([{
        name: headerUserCookieName,
        value: signHeaderUserCookieValue(payload, getAuthSecret()),
        url: baseURL!,
      }]);
    }

    await page.goto(locale === "zh" ? "/" : "/en");
    const header = page.locator(`.redesign-header[data-locale="${locale}"]`);
    const nav = header.locator(".redesign-desktop-nav-list");
    await expect(nav.locator(signedIn ? ".redesign-avatar-trigger" : ".redesign-login-link")).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });

    for (const width of [900, 901, 912, 1023, 1024, 1100, 1279, 1280, 1366, 1439, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await header.evaluate(el => {
        const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
        const inner = box(".redesign-header-inner");
        const logo = box(".redesign-brand-mark");
        const search = box(".redesign-header-search");
        const items = [...el.querySelectorAll(".redesign-desktop-nav-list > li")].map(li => li.getBoundingClientRect());
        return {
          fits: items.every((item, i) => item.width > 0 && item.right <= inner.right + 1 &&
            item.left >= (i ? items[i - 1].right : logo.right) - 1 &&
            (item.bottom <= search.top + 1 || item.left >= search.right - 1)),
          lastRight: items[items.length - 1].right,
          headerRight: inner.right,
        };
      });
      expect(layout.fits, `${width}px, last item ${layout.lastRight}, header ${layout.headerRight}`).toBe(true);
      expect(width - layout.lastRight, `${width}px right margin`).toBeCloseTo(24, 0);
    }
  });
}

test.describe("English public header layout", () => {
  for (const width of [900, 1024, 1100, 1280, 1366, 1440, 1600, 1920, 2087]) {
    test(`keeps search separate from the first navigation link at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/en", { waitUntil: "load" });

      const search = page.locator(".redesign-header[data-locale='en'] .redesign-header-search input");
      const firstNavLink = page.locator(".redesign-header[data-locale='en'] .redesign-desktop-nav-list a.redesign-nav-link").first();
      await expect(search).toBeVisible();
      await expect(firstNavLink).toHaveText("Home");
      const [searchBounds, linkBounds] = await Promise.all([search.boundingBox(), firstNavLink.boundingBox()]);
      expect(searchBounds).not.toBeNull();
      expect(linkBounds).not.toBeNull();
      expect(searchBounds!.width).toBeGreaterThanOrEqual(220);
      const overlaps = searchBounds!.x < linkBounds!.x + linkBounds!.width
        && searchBounds!.x + searchBounds!.width > linkBounds!.x
        && searchBounds!.y < linkBounds!.y + linkBounds!.height
        && searchBounds!.y + searchBounds!.height > linkBounds!.y;
      expect(overlaps).toBe(false);
      if (Math.abs(searchBounds!.y - linkBounds!.y) < 4) {
        expect(searchBounds!.x + searchBounds!.width + 16).toBeLessThanOrEqual(linkBounds!.x);
      }
    });
  }
});

test("forum editor actions use site blue and category dropdown has no arrow", async ({ page }) => {
  await page.goto("/en", { waitUntil: "load" });
  await page.evaluate(() => {
    const fixture = document.createElement("main");
    fixture.className = "forum-page";
    const realEditorButtonClasses = "rounded-lg border border-[var(--enhe-border,#d8d8d8)] px-2.5 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 bg-white text-[var(--enhe-text,#080808)] rich-text-editor__action";
    fixture.innerHTML = `<section class="forum-form-card"><button class="forum-primary-button">Primary</button><div class="rich-text-editor__toolbar"><button class="${realEditorButtonClasses}">Bold</button><button class="${realEditorButtonClasses}">Link</button><button class="${realEditorButtonClasses}">Inline code</button><button class="${realEditorButtonClasses}">Code block</button></div><label><span>Category</span><span class="forum-form-select-control"><select><option>Help</option></select></span></label></section>`;
    document.body.append(fixture);
  });

  const colors = await page.evaluate(() => ({
    primary: getComputedStyle(document.querySelector(".forum-primary-button")!).backgroundColor,
    actions: Array.from(document.querySelectorAll(".rich-text-editor__action"), (button) => ({
      background: getComputedStyle(button).backgroundColor,
      text: getComputedStyle(button).color,
    })),
    arrowContent: getComputedStyle(document.querySelector(".forum-form-select-control")!, "::after").content,
    selectAppearance: getComputedStyle(document.querySelector(".forum-form-select-control select")!).appearance,
  }));
  expect(colors.actions).toHaveLength(4);
  for (const action of colors.actions) {
    expect(action.background).toBe("rgb(4, 98, 194)");
    expect(action.text).toBe("rgb(255, 255, 255)");
  }
  expect(colors.primary).toBe("rgb(4, 98, 194)");
  expect(colors.arrowContent).toBe("none");
  expect(colors.selectAppearance).toBe("none");
});
