export const NEWYEAR_CARD_SLUG = "newyear-card";
export const NEWYEAR_CARD_PRICE = 9.9;

export type NewYearTemplateId = "fireworks" | "red-gold" | "minimal" | "guochao" | "starry" | "handwritten";
export type RelationId = "friend" | "family" | "lover" | "colleague" | "client" | "self";

export const NEWYEAR_TEMPLATES: Array<{ id: NewYearTemplateId; name: string; free: boolean; bg: [string, string]; fg: string; accent: string; sub: string }> = [
  { id: "fireworks", name: "烟花夜空", free: true, bg: ["#0b1026", "#2b1055"], fg: "#fff7e6", accent: "#ffd166", sub: "#cfd8ff" },
  { id: "red-gold", name: "红金喜庆", free: true, bg: ["#8f0f1d", "#c81e2b"], fg: "#fff3d6", accent: "#ffcf5c", sub: "#ffd9a8" },
  { id: "minimal", name: "极简米白", free: true, bg: ["#faf6ee", "#f1e7d3"], fg: "#26221c", accent: "#b8862b", sub: "#6b6252" },
  { id: "guochao", name: "国潮墨绿", free: false, bg: ["#0d3b2e", "#14532d"], fg: "#f5ecd7", accent: "#e8b44a", sub: "#cfe3d4" },
  { id: "starry", name: "星空紫蓝", free: false, bg: ["#101736", "#3b2a6d"], fg: "#eef1ff", accent: "#9fd8ff", sub: "#c9c6ff" },
  { id: "handwritten", name: "手写暖纸", free: false, bg: ["#fff8ec", "#ffe9c9"], fg: "#3a2e22", accent: "#c0562f", sub: "#7a6753" },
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
