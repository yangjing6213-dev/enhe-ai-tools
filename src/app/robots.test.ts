import { describe, expect, it } from "vitest";
import robots from "./robots";

function isAllowedByLongestRule(path: string, rule: { allow?: string | string[]; disallow?: string | string[] }) {
  const allowRules = rule.allow ? (Array.isArray(rule.allow) ? rule.allow : [rule.allow]) : [];
  const disallowRules = rule.disallow ? (Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow]) : [];
  const matchesPath = (pattern: string) =>
    pattern.endsWith("$") ? path === pattern.slice(0, -1) : path.startsWith(pattern);
  const matches = [
    ...allowRules.filter(matchesPath).map((value) => ({ value, allow: true })),
    ...disallowRules.filter(matchesPath).map((value) => ({ value, allow: false })),
  ];
  return matches.sort((left, right) => right.value.length - left.value.length || Number(right.allow) - Number(left.allow))[0]?.allow ?? true;
}

describe("public crawler access", () => {
  it("allows published covers and demos while keeping private API paths blocked for every crawler", () => {
    const rules = robots().rules;
    for (const rule of Array.isArray(rules) ? rules : [rules]) {
      expect(rule.allow).toContain("/api/tool-images$");
      expect(rule.allow).not.toContain("/api/tool-images?");
      expect(rule.allow).not.toContain("/api");
      expect(rule.allow).not.toContain("/api/tool-images");
      expect(rule.allow).toContain("/api/uploads/");
      expect(rule.allow).toContain("/api/ai-workflows/covers/");
      expect(rule.allow).toContain("/ai-models");
      expect(rule.disallow).toEqual(expect.arrayContaining(["/api", "/admin", "/user", "/orders"]));
      for (const path of [
        "/api/ai-workflows/covers/ai-workflow-123-demo",
        "/api/tool-images?id=example&v=123",
        "/api/tool-images?src=cos%3A%2F%2Fpublic%2Ftool-cover-example%2Fcover.webp",
        "/api/tool-videos?src=cos%3A%2F%2Fpublic%2Ftool-videos%2Fdemo.mp4",
      ]) expect(isAllowedByLongestRule(path, rule)).toBe(true);
      for (const path of [
        "/api/ai-workflows/demo/install",
        "/api/ai-workflows/demo/favorite",
        "/api/ai-workflows/demo/review",
        "/api/auth/callback",
        "/api/analytics",
        "/api/tool-images/private",
        "/api/tool-images?private=1",
        "/api/tool-videos?src=https%3A%2F%2Fother.test",
        "/api/tools/example/download",
        "/api/forum/media/private",
        "/en/orders/example",
        "/en/chat",
        "/admin/ai-workflows",
      ]) expect(isAllowedByLongestRule(path, rule)).toBe(false);
    }
  });
});
