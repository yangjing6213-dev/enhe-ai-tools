import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("matter-js", () => {
  throw new Error("The optional physics engine is unavailable");
});

Object.assign(globalThis, { React });
afterEach(() => vi.unstubAllGlobals());

describe("FolderFloat homepage links", () => {
  it("renders native disclosure links without loading the physics engine", async () => {
    const { default: FolderFloat } = await import("./FolderFloat");
    const html = renderToStaticMarkup(<FolderFloat
      label="AI skills"
      items={[{ label: "AI workflows", value: "/en/ai-workflows", href: "/en/ai-workflows" }]}
      trigger="hover"
    />);

    expect(html).toContain("<details class=\"folder-float\"");
    expect(html).toContain("<summary class=\"folder-float__trigger\"");
    expect(html).toMatch(/<a\b[^>]*href="\/en\/ai-workflows"/);
  });
});
