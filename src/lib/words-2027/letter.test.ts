import { describe, expect, it } from "vitest";
import { defaultLines, defaultLinesEn, encodeLetter, fillTemplate, fingerprint, songOptions, validateLetter, type Letter } from "./letter";

const sample: Letter = {
  to: "小禾", from: "", lines: defaultLines,
  photos: Array.from({ length: 15 }, () => "data:image/jpeg;base64,YQ=="),
  song: null,
};

describe("photo letter", () => {
  it("keeps both sets of template messages independent of a calendar year", () => {
    expect([...defaultLines, ...defaultLinesEn].join(" ")).not.toMatch(/\b20\d{2}\b/);
  });

  it("prefers the requested recording only when its file is available", () => {
    const others = ["A.mp3", "B.mp3", "C.mp3", "D.mp3", "E.mp3", "SOURCES.md"];
    expect(songOptions(others).map(song => song.name)).toEqual(["A", "B", "C", "D", "E"]);
    const songs = songOptions([...others, "Shade - Josh Woodward.mp3"]);
    expect(songs).toHaveLength(5);
    expect(songs[0]).toEqual({ name: "Shade - Josh Woodward", src: "/words-2027/music/Shade%20-%20Josh%20Woodward.mp3" });
  });

  it("requires one recipient, exactly fifteen embedded photos and ten complete lines", () => {
    expect(validateLetter(sample)).toBe("");
    expect(validateLetter({ ...sample, to: " " })).toContain("送给谁");
    for (const photos of [sample.photos.slice(1), [...sample.photos, sample.photos[0]], Array(15).fill("https://example.com/pic")]) {
      expect(validateLetter({ ...sample, photos })).toContain("15");
    }
    for (const lines of [defaultLines.slice(1), [...defaultLines, "hi"], [...defaultLines.slice(1), "  "]]) {
      expect(validateLetter({ ...sample, lines })).toContain("10");
    }
    expect(validateLetter({ ...sample, song: { name: "demo", src: "blob:abc" } })).toContain("音乐");
  });

  it("allows a ticket cover from the fifteen photos and preserves the old first-photo fingerprint", async () => {
    const old = { ...sample, to: "test", lines: Array(10).fill("abc") };
    const digest = "2cef524845f5a370f09c958f7dd28c260ad1b469a96d9bac3774387816978738";
    expect(await fingerprint(old)).toBe(digest);
    expect(await fingerprint({ ...old, coverIndex: 0 })).toBe(digest);
    expect(await fingerprint({ ...old, coverIndex: 0, photoCaptions: Array(15).fill("  ") })).toBe(digest);
    expect(await fingerprint({ ...old, linesEn: Array(10).fill(" "), photoCaptionsEn: Array(15).fill("") })).toBe(digest);
    expect(await fingerprint({ ...old, coverIndex: 14 })).not.toBe(digest);
    for (const coverIndex of [0, 14]) expect(validateLetter({ ...sample, coverIndex })).toBe("");
    for (const coverIndex of [-1, 1.5, 15, NaN]) expect(validateLetter({ ...sample, coverIndex })).toContain("照片");
  });

  it("accepts an optional single line of up to 24 characters per photo", () => {
    const captions = [...Array(14).fill(""), "海".repeat(24)];
    expect(validateLetter({ ...sample, photoCaptions: captions })).toBe("");
    const invalid = ["海".repeat(25), "分\n行", "分\r行", "分\u2028行", "分\u2029行"];
    for (const photoCaptions of [captions.slice(1), [...captions, ""], ...invalid.map(value => [...captions.slice(1), value])]) {
      expect(validateLetter({ ...sample, photoCaptions })).toContain("照片");
    }
  });

  it("binds nonempty captions to their photo positions without changing uncaptioned orders", async () => {
    const previous = { ...sample, coverIndex: 14 };
    const empty = Array(15).fill("");
    const previousDigest = await fingerprint(previous);
    expect(await fingerprint({ ...previous, photoCaptions: empty })).toBe(previousDigest);
    const photoCaptions = [...empty.slice(1), " 最后一张 "];
    const digest = await fingerprint({ ...previous, photoCaptions });
    expect(digest).not.toBe(previousDigest);
    expect(digest).toBe(await fingerprint({ ...previous, photoCaptions: [...empty.slice(1), "最后一张"] }));
    expect(digest).not.toBe(await fingerprint({ ...previous, photoCaptions: ["最后一张", ...empty.slice(1)] }));
    expect(photoCaptions[14]).toBe(" 最后一张 ");
  });

  it("provides one English example for each original line", () => {
    expect(defaultLinesEn).toHaveLength(defaultLines.length);
    expect(defaultLinesEn.every(line => line.trim())).toBe(true);
    expect(validateLetter({ ...sample, linesEn: defaultLinesEn })).toBe("");
  });

  it.each([
    { field: "linesEn", count: 10, limit: 72 }, { field: "photoCaptionsEn", count: 15, limit: 48 },
  ])("validates and binds optional English text by position in $field", async ({ field, count, limit }) => {
    const previous = { ...sample, photoCaptions: Array(15).fill("照片"), coverIndex: 3 };
    const slots = Array(count - 1).fill("");
    const withText = (values: string[]) => ({ ...previous, [field]: values });
    expect(validateLetter(withText([...slots, "a".repeat(limit)]))).toBe("");
    for (const invalid of [slots, [...slots, "", ""], [...slots, "a".repeat(limit + 1)], [...slots, "line\nbreak"]]) {
      expect(validateLetter(withText(invalid))).toContain("英文");
    }
    const digest = await fingerprint(previous);
    expect(await fingerprint(withText([...slots, " "]))).toBe(digest);
    const translated = await fingerprint(withText([...slots, " sky "]));
    expect(translated).not.toBe(digest);
    expect(translated).toBe(await fingerprint(withText([...slots, "sky"])));
    expect(translated).not.toBe(await fingerprint(withText(["sky", ...slots])));
  });

  it("binds the order to the exact content, including the song, photos and last line", async () => {
    const digest = await fingerprint(sample);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(await fingerprint(structuredClone(sample))).toBe(digest);
    for (const change of [
      { song: { name: "Music", src: "data:audio/mpeg;base64,YQ==" } },
      { photos: [...sample.photos.slice(1), "data:image/jpeg;base64,Yg=="] },
      { lines: [...defaultLines.slice(0, 9), "新的结尾"] },
    ]) expect(await fingerprint({ ...sample, ...change })).not.toBe(digest);
  });
  it("never parses a name or message as markup or as a replacement pattern", () => {
    const letter = { ...sample, to: "</script><script>", from: "$&$'🌸", photoCaptions: Array(15).fill("</script>$&") };
    const json = encodeLetter(letter);
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual(letter);
    expect(fillTemplate("<script>__WORDS_LETTER__</script>", letter)).toBe("<script>" + json + "</script>");
    expect(() => fillTemplate("error", sample)).toThrow();
  });
});
