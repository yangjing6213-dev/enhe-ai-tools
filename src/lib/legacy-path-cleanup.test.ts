import { describe, expect, it } from "vitest";
import { resolveLegacyPath, stripNumericSlugSuffix } from "@/lib/legacy-path-cleanup";

describe("legacy 404 path cleanup", () => {
  it.each([
    ["/software-6", "/software"],
    ["/ai-news-0", "/ai-news"],
    ["/en/account-services-8", "/en/account-services"],
    ["/skill-learning-4", "/skill-learning"],
    ["/api/uploads/ai-news-v2/cover.svg-6", "/api/uploads/ai-news-v2/cover.svg"],
    ["/api/uploads/ai-news-v2/photo.png-9", "/api/uploads/ai-news-v2/photo.png"],
  ])("redirects %s to %s", (path, destination) => {
    expect(resolveLegacyPath(path)).toEqual({ type: "redirect", destination });
  });

  it.each(["/Kzq7", "/PmMPD4QWd9b5yh6Q=="])("returns gone for random junk %s", (path) => {
    expect(resolveLegacyPath(path)).toEqual({ type: "gone" });
  });

  it.each(["/software", "/ai-news/local-ai-video-hardware-check", "/about", "/en", "/pricing",
    "/chat/invite/AuditOnly123", "/en/chat/invite/TestKey42", "/orders/INV42", "/api/uploads/Logo2026"])(
    "leaves real path %s alone",
    (path) => {
      expect(resolveLegacyPath(path)).toBeNull();
    },
  );

  it("strips numeric duplicate suffixes", () => {
    expect(stripNumericSlugSuffix("adobe-creative-agent-ai-0")).toBe("adobe-creative-agent-ai");
    expect(stripNumericSlugSuffix("tool-2-3")).toBe("tool");
    expect(stripNumericSlugSuffix("locmodel")).toBe("locmodel");
  });
});
