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
  { id: "handwritten", name: "樱花奶冻", free: false, bg: ["#fdf0ee", "#f6d9d7"], fg: "#7a4a4d", accent: "#d29aa0", sub: "#a87b7e" },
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

export interface SharePayload { to: string; from: string; kw: string; msg: string; tpl: NewYearTemplateId; paid: boolean; exp?: number }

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
    return { to: String(p.to).slice(0, 12), from: String(p.from ?? "").slice(0, 12), kw: String(p.kw).slice(0, 6), msg: String(p.msg ?? "").slice(0, 80), tpl: p.tpl, paid: !!p.paid, exp: p.exp };
  } catch { return null; }
}
