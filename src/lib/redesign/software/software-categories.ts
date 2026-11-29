import type { RedesignLocale } from "@/components/redesign/types";

export type SoftwareCategoryId =
  | "all"
  | "skill"
  | "official"
  | "safety-evaluation"
  | "chat"
  | "text-to-image"
  | "image-to-image"
  | "multi-reference-image"
  | "text-to-video"
  | "image-to-video"
  | "multifunction"
  | "audio-generation"
  | "upscale-control"
  | "other"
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
  official: { zh: "官方模型", en: "Official models" },
  "safety-evaluation": { zh: "安全评测模型", en: "Safety evaluation models" },
  chat: { zh: "对话模型", en: "Chat models" },
  "text-to-image": { zh: "文生图模型", en: "Text-to-image models" },
  "image-to-image": { zh: "图生图模型", en: "Image-to-image models" },
  "multi-reference-image": { zh: "多图参考模型", en: "Multi-reference image models" },
  "text-to-video": { zh: "文生视频模型", en: "Text-to-video models" },
  "image-to-video": { zh: "图生视频模型", en: "Image-to-video models" },
  multifunction: { zh: "多功能模型", en: "Multifunction models" },
  "audio-generation": { zh: "音频模型", en: "Audio models" },
  "upscale-control": { zh: "增强与控制", en: "Enhancement & control" },
  other: { zh: "其他模型", en: "Other models" },
  presenter: { zh: "多模态模型", en: "Multimodal" },
  video: { zh: "视频模型", en: "Video models" },
  image: { zh: "图像模型", en: "Image models" },
  audio: { zh: "语音模型", en: "Audio models" },
  agent: { zh: "语言与推理", en: "Language & reasoning" },
  efficiency: { zh: "轻量模型", en: "Lightweight models" },
};

export const AI_MODEL_CATEGORIES = [
  ...SOFTWARE_CATEGORIES.map((category) => ({
    ...category,
    label: AI_MODEL_CATEGORY_LABELS[category.id],
  })),
  { id: "official", label: AI_MODEL_CATEGORY_LABELS.official },
  { id: "safety-evaluation", label: AI_MODEL_CATEGORY_LABELS["safety-evaluation"] },
] satisfies ReadonlyArray<SoftwareCategory>;

export const AI_WORKFLOW_CATEGORY_LABELS: Record<SoftwareCategoryId, Record<RedesignLocale, string>> = {
  ...AI_MODEL_CATEGORY_LABELS,
  all: { zh: "全部工作流", en: "All workflows" },
  skill: { zh: "ComfyUI 工作流", en: "ComfyUI workflows" },
  official: { zh: "官方节点", en: "Official nodes" },
  "safety-evaluation": { zh: "安全评测工作流", en: "Safety evaluation workflows" },
  chat: { zh: "对话", en: "Chat" },
  "text-to-image": { zh: "文生图", en: "Text to image" },
  "image-to-image": { zh: "图生图", en: "Image to image" },
  "multi-reference-image": { zh: "多图参考生图", en: "Multi-reference image" },
  "text-to-video": { zh: "文生视频", en: "Text to video" },
  "image-to-video": { zh: "图生视频", en: "Image to video" },
  multifunction: { zh: "多功能", en: "Multifunction" },
  "audio-generation": { zh: "音频生成", en: "Audio generation" },
  "upscale-control": { zh: "放大修复与控制", en: "Upscaling & control" },
  other: { zh: "其他工作流", en: "Other workflows" },
};

export const AI_WORKFLOW_CATEGORIES = [
  { id: "all", label: AI_WORKFLOW_CATEGORY_LABELS.all },
  { id: "chat", label: AI_WORKFLOW_CATEGORY_LABELS.chat },
  { id: "text-to-image", label: AI_WORKFLOW_CATEGORY_LABELS["text-to-image"] },
  { id: "image-to-image", label: AI_WORKFLOW_CATEGORY_LABELS["image-to-image"] },
  { id: "multi-reference-image", label: AI_WORKFLOW_CATEGORY_LABELS["multi-reference-image"] },
  { id: "text-to-video", label: AI_WORKFLOW_CATEGORY_LABELS["text-to-video"] },
  { id: "image-to-video", label: AI_WORKFLOW_CATEGORY_LABELS["image-to-video"] },
  { id: "multifunction", label: AI_WORKFLOW_CATEGORY_LABELS.multifunction },
  { id: "audio-generation", label: AI_WORKFLOW_CATEGORY_LABELS["audio-generation"] },
  { id: "upscale-control", label: AI_WORKFLOW_CATEGORY_LABELS["upscale-control"] },
  { id: "other", label: AI_WORKFLOW_CATEGORY_LABELS.other },
] satisfies ReadonlyArray<SoftwareCategory>;
