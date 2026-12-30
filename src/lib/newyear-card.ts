export const NEWYEAR_CARD_SLUG = "newyear-card";
export const NEWYEAR_CARD_PRICE = 9.9;

export type NewYearTemplateId = "fireworks" | "red-gold" | "minimal" | "guochao" | "starry" | "handwritten";
export type RelationId = "friend" | "family" | "lover" | "colleague" | "client" | "self";

export const NEWYEAR_TEMPLATES: Array<{ id: NewYearTemplateId; name: string; free: boolean; bg: [string, string]; fg: string; accent: string; sub: string }> = [
  { id: "fireworks", name: "深夜星尘", free: true, bg: ["#0b1026", "#2b1055"], fg: "#fff7e6", accent: "#ffd166", sub: "#cfd8ff" },
  { id: "red-gold", name: "奶油杏桃", free: true, bg: ["#f7e3d3", "#f2cdb8"], fg: "#6b4a35", accent: "#c98a5a", sub: "#9a7a63" },
  { id: "minimal", name: "奶油治愈", free: true, bg: ["#faf6f0", "#f3e3d3"], fg: "#6e5546", accent: "#c49a6c", sub: "#a68b76" },
  { id: "guochao", name: "抹茶奶盖", free: false, bg: ["#e6efe2", "#cfe0cb"], fg: "#44573f", accent: "#8aa87e", sub: "#71876b" },
  { id: "starry", name: "雾紫星河", free: false, bg: ["#101736", "#3b2a6d"], fg: "#eef1ff", accent: "#9fd8ff", sub: "#c9c6ff" },
  { id: "handwritten", name: "气球松树", free: false, bg: ["#fdf0ee", "#f6d9d7"], fg: "#7a4a4d", accent: "#d29aa0", sub: "#a87b7e" },
];

export const RELATIONS: Array<{ id: RelationId; name: string }> = [
  { id: "friend", name: "朋友" }, { id: "family", name: "家人" }, { id: "lover", name: "恋人" },
  { id: "colleague", name: "同事" }, { id: "client", name: "客户" }, { id: "self", name: "自己" },
];

export const BLESSINGS: Record<RelationId, string[]> = {
  friend: ["愿新的一年，好事接二连三，心情四季如春。", "把烦恼留在旧年，把好运带进2027。", "愿你眼里有光，心里有梦，脚下有路。"],
  family: ["愿家人平安健康，岁岁常欢愉，年年皆胜意。", "新的一年，愿我们围坐一桌，笑声常在。", "愿父母安康，孩子欢喜，家里灯火常明。"],
  lover: ["新的一年，愿我们继续把平凡日子过成诗。", "2027，愿每一次回头，你都在我身旁。", "愿爱意不减，岁岁年年，朝朝暮暮。"],
  colleague: ["新的一年，愿项目顺利，升职加薪，准时下班。", "愿2027的每一次努力，都有回响。", "祝工作顺心，灵感不断，好运连连。"],
  client: ["感谢信任，愿2027合作更上一层楼。", "祝事业蒸蒸日上，财源广进，万事顺遂。", "新岁启封，愿贵司宏图大展，再创佳绩。"],
  self: ["2027，愿我不负时光，活成自己喜欢的样子。", "新的一年，少一点焦虑，多一点行动。", "愿我所求皆如愿，所行化坦途。"],
};

export const KEYWORD_PRESETS = ["突破", "健康", "搞钱", "上岸", "自由", "团圆", "热爱", "重启"];

export function blessingFor(relation: RelationId, index: number): string {
  const list = BLESSINGS[relation];
  return list[((index % list.length) + list.length) % list.length];
}

export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (line.length >= maxChars) { lines.push(line); line = ""; }
    line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

export const SURPRISES = [
  "今年辛苦了，先抱抱自己。", "慢慢来，比较快。", "你已经做得很好了。",
  "好运正在排队向你走来。", "累了就休息，不必逞强。", "2027，愿你被温柔以待。",
  "把心放宽，好事自来。", "你值得所有美好的事。", "新的一年，先爱自己。",
  "愿烦恼清零，快乐满格。", "一步一步，也能到远方。", "今晚的月亮，为你留着。",
];

export interface SharePayload { to: string; from: string; kw: string; msg: string; tpl: NewYearTemplateId; paid: boolean; exp?: number; theme?: NewYearThemeId; music?: NewYearMusicId; lines?: string[]; photos?: string[] }
export const MAX_CARD_PHOTOS = 15;
export const MAX_CARD_LINES = 10;
/** 想说的话默认10句（按关系取祝福轮换补齐，用户可逐句改） */
export function defaultLines(relation: RelationId, kw: string): string[] {
  const base = [...BLESSINGS[relation], ...SURPRISES];
  const out = [`2027，我的关键词是「${kw}」`];
  for (let i = 0; out.length < MAX_CARD_LINES; i++) out.push(base[i % base.length]);
  return out;
}
const PHOTO_RE = /^(\/uploads\/[A-Za-z0-9._-]*newyear-card[A-Za-z0-9._-]*|https:\/\/[A-Za-z0-9.-]+\/newyear-card\/[A-Za-z0-9._/-]+)$/;
export function cleanPhotos(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && PHOTO_RE.test(x)).slice(0, MAX_CARD_PHOTOS);
}
export function cleanLines(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim().slice(0, 40)).slice(0, MAX_CARD_LINES);
}

