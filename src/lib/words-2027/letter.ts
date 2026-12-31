export type Song = { name: string; src: string };
export type Letter = {
  to: string;
  from: string;
  lines: string[];
  linesEn?: string[];
  photos: string[];
  photoCaptions?: string[];
  photoCaptionsEn?: string[];
  coverIndex?: number;
  song: Song | null;
};

export const maxShareBytes = 40 * 1024 * 1024;
export const maxPhotoLength = 4 * 1024 * 1024;
export const maxPhotoCaptionLength = 24;
export const maxPhotoCaptionEnLength = 48;
export const maxLineEnLength = 72;
export const maxSongNameLength = 320;
export const featuredSong = "Shade - Josh Woodward";
export const featuredTrack: Song = { name: featuredSong, src: "/words-2027/music/" + encodeURIComponent(featuredSong + ".mp3") };

export function acceptsAudioHeader(type: string, bytes: Uint8Array) {
  const signature = String.fromCharCode(...bytes.subarray(0, 12));
  switch (type) {
    case "audio/mpeg": return signature.startsWith("ID3") || (bytes[0] === 255 && (bytes[1] & 224) === 224);
    case "audio/mp4": return signature.slice(4, 8) === "ftyp";
    case "audio/ogg": return signature.startsWith("OggS");
    case "audio/wav":
    case "audio/x-wav": return signature.startsWith("RIFF") && signature.slice(8, 12) === "WAVE";
    default: return false;
  }
}

export function songOptions(files: string[]): Song[] {
  const preferred = featuredSong + ".mp3";
  return files.filter(file => /\.mp3$/i.test(file)).sort((a, b) =>
    Number(b === preferred) - Number(a === preferred) || a.localeCompare(b),
  ).slice(0, 5).map(file => ({
    name: file.replace(/\.mp3$/i, ""), src: "/words-2027/music/" + encodeURIComponent(file),
  }));
}

export const defaultLines = [
  "那天的晚霞，你还记得吗？",
  "你说，这一刻要拍下来。",
  "后来我翻了好多次相册。",
  "才发现，我最喜欢的那张，",
  "是你笑得有点糊的那张。",
  "新的一年，想和你慢慢过。",
  "散很多步，吃很多顿晚饭。",
  "也去看那片没看完的海。",
  "下一张照片，换我牵你的手。",
  "2027，还是想和你一起。",
];
export const defaultLinesEn = [
  "Do you remember that sunset?",
  "You said, “We have to get a photo of this.”",
  "I’ve looked through those photos so many times.",
  "And it turns out my favorite one",
  "is the blurry one of you laughing.",
  "This year, I want to take it slow with you.",
  "Lots of walks, lots of dinners together.",
  "And a trip back to see the rest of that coastline.",
  "In the next photo, it’s my turn to hold your hand.",
  "In 2027, I still want to be with you.",
];
export const demoPhotos = Array.from({ length: 15 }, (_, i) => "/words-2027/demo/" + String(i + 1).padStart(2, "0") + ".webp");

export const singleLinePattern = /^[^\r\n\v\f\u0085\u2028\u2029]*$/;

function validOptionalLines(lines: string[] | undefined, count: number, limit: number) {
  return lines === undefined || (Array.isArray(lines) && lines.length === count
    && lines.every(line => typeof line === "string" && line.length <= limit && singleLinePattern.test(line)));
}

// Keep each line aligned with its original message or photo, omitting all-blank arrays.
export function normalizeOptionalLines(lines?: string[]) {
  const trimmed = lines?.map(line => line.trim());
  return trimmed?.some(Boolean) ? trimmed : undefined;
}

export function validateLetter(letter: Letter) {
  if (!letter.to.trim() || letter.to.length > 12) return "请填写「送给谁」，最多 12 个字。";
  if (letter.from.length > 12) return "署名最多 12 个字。";
  if (letter.lines.length !== 10 || letter.lines.some(line => !line.trim() || line.length > 36)) {
    return "请写满 10 句想说的话，每句最多 36 个字。";
  }
  if (!validOptionalLines(letter.linesEn, 10, maxLineEnLength)) {
    return `英文留言每句限一行，最多 ${maxLineEnLength} 个字符，也可以留空。`;
  }
  if (letter.photos.length !== 15 || letter.photos.some(photo => !/^data:image\/(?:jpeg|webp|png);base64,/.test(photo))) {
    return "请选满 15 张自己的照片，预览示例图不会写入作品。";
  }
  if (letter.photos.some(photo => photo.length > maxPhotoLength)) return "单张照片处理后超过 4 MB，请换张小图。";
  if (!validOptionalLines(letter.photoCaptions, 15, maxPhotoCaptionLength)) {
    return `每张照片可写一行配文，最多 ${maxPhotoCaptionLength} 个字，也可以留空。`;
  }
  if (!validOptionalLines(letter.photoCaptionsEn, 15, maxPhotoCaptionEnLength)) {
    return `英文照片配文每张限一行，最多 ${maxPhotoCaptionEnLength} 个字符，也可以留空。`;
  }
  if (letter.coverIndex !== undefined && (!Number.isInteger(letter.coverIndex) || letter.coverIndex < 0 || letter.coverIndex >= letter.photos.length)) {
    return "请从 15 张照片中选择放映票封面。";
  }
  if (letter.song && (!letter.song.name || letter.song.name.length > maxSongNameLength ||
    !/^data:audio\/(?:mpeg|mp4|wav|x-wav|ogg);base64,/.test(letter.song.src))) return "请重新选择背景音乐。";
  return "";
}

// The JSON is embedded in a non-executable script node. A literal '<' can end it.
export function encodeLetter(letter: Letter) {
  return JSON.stringify(letter).replace(/</g, "\\u003c");
}

export function fillTemplate(template: string, letter: Letter) {
  if (!template.includes("__WORDS_LETTER__")) throw new Error("下载内容不完整，请重新下载。");
  return template.replace("__WORDS_LETTER__", () => encodeLetter(letter));
}

export async function fingerprint(letter: Letter) {
  // Omit defaults that were absent from older paid orders' JSON.
  const content = {
    ...letter, coverIndex: letter.coverIndex === 0 ? undefined : letter.coverIndex,
    linesEn: normalizeOptionalLines(letter.linesEn),
    photoCaptions: normalizeOptionalLines(letter.photoCaptions),
    photoCaptionsEn: normalizeOptionalLines(letter.photoCaptionsEn),
  };
  const bytes = new TextEncoder().encode(encodeLetter(content));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
}
