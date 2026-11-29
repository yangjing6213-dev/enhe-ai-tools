import { describe, expect, it } from "vitest";
import { AI_MODEL_CATEGORIES, AI_WORKFLOW_CATEGORIES } from "@/lib/redesign/software/software-categories";

describe("catalog category labels", () => {
  it("includes the requested local model and ComfyUI workflow categories", () => {
    expect(AI_MODEL_CATEGORIES.map((category) => category.id)).toContain("official");
    expect(AI_MODEL_CATEGORIES.map((category) => category.id)).toContain("safety-evaluation");
    expect(AI_MODEL_CATEGORIES.map((category) => category.id)).not.toContain("jailbreak");
    expect(AI_WORKFLOW_CATEGORIES.map((category) => category.id)).toEqual(expect.arrayContaining([
      "chat",
      "text-to-image",
      "image-to-image",
      "multi-reference-image",
      "text-to-video",
      "image-to-video",
      "multifunction",
    ]));
  });
});
