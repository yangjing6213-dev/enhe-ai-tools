import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("retired public product migration", () => {
  it("hides the prompt product and clears public copy while preserving purchased delivery", () => {
    const path = join(
      process.cwd(),
      "prisma/migrations/20261130120000_unpublish_prompt_library/migration.sql",
    );
    expect(existsSync(path)).toBe(true);
    const migration = readFileSync(path, "utf8");

    expect(migration).toMatch(/UPDATE\s+tools[\s\S]*?WHERE\s+slug\s*=\s*'ai-prompt'/i);
    expect(migration).toMatch(/status\s*=\s*'offline'/i);
    expect(migration).toMatch(/content\s*=\s*''/i);
    expect(migration).toMatch(/cover_image\s*=\s*NULL/i);
    expect(migration).not.toMatch(/download_file_id\s*=/i);
    expect(migration).not.toMatch(/DELETE\s+FROM\s+(tools|files|tool_purchases)/i);
  });
});
