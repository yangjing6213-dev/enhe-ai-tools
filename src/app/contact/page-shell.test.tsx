import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { companyProfile } from "@/lib/company-profile";
import { ContactPageShell, contactMetadata } from "./page-shell";

Object.assign(globalThis, { React });

vi.mock("@/components/public-site-chrome", () => ({
  PublicSiteChrome: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));

describe("contact page", () => {
  it.each(["zh", "en"] as const)("publishes only requested contact channels in %s", locale => {
    const html = renderToStaticMarkup(<ContactPageShell locale={locale} />);
    expect(html).toContain(locale === "en" ? "Contact Us" : "联系我们");
    expect(html.split('href="' + companyProfile.email.href)).toHaveLength(4);
    expect(html).toContain("https://x.com/Amenenhe_ai");
    expect(html).toContain("https://www.youtube.com/@ENHEAI-AIBuilder");
    expect(html).toContain("27720250582");
    expect(html).toContain("/chat/invite/");
    expect(html).not.toMatch(/tel:|Facebook|Instagram|TikTok|gamsgo|总部|Headquarters/i);
    expect(new URL(String(contactMetadata(locale).alternates?.canonical)).pathname).toBe(locale === "en" ? "/en/contact" : "/contact");
  });
});
