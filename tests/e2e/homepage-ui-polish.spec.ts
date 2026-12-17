import { expect, test, type Page } from "@playwright/test";
import { getAuthSecret, signHeaderUserCookieValue } from "@/lib/auth-security";
import { headerUserCookieName } from "@/lib/header-user-cookie";

test.use({ serviceWorkers: "block" });

async function installLoopbackOnlyGuard(page: Page) {
  const rejectedOrigins: string[] = [];
  const port = process.env.PORT ?? "3000";
  const localOrigins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);

  await page.route("**/*", async (route) => {
    const origin = new URL(route.request().url()).origin;
    if (localOrigins.has(origin)) {
      await route.continue();
      return;
    }
    rejectedOrigins.push(origin);
    await route.abort();
  });

  return rejectedOrigins;
}

test("mini orbits stay clear of home content and respect motion and theme preferences", async ({ page }) => {
  await installLoopbackOnlyGuard(page);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const orbits = page.locator(".home-mini-orbit");
  await expect(orbits).toHaveCount(2);
  await expect(page.locator(".redesign-home-review-card:visible")).toHaveCount(1);
  await expect(page.locator(".redesign-home-review-card:visible")).toHaveAttribute("data-active", "true");
  await expect(page.locator(".redesign-home-review-card:visible")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.locator(".redesign-home-product-content")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  for (const orbit of await orbits.all()) {
    await expect(orbit).toHaveAttribute("aria-hidden", "true");
    await expect(orbit).toHaveCSS("pointer-events", "none");
    await expect(orbit.locator("span")).not.toHaveCSS("animation-name", "none");
  }
  for (const width of [1440, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const [blue, gold] = await orbits.evaluateAll(nodes => nodes.map(node => {
      const { left, right } = node.getBoundingClientRect();
      return { left, right };
    }));
    const product = await page.locator(".redesign-home-product-content").boundingBox();
    const review = await page.locator('.redesign-home-review-card[data-active="true"]').boundingBox();
    expect(blue.left).toBeGreaterThan(product!.x + product!.width);
    expect(blue.right).toBeLessThan(width);
    expect(gold.left).toBeGreaterThan(0);
    expect(gold.right).toBeLessThan(review!.x);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(orbits.first()).toBeVisible();
  await expect(orbits.first().locator("span")).toHaveCSS("animation-name", "none");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".home-mini-orbit:visible")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(orbits.last()).toBeVisible();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(page.locator(".home-mini-orbit:visible")).toHaveCount(0);
});

for (const path of ["/", "/en"]) {
  test(`${path} homepage title never shows a black fallback`, async ({ page }) => {
    await installLoopbackOnlyGuard(page);
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), `${path} homepage status`).toBe(200);
    const titleLines = page.locator(".redesign-home-hero h1 > span.masked-heading");
    await expect(titleLines).toHaveCount(2);

    const earlyPaint = await titleLines.evaluateAll((elements) => elements.map((element) => {
      const measure = element.querySelector<HTMLElement>(".masked-heading__measure");
      return {
        fallbackEnabled: element.hasAttribute("data-initial-fallback"),
        textureReady: element.hasAttribute("data-mask-ready"),
        measureColor: measure ? getComputedStyle(measure).color : null,
      };
    }));

    expect(earlyPaint.every((item) =>
      !item.fallbackEnabled && item.measureColor === "rgba(0, 0, 0, 0)"
    ), `${path} has no visible black fallback: ${JSON.stringify(earlyPaint)}`).toBe(true);
  });
}