export function encodeShare(p: SharePayload): string {
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = ""; bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShare(s: string): SharePayload | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes)) as SharePayload;
    if (!p.to || !p.kw || !NEWYEAR_TEMPLATES.some((t) => t.id === p.tpl)) return null;
    return { to: String(p.to).slice(0, 12), from: String(p.from ?? "").slice(0, 12), kw: String(p.kw).slice(0, 6), msg: String(p.msg ?? "").slice(0, 80), tpl: p.tpl, paid: !!p.paid, exp: p.exp, theme: NEWYEAR_THEMES.some((t) => t.id === p.theme) ? p.theme : undefined, music: NEWYEAR_MUSIC.some((m) => m.id === p.music) ? p.music : undefined, ...(cleanLines(p.lines).length ? { lines: cleanLines(p.lines) } : {}), ...(cleanPhotos(p.photos).length ? { photos: cleanPhotos(p.photos) } : {}) };
  } catch { return null; }
}

export type NewYearThemeId = "sakura" | "cat" | "cloud" | "moon" | "bouquet" | "aurora";
export interface NewYearTheme { id: NewYearThemeId; name: string; en: string; free: boolean; dark: boolean; bg: [string, string]; card: [string, string]; fg: string; accent: string; soft: string; sub: string }
// 主题 id 沿用旧值以兼容已发出的分享链接；名称/背景为 2026-12-30 小禾确认的 v3 治愈清爽跨年模板
export const NEWYEAR_THEMES: NewYearTheme[] = [
  { id: "sakura", name: "气球松树", en: "Balloon Pine", free: true, dark: false, bg: ["#f9d9c4", "#f3b48f"], card: ["#fff6ec", "#ffe3d0"], fg: "#6b4232", accent: "#d96f4e", soft: "#f2b48f", sub: "#9a6a55" },
  { id: "cat", name: "彩带迎新", en: "Confetti Wish", free: true, dark: false, bg: ["#cfe8f7", "#a8d4f0"], card: ["#f4fbff", "#dff1fc"], fg: "#7a3b2e", accent: "#d94f30", soft: "#f2c14e", sub: "#8a5a4a" },
  { id: "cloud", name: "云朵星愿", en: "Cloud Wish", free: true, dark: false, bg: ["#bcdcf7", "#8fc0ef"], card: ["#ffffff", "#e8f4fb"], fg: "#33506e", accent: "#e8a13c", soft: "#ffffff", sub: "#5d7d99" },
  { id: "moon", name: "考拉花束", en: "Koala Bouquet", free: false, dark: false, bg: ["#f7e8d8", "#eed3b8"], card: ["#fffaf2", "#fdeedd"], fg: "#6e5546", accent: "#d98a9e", soft: "#f2cfc0", sub: "#a68b76" },
  { id: "bouquet", name: "红福迎新", en: "Red Fortune", free: false, dark: false, bg: ["#fdf3e7", "#f9e2c8"], card: ["#fffaf2", "#fdeeda"], fg: "#8a2f23", accent: "#c93a26", soft: "#e8a13c", sub: "#a86a55" },
  { id: "aurora", name: "气球出发", en: "Balloon Trip", free: false, dark: false, bg: ["#fdf6ec", "#f7e3c8"], card: ["#fffdf6", "#fdeed3"], fg: "#6e4a35", accent: "#d94f30", soft: "#f2c14e", sub: "#9a7a63" },
];
const TPL_THEME: Record<NewYearTemplateId, NewYearThemeId> = { fireworks: "moon", "red-gold": "cat", minimal: "sakura", guochao: "bouquet", starry: "aurora", handwritten: "sakura" };
export function themeFor(p: { theme?: string; tpl: NewYearTemplateId }): NewYearTheme {
  return NEWYEAR_THEMES.find((t) => t.id === p.theme) ?? NEWYEAR_THEMES.find((t) => t.id === TPL_THEME[p.tpl]) ?? NEWYEAR_THEMES[0];
}
export type NewYearMusicId = "warm-hug" | "moonlight" | "sakura-breeze" | "slow-morning" | "golden-hour" | "none";
export const NEWYEAR_MUSIC: Array<{ id: NewYearMusicId; name: string; en: string; desc: string }> = [
  { id: "warm-hug", name: "暖拥抱", en: "Warm Hug", desc: "钢琴感暖和弦，像被轻轻抱住" },
  { id: "moonlight", name: "月光摇篮", en: "Moonlight Lullaby", desc: "慢速星尘音，安慰入睡" },
  { id: "sakura-breeze", name: "樱花微风", en: "Sakura Breeze", desc: "轻盈琶音，花瓣飘落感" },
  { id: "slow-morning", name: "慢早晨", en: "Slow Morning", desc: "清晨阳光感，慢慢醒来" },
  { id: "golden-hour", name: "金色黄昏", en: "Golden Hour Glow", desc: "黄昏暖光感旋律，跨年夜氛围" },
  { id: "none", name: "无音乐", en: "Silent", desc: "安静拆卡" },
];
