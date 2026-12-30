import { describe, expect, it } from "vitest";
import { BLESSINGS, NEWYEAR_TEMPLATES, blessingFor, wrapText } from "./newyear-card";

describe("newyear card", () => {
  it("has 6 templates, 3 free preview and 3 paid", () => {
    expect(NEWYEAR_TEMPLATES).toHaveLength(6);
    expect(NEWYEAR_TEMPLATES.filter((t) => t.free)).toHaveLength(3);
  });
  it("blessing library covers every relation and wraps index", () => {
    for (const list of Object.values(BLESSINGS)) expect(list.length).toBeGreaterThanOrEqual(3);
    expect(blessingFor("friend", 3)).toBe(blessingFor("friend", 0));
  });
  it("wraps long blessings without losing characters", () => {
    const text = "愿新的一年好事接二连三心情四季如春万事顺遂";
    expect(wrapText(text, 8).join("")).toBe(text);
  });
});
import { decodeShare, encodeShare } from "./newyear-card";
describe("share payload", () => {
  it("round-trips Chinese payload", () => {
    const p = { to: "小禾", from: "恩禾", kw: "突破", msg: "愿你被温柔以待", tpl: "minimal" as const, paid: true };
    expect(decodeShare(encodeShare(p))).toEqual(p);
  });
  it("rejects garbage", () => { expect(decodeShare("!!!")).toBeNull(); });
});
