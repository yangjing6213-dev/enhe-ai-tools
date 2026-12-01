import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pageSource = readFileSync(join(process.cwd(), "src/app/admin/plans/page.tsx"), "utf8");

describe("admin membership plan presentation", () => {
  it("marks the disabled notice for the shared light shell", () => {
    expect(pageSource).toContain("enhe-admin-plans");
    expect(pageSource).toContain("enhe-admin-plans-disabled-card");
  });

  it("shows the approved membership plans read-only when configured", () => {
    expect(pageSource).toContain("requireAdmin(locale)");
    expect(pageSource).toContain("membershipPlans.map");
    expect(pageSource).toContain('href="/admin/orders"');
    expect(pageSource).toContain('href="/admin/software"');
    expect(pageSource).not.toContain("<form");
  });
});