test("homepage polish stays readable, responsive, and interactive without external services", async ({ page }) => {
  test.setTimeout(180_000);

  if (process.env.DATABASE_URL?.trim()) {
    throw new Error("Homepage UI checks require an unset DATABASE_URL.");
  }

  const rejectedOrigins = await installLoopbackOnlyGuard(page);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const port = process.env.PORT ?? "3000";
  await page.context().addCookies([{
    name: "enhe_locale",
    value: "zh",
    url: `http://127.0.0.1:${port}`,
  }]);

  const homepageResponse = await page.goto("/", { waitUntil: "load" });
  expect(homepageResponse?.status(), "homepage response").toBe(200);

  for (const width of [1440, 1024, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });

    const brand = page.locator(".redesign-brand-lockup");
    const brandLabel = page.locator(".redesign-header[data-home='true'] .redesign-brand-label");
    const hero = page.locator(".redesign-home-hero");
    const mobileCards = hero.locator(".redesign-home-mobile-cards");
    await expect(brand).toBeVisible();
    await expect(brandLabel).toHaveCount(0);
    await expect(hero.locator("h1")).toHaveAttribute("aria-label", "AI一站式平台 创造未来 改变生活");
    const heroTitleLines = hero.locator("h1 > span.masked-heading");
    await expect(heroTitleLines).toHaveCount(2);
    await expect(heroTitleLines.nth(0).locator(".masked-heading__measure")).toHaveText("AI一站式平台");
    await expect(heroTitleLines.nth(1).locator(".masked-heading__measure")).toHaveText("创造未来改变生活");
    await expect(heroTitleLines.locator(".masked-heading__source")).toHaveCount(2);
    await expect(page.locator(".redesign-footer .redesign-home-brand-value-cta")).toHaveCount(0);
    await expect(hero.locator(".redesign-home-hero-inner")).toHaveCSS(
      "text-align",
      width < 768 ? "left" : "center",
    );
    if (width < 768) {
      await expect(hero).not.toHaveCSS("background-image", "none");
      await expect(hero.locator(".redesign-home-mobile-title")).toBeVisible();
      await expect(hero.locator(".redesign-home-animated-line").first()).toBeHidden();
      await expect(mobileCards).toBeVisible();
    } else {
      await expect(hero).toHaveCSS("background-image", "none");
      await expect(hero.locator(".redesign-home-mobile-title")).toHaveCSS("display", "none");
      await expect(mobileCards).toHaveCSS("display", "none");
    }
    const heroColor = await hero.evaluate((element) => getComputedStyle(element).color);
    const expectedHeroTextColor = width < 768 ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)";
    expect(heroColor).toBe(expectedHeroTextColor);
    const expectedNeutralTextColor = "rgb(0, 0, 0)";
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const brandWidth = (await brand.boundingBox())?.width ?? 0;
    if (width < 360) {
      expect(brandWidth).toBeGreaterThan(width * 0.35);
      expect(brandWidth).toBeLessThanOrEqual(width * 0.4);
    } else {
      expect(brandWidth).toBe(width < 420 ? 152 : 200);
    }

    if (width < 768) {
      const layout = await page.locator(".redesign-header-inner").evaluate((inner) => {
        const rect = (selector: string) => {
          const element = inner.querySelector<HTMLElement>(selector);
          if (!element) throw new Error(`Missing mobile header element: ${selector}`);
          const { x, width, right } = element.getBoundingClientRect();
          return { x, width, right };
        };
        const languageSwitch = Array.from(
          inner.querySelectorAll<HTMLElement>(".redesign-language-switch"),
        ).find((element) => element.getBoundingClientRect().width > 0);
        if (!languageSwitch) throw new Error("The mobile language switch is missing.");
        const languageRect = languageSwitch.getBoundingClientRect();
        return {
          innerRight: inner.getBoundingClientRect().right,
          brand: rect(".redesign-brand-region"),
          logo: rect(".redesign-brand-mark"),
          actions: rect(".redesign-mobile-actions"),
          menu: rect(".redesign-menu-trigger"),
          language: {
            x: languageRect.x,
            width: languageRect.width,
            right: languageRect.right,
          },
        };
      });
      expect(
        layout.actions.right,
        `mobile header controls stay inside the header at ${width}px: ${JSON.stringify(layout)}`,
      ).toBeLessThanOrEqual(
        layout.innerRight + 1,
      );
      await page.locator(".redesign-menu-trigger").click();
      await expect(page.locator(".redesign-mobile-drawer .theme-toggle")).toHaveCount(0);
      await page.locator(".redesign-drawer-close").click();
    }

    await expect(page.locator(".redesign-home-feature-card")).toHaveCount(0);
    const featureCards = page.locator(".redesign-home-feature-folder");
    await expect(featureCards).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      for (const borderProperty of ["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"]) {
        await expect(featureCards.nth(index)).toHaveCSS(borderProperty, "0px");
      }
    }

    const productHeading = page.locator(".redesign-home-products-heading h2");
    if (width < 768) {
      await expect(page.locator(".redesign-home-products")).toBeHidden();
    }
    await expect(productHeading).toHaveCSS("text-align", "center");
    if (width === 1440) {
      const logo = (await page.locator(".redesign-header .redesign-brand-mark").boundingBox())!;
      const search = (await page.locator(".redesign-header-search input").boundingBox())!;
      const centerDelta = (logo.y + logo.height / 2) - (search.y + search.height / 2);
      expect(Math.abs(centerDelta), `Logo minus search centerline: ${centerDelta}px`).toBeLessThanOrEqual(2);
    }
    const matchedHomeFontSizes = await page.evaluate(() => {
      const fontSize = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) throw new Error(`Missing homepage typography element: ${selector}`);
        return getComputedStyle(element).fontSize;
      };
      return {
        productEyebrow: fontSize(".redesign-home-products-eyebrow"),
        reviewsHeading: fontSize(".redesign-home-reviews-inner h2"),
        productHeading: fontSize(".redesign-home-products-heading h2"),
        heroSubtitle: fontSize(".redesign-home-subtitle"),
      };
    });
    expect(matchedHomeFontSizes.productEyebrow).toBe(matchedHomeFontSizes.reviewsHeading);
    expect(matchedHomeFontSizes.productHeading).toBe(matchedHomeFontSizes.heroSubtitle);
    const headingDoesNotOverflow = await productHeading.evaluate((element) =>
      element.scrollWidth <= element.clientWidth,
    );
    expect(headingDoesNotOverflow, `product heading stays within its section at ${width}px`).toBe(true);
    await expect(page.locator(".redesign-home-product-counter")).toHaveCount(0);
    await expect(page.locator(".redesign-home-product-stage [aria-live='polite'][aria-atomic='true']")).toHaveCount(1);

    if (width >= 768) {
      const productArrowAlignment = await page.evaluate(() => {
        const controls = document.querySelector<HTMLElement>(".redesign-home-product-controls");
        const card = document.querySelector<HTMLElement>(".redesign-home-product-media-frame");
        const arrows = controls?.querySelectorAll<HTMLElement>(".redesign-home-product-control");
        const previous = arrows?.[0];
        const next = arrows?.[1];
        if (!previous || !next || !card) throw new Error("The product card or side arrows are missing.");
        const previousRect = previous.getBoundingClientRect();
        const nextRect = next.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        return Math.abs(
          previousRect.top + previousRect.height / 2 - (cardRect.top + cardRect.height / 2),
        ) <= 8 && previousRect.right <= cardRect.left && nextRect.left >= cardRect.right;
      });
      expect(productArrowAlignment, `product arrows sit outside and center on the cover at ${width}px`).toBe(true);
      const currentProductTitle = page.locator('[data-product-current="true"] .redesign-home-product-detail h3');
      const initialProductTitle = await currentProductTitle.textContent();
      await page.locator(".redesign-home-product-control").nth(1).click();
      await expect.poll(() => currentProductTitle.textContent()).not.toBe(initialProductTitle);
      await page.locator(".redesign-home-product-control").nth(0).click();
      await expect.poll(() => currentProductTitle.textContent()).toBe(initialProductTitle);
    }

    const reviews = page.locator(".redesign-home-reviews");
    await reviews.scrollIntoViewIfNeeded();
    await reviews.hover();
    await expect(reviews.getByRole("heading", { name: "用户评价" })).toBeVisible();
    const reviewHeadingSize = await page.evaluate(() => {
      const productHeading = document.querySelector<HTMLElement>(".redesign-home-products-eyebrow");
      const reviewHeading = document.querySelector<HTMLElement>(".redesign-home-reviews-heading-row h2");
      if (!productHeading || !reviewHeading) throw new Error("A homepage section heading is missing.");
      const typography = (element: HTMLElement) => {
        const style = getComputedStyle(element);
        return { size: style.fontSize, weight: style.fontWeight, spacing: style.letterSpacing, family: style.fontFamily, color: style.color };
      };
      return [typography(productHeading), typography(reviewHeading)];
    });
    expect(
      reviewHeadingSize[0].size,
      `product eyebrow matches the review heading at ${width}px`,
    ).toBe("32px");
    expect(reviewHeadingSize[1].size, `review heading remains 32px at ${width}px`).toBe("32px");
    await expect(reviews.locator(".redesign-home-reviews-disclosure")).toHaveText("AI 生成示例（非真实用户反馈）");
    await expect(reviews.locator(".redesign-home-reviews-control, .redesign-home-review-triangle")).toHaveCount(0);
    await expect(reviews.getByRole("button", { name: "上一条评价" })).toHaveCount(0);
    await expect(reviews.getByRole("button", { name: "下一条评价" })).toHaveCount(0);
    if (width <= 480) {
      await expect(reviews.locator('.redesign-home-review-card:not([data-position="0"])').first()).toHaveCSS("visibility", "hidden");
      const activeReviewCard = reviews.locator('.redesign-home-review-card[data-position="0"]');
      await expect.poll(() => activeReviewCard.evaluate((card) => card.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
      const activeReviewBounds = await reviews.locator('.redesign-home-review-card[data-position="0"]').evaluate((card) => {
        const { left, right, width: cardWidth } = card.getBoundingClientRect();
        return { left, right, width: cardWidth };
      });
      expect(activeReviewBounds.left).toBeGreaterThanOrEqual(0);
      expect(activeReviewBounds.right).toBeLessThanOrEqual(width);
      expect(activeReviewBounds.width).toBeGreaterThan(width * 0.75);
    }
    const activeReviewQuote = reviews.locator('.redesign-home-review-card[data-position="0"] blockquote');
    await reviews.focus();
    await expect(reviews).toBeFocused();
    await expect(reviews.locator(".redesign-home-reviews-track")).toHaveAttribute("aria-live", "polite");
    const initialReviewQuote = await activeReviewQuote.textContent();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => activeReviewQuote.textContent()).not.toBe(initialReviewQuote);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => activeReviewQuote.textContent()).toBe(initialReviewQuote);
    const reviewAvatar = reviews.locator('.redesign-home-review-card[data-position="0"] .redesign-home-review-avatar');
    await expect(reviewAvatar).toHaveAttribute("alt", /AI 生成的虚构人物/);
    await expect(reviews.locator(".redesign-home-reviews-rotation")).toBeHidden();
    if (width === 1440) {
      await expect(reviews).toHaveAttribute("data-motion-modality", "keyboard");
      await expect(reviews.locator('.redesign-home-review-card[data-position="0"]')).toHaveCSS("transition-property", "none");
    }

    const footer = page.locator(".redesign-footer");
    await expect(footer).toHaveCSS("background-color", "rgb(13, 58, 109)");
    const headerLogo = page.locator(".redesign-brand-mark");
    const footerLogo = footer.locator(".footer-brand-logo");
    const logoSource = width < 768 ? /enhe-standard-white-plain-1024\.webp$/ : /enhe-standard-black-preview\.gif$/;
    const footerSource = width < 768 ? /enhe-white-en-preview\.webp$/ : /enhe-white-en-preview\.gif$/;
    await expect(headerLogo).toHaveAttribute("src", /enhe-standard-black-preview\.gif/);
    await expect.poll(() => headerLogo.evaluate((image) => (image as HTMLImageElement).currentSrc)).toMatch(logoSource);
    await footerLogo.scrollIntoViewIfNeeded();
    await expect.poll(() => footerLogo.evaluate((image) => (image as HTMLImageElement).currentSrc)).toMatch(footerSource);
    const footerAlignment = await footer.evaluate((element) => {
      const heading = element.querySelector<HTMLElement>(".redesign-home-brand-value-inner h2");
      const logo = element.querySelector<HTMLElement>(".footer-brand-logo");
      const socialLinks = element.querySelector<HTMLElement>(".footer-social-links");
      const navigation = element.querySelector<HTMLElement>(".footer-navigation");
      const firstTrigger = element.querySelector<HTMLElement>(".footer-group-trigger");
      const copyright = element.querySelector<HTMLElement>(".footer-copyright-filings");
      if (!heading || !logo || !socialLinks || !navigation || !firstTrigger || !copyright) {
        throw new Error("A footer alignment element is missing.");
      }
      return {
        headingTop: heading.getBoundingClientRect().top,
        headingSize: Number.parseFloat(getComputedStyle(heading).fontSize),
        copyrightCenter: copyright.getBoundingClientRect().top + copyright.getBoundingClientRect().height / 2,
        socialLinksTop: socialLinks.getBoundingClientRect().top,
        logoBottom: logo.getBoundingClientRect().bottom,
        navigationTop: navigation.getBoundingClientRect().top,
        firstTriggerTop: firstTrigger.getBoundingClientRect().top,
        navigationCenter: navigation.getBoundingClientRect().top + navigation.getBoundingClientRect().height / 2,
      };
    });
    expect(footerAlignment.headingSize).toBeGreaterThanOrEqual(36);
    expect(footerAlignment.socialLinksTop - footerAlignment.logoBottom).toBeGreaterThanOrEqual(24);
    if (width >= 1280) {
      expect(Math.abs(footerAlignment.navigationCenter - footerAlignment.copyrightCenter)).toBeLessThanOrEqual(1);
    }
    await expect(footer.locator(".footer-group-trigger svg")).toHaveCount(0);
    if (width === 1440) {
      const socialControls = footer.locator(".footer-social-links").locator("a, button.footer-social-bookmark");
      await expect(socialControls).toHaveCount(4);
      for (const control of await socialControls.all()) {
        await control.hover();
        const foreground = await control.evaluate((element) => getComputedStyle(element).color);
        expect(foreground).toBe("rgb(0, 0, 0)");
        await expect.poll(() => control.evaluate((element) => getComputedStyle(element).backgroundColor))
          .toBe("rgb(255, 255, 255)");
        await expect.poll(() => control.evaluate((element) => getComputedStyle(element).backgroundColor))
          .toBe("rgb(255, 255, 255)");
      }
      await footer.locator(".footer-social-bookmark").click();
      await expect(footer.locator(".favorite-site-feedback")).toContainText("浏览器不允许网页自动添加书签");
    }
    if (width < 768) {
      await footer.locator(".footer-social-bookmark").click();
      const hint = await footer.locator(".favorite-site-feedback").boundingBox();
      expect(hint).toBeTruthy();
      expect(hint!.x).toBeGreaterThanOrEqual(0);
      expect(hint!.x + hint!.width).toBeLessThanOrEqual(width);
    }
    const footerGroup = footer.locator("details.footer-group").first();
    await expect(footerGroup).not.toHaveAttribute("open", "");
    await footerGroup.locator("summary").click();
    await expect(footerGroup).toHaveAttribute("open", "");
    await footerGroup.locator("summary").click();
    await expect(footerGroup).not.toHaveAttribute("open", "");
    await expect(footer.getByRole("link", { name: "回到顶部" })).toHaveCount(0);
    await expect(footer.locator(".footer-back-to-top-row")).toHaveCount(0);

    if (width >= 768) {
      const language = page.locator(".redesign-desktop-nav .redesign-language-switch");
      const accountStyle = await page.evaluate(() => {
        const nav = document.querySelector<HTMLElement>(".redesign-desktop-nav");
        if (!nav) throw new Error("The desktop navigation is missing.");
        const fixture = document.createElement("details");
        fixture.className = "redesign-account-menu";
        fixture.innerHTML = '<summary class="redesign-avatar-trigger">ENHE Admin</summary><div class="redesign-avatar-menu"><a>Account</a></div>';
        nav.append(fixture);
        const trigger = fixture.querySelector<HTMLElement>(".redesign-avatar-trigger");
        const menu = fixture.querySelector<HTMLElement>(".redesign-avatar-menu");
        const menuLink = menu?.querySelector<HTMLElement>("a");
        if (!trigger || !menu || !menuLink) throw new Error("The account menu fixture failed to mount.");
        const triggerStyle = getComputedStyle(trigger);
        const menuStyle = getComputedStyle(menu);
        const linkStyle = getComputedStyle(menuLink);
        return {
          accountBorder: triggerStyle.borderColor,
          accountRadius: triggerStyle.borderRadius,
          languageBorder: getComputedStyle(document.querySelector(".redesign-language-switch")!).borderColor,
          languageRadius: getComputedStyle(document.querySelector(".redesign-language-switch")!).borderRadius,
          menuText: menuStyle.color,
          menuLinkText: linkStyle.color,
        };
      });
      await expect(language).toHaveCSS("border-width", "0px");
      await expect(language.locator(".squish-switch__track")).toHaveCSS("border-radius", "16px");
      expect(accountStyle.menuText).toBe(expectedNeutralTextColor);
      expect(accountStyle.menuLinkText).toBe(expectedNeutralTextColor);

      const navLetterSpacing = await page.locator(".redesign-desktop-nav").evaluate((nav) =>
        Number.parseFloat(getComputedStyle(nav).letterSpacing),
      );
      expect(navLetterSpacing).toBeGreaterThan(0);
      const navGap = await page.locator(".redesign-desktop-nav").evaluate((nav) =>
        Number.parseFloat(getComputedStyle(nav).columnGap),
      );
      expect(navGap).toBeGreaterThanOrEqual(width <= 980 ? 12 : 16);

      const cta = page.locator(".redesign-home-hero .redesign-home-cta").first();
      const transition = await cta.evaluate((element) => getComputedStyle(element).transitionDuration);
      expect(transition).toContain("0.1s");
      await cta.hover();
      expect(await cta.evaluate((element) => getComputedStyle(element).transform)).not.toBe("none");
      if (width === 1440) {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const reducedMotionCTA = await cta.evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            property: style.transitionProperty,
            duration: style.transitionDuration,
            transform: style.transform,
          };
        });
        expect(reducedMotionCTA.property).not.toContain("transform");
        expect(reducedMotionCTA.duration).toContain("0.17s");
        expect(reducedMotionCTA.transform).toBe("none");
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
    }

    if (process.env.ENHE_CAPTURE_HOME_UI === "1") {
      await page.screenshot({ path: test.info().outputPath(`homepage-ui-polish-${width}.png`), fullPage: true });
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator(".enhe-redesign-production")).toHaveCSS("background-color", "rgb(11, 18, 32)");
  await expect(page.locator(".enhe-redesign-production")).toHaveCSS("color", "rgb(246, 250, 255)");
  await page.locator(".redesign-desktop-nav .redesign-theme-switch").click();
  await page.getByRole("menuitemradio", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  const lightPalette = await page.locator(".enhe-redesign-production").evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, foreground: style.color };
  });
  expect(lightPalette.background).toBe("rgb(255, 255, 255)");
  expect(lightPalette.foreground).toBe("rgb(0, 0, 0)");
  await expect(page.locator(".theme-toggle")).toHaveCount(0);
  if (process.env.ENHE_CAPTURE_HOME_UI === "1") {
    await page.locator(".redesign-home-products").scrollIntoViewIfNeeded();
    await expect(page.locator('.redesign-home-product-media[data-media-status="ready"]').first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: test.info().outputPath("homepage-ui-polish-dark-1440.png"), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const englishResponse = await page.goto("/en", { waitUntil: "load" });
  expect(englishResponse?.status(), "English homepage").toBe(200);
  const englishBrandLabel = page.locator(".redesign-header[data-home='true'] .redesign-brand-label");
  await expect(englishBrandLabel).toHaveCount(0);
  const englishReviews = page.locator(".redesign-home-reviews");
  await expect(englishReviews.getByRole("heading", { name: "Customer stories" })).toBeVisible();
  await expect(englishReviews.locator(".redesign-home-reviews-disclosure")).toHaveText("AI-generated examples (not real customer feedback).");
  await expect(englishReviews.locator(".redesign-home-reviews-control, .redesign-home-review-triangle")).toHaveCount(0);

  if (process.env.PLAYWRIGHT_USE_PRODUCTION_SERVER !== "1") {
    await page.context().addCookies([{
      name: "enhe_locale",
      value: "zh",
      url: `http://127.0.0.1:${port}`,
    }]);
    const softwareResponse = await page.goto("/redesign-preview/software?locale=zh", { waitUntil: "load" });
    expect(softwareResponse?.status(), "software catalog preview").toBe(200);
    await expect(page.locator(".redesign-software-section-header h2")).toHaveText([
      "最新推荐",
      "精选推荐",
      "全部AI工具",
    ]);
    await expect(page.locator("#all-products-heading")).toHaveText("全部AI工具");
    const softwareHeadingWeights = await page.locator(".redesign-software-section-header h2, #all-products-heading").evaluateAll((headings) =>
      headings.map((heading) => Number.parseInt(getComputedStyle(heading).fontWeight, 10)),
    );
    expect(softwareHeadingWeights.length).toBeGreaterThanOrEqual(3);
    expect(softwareHeadingWeights.every((weight) => weight >= 700)).toBe(true);
  }

  expect(rejectedOrigins).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("floating cart and inbox match the white circular support icon and open personal panels", async ({ page }) => {
  if (process.env.DATABASE_URL?.trim()) {
    throw new Error("Floating action UI checks require an unset DATABASE_URL.");
  }

  const port = process.env.PORT ?? "3000";
  await page.context().addCookies([{
    name: "enhe_locale",
    value: "zh",
    url: `http://127.0.0.1:${port}`,
  }]);
  const cookiePayload = Buffer.from(JSON.stringify({
    email: "visitor@example.com",
    nickname: "Test visitor",
    role: "user",
  })).toString("base64url");
  await page.context().addCookies([{
    name: headerUserCookieName,
    value: signHeaderUserCookieValue(cookiePayload, getAuthSecret()),
    url: "http://127.0.0.1:" + port + "/",
  }]);
  await page.route("**/api/user/notifications/unread-status", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ hasUnread: true }),
    }),
  );
  await page.route("**/api/user/quick-access*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        hasUnread: true,
        orders: [{
          id: "order-1",
          orderNo: "ENHE202610110001",
          itemName: "AI 提示词管理系统",
          amount: "1.00",
          orderStatus: "pending_payment",
          createdAt: "2026-10-11T04:00:00.000Z",
        }],
        notifications: [{
          id: "notification-1",
          type: "creator_message",
          title: "收到新的创作者联系消息",
          content: "发送者：访客\n产品：示例工具\n留言：\n如何使用？",
          linkUrl: "/user#notifications",
          isRead: false,
          createdAt: "2026-10-11T04:00:00.000Z",
        }],
      }),
    }),
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "load" });

  const cart = page.getByRole("button", { name: "查看购买订单" });
  const inbox = page.getByRole("button", { name: "站内消息，有未读消息" });
  const support = page.locator(".customer-support-widget .customer-support-launcher");
  await expect(cart).toHaveAttribute("aria-expanded", "false");
  await expect(inbox.locator(".site-floating-action-unread")).toBeVisible();
  await expect(support).toBeVisible();

  const readButtonStyle = (element: HTMLElement) => {
    const { width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      width,
      height,
      backgroundColor: style.backgroundColor,
      borderWidth: style.borderTopWidth,
      borderRadius: style.borderRadius,
      borderColor: style.borderTopColor,
      boxShadow: style.boxShadow,
      backdropFilter: style.backdropFilter,
      transitionProperty: style.transitionProperty,
      transitionDuration: style.transitionDuration,
    };
  };
  const controls = await Promise.all([cart, inbox].map((control) =>
    control.evaluate(readButtonStyle),
  ));
  const supportStyle = await support.evaluate(readButtonStyle);
  for (const control of controls) {
    expect(control.width).toBe(44);
    expect(control.height).toBe(44);
    expect(control.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(control.borderWidth).toBe("1px");
    expect(control.borderRadius).toBe("50%");
    expect(control).toEqual(supportStyle);
  }

  await cart.click();
  const ordersPanel = page.getByRole("dialog", { name: "最近订单" });
  await expect(ordersPanel).toContainText("ENHE202610110001");
  await expect(ordersPanel).toContainText("AI 提示词管理系统");
  await expect(ordersPanel).toContainText("待支付");

  await inbox.click();
  const inboxPanel = page.getByRole("dialog", { name: "站内消息" });
  await expect(inboxPanel).toContainText("收到新的创作者联系消息");
  await expect(inboxPanel).toContainText("如何使用？");
  await inboxPanel.getByText("回复此消息").click();
  const replyInput = inboxPanel.getByPlaceholder("输入回复内容");
  await expect(replyInput).toBeVisible();
  await expect(replyInput).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(replyInput).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.keyboard.press("Escape");
  await expect(inboxPanel).toHaveCount(0);
});
