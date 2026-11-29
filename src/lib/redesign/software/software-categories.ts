import type { RedesignLocale } from "@/components/redesign/types";

export type SoftwareCategoryId =
  | "all"
  | "skill"
  | "presenter"
  | "video"
  | "image"
  | "audio"
  | "agent"
  | "efficiency";

export type SoftwareLeafCategoryId = Exclude<SoftwareCategoryId, "all">;

export type SoftwareCategory = {
  id: SoftwareCategoryId;
  label: Record<RedesignLocale, string>;
};

export const SOFTWARE_CATEGORIES = [
  {
    id: "all",
    label: {
      zh: "全部工具",
      en: "All tools",
    },
  },
  {
    id: "skill",
    label: {
      zh: "AI Skill",
      en: "AI Skill",
    },
  },
  {
    id: "video",
    label: {
      zh: "视频生成",
      en: "Video generation",
    },
  },
  { id: "presenter", label: { zh: "数字人口播", en: "Talking avatar videos" } },
  {
    id: "image",
    label: {
      zh: "图片处理",
      en: "Image processing",
    },
  },
  {
    id: "audio",
    label: {
      zh: "语音音频",
      en: "Voice & audio",
    },
  },
  {
    id: "agent",
    label: {
      zh: "AI智能体",
      en: "AI agents",
    },
  },
  {
    id: "efficiency",
    label: {
      zh: "效率工具",
      en: "Productivity",
    },
  },
] as const satisfies ReadonlyArray<SoftwareCategory>;

export const SOFTWARE_FILTER_CATEGORIES = SOFTWARE_CATEGORIES.filter((category) => category.id !== "skill");

export const AI_MODEL_CATEGORY_LABELS: Record<SoftwareCategoryId, Record<RedesignLocale, string>> = {
  all: { zh: "全部模型", en: "All models" },
  skill: { zh: "本地部署", en: "Local deployment" },
  presenter: { zh: "多模态模型", en: "Multimodal" },
  video: { zh: "视频模型", en: "Video models" },
  image: { zh: "图像模型", en: "Image models" },
  audio: { zh: "语音模型", en: "Audio models" },
  agent: { zh: "语言与推理", en: "Language & reasoning" },
  efficiency: { zh: "轻量模型", en: "Lightweight models" },
};

export const AI_MODEL_CATEGORIES = SOFTWARE_CATEGORIES.map((category) => ({
  ...category,
  label: AI_MODEL_CATEGORY_LABELS[category.id],
}));
