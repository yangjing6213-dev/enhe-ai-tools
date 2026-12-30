import { describe, expect, it } from "vitest";
import { BLESSINGS, NEWYEAR_MUSIC, NEWYEAR_TEMPLATES, NEWYEAR_THEMES, blessingFor, cleanLines, cleanPhotos, defaultLines, themeFor, wrapText } from "./newyear-card";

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
  it("round-trips theme and music, falls back for old links", () => {
    const p = { to: "小禾", from: "恩禾", kw: "健康", msg: "愿你被温柔以待", tpl: "minimal" as const, paid: true, theme: "cat" as const, music: "warm-hug" as const };
    expect(decodeShare(encodeShare(p))).toEqual(p);
    expect(themeFor({ tpl: "fireworks" }).id).toBe("moon");
    expect(NEWYEAR_THEMES).toHaveLength(6);
    expect(NEWYEAR_THEMES.filter((t) => t.free)).toHaveLength(3);
    expect(NEWYEAR_MUSIC.map((m) => m.en)).toContain("Warm Hug");
  });
});

describe("lines and photos", () => {
  it("defaults to 10 lines and cleans input", () => {
    expect(defaultLines("friend", "突破")).toHaveLength(10);
    expect(cleanLines([" a ", "", 3, "b"])).toEqual(["a", "b"]);
    expect(cleanPhotos(["/uploads/123-newyear-card-photo.webp", "https://evil.example/x.jpg", "/uploads/other.webp"])).toEqual(["/uploads/123-newyear-card-photo.webp"]);
  });
  it("has 5 healing english songs plus silent", () => {
    expect(NEWYEAR_MUSIC.filter((m) => m.id !== "none")).toHaveLength(5);
  });
  it("round-trips lines and photos", () => {
    const p = { to: "小禾", from: "", kw: "健康", msg: "好", tpl: "minimal" as const, paid: true, lines: ["一句", "两句"], photos: ["/uploads/1-newyear-card-photo.webp"] };
    expect(decodeShare(encodeShare(p))).toEqual(p);
  });
});
