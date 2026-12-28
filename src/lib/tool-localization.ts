import type { Locale } from "@/lib/i18n";
import {
  hasAccountServiceRiskTerms,
  sanitizeAccountServiceCopy,
} from "@/lib/seo";

type ToolType = "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";

type LocalizedToolInput = {
  slug: string;
  name: string;
  englishName?: string | null;
  shortDescription?: string | null;
  content?: string | null;
  type: ToolType;
  categoryName?: string | null;
  workflowDeliveryMode?: "package" | "repository_link";
  isDownloadPaid?: boolean;
  isMemberOnly?: boolean;
  workflowPackagePrice?: number;
};

type LocalizedFaqInput = {
  id: string;
  question: string;
  answer: string;
};

type LocalizedTutorialInput = {
  id: string;
  title: string;
  content: string;
  notes?: string | null;
  commonErrors?: string | null;
  videoUrl?: string | null;
  imageUrl?: string | null;
};

type LocalizedTagInput = {
  tag: {
    id: string;
    name: string;
  };
};

const englishWordOverrides: Record<string, string> = {
  ai: "AI",
  enhe: "ENHE",
  chatgpt: "ChatGPT",
  codex: "Codex",
  dalle: "DALL-E",
  gemini: "Gemini",
  gmail: "Gmail",
  tiktok: "TikTok",
  telegram: "Telegram",
  facebook: "Facebook",
  google: "Google",
  pro: "Pro",
  plus: "Plus",
  studio: "Studio",
  video: "Video",
  audio: "Audio",
};

const generatedSlugPatterns = [
  /^tool-[a-z0-9]{12,}$/i,
  /^auto-local-tool-\d+$/i,
  /^e2e-[a-z0-9-]+$/i,
] as const;

const englishToolContentOverrides: Record<
  string,
  { summary: string; content: string }
> = {
  "codex-api": {
    summary:
      "On Windows, manage Codex sign-in mode and already configured third-party API connections. No manual configuration-file editing is required; switching changes local connection settings.",
    content: [
      "Codex Provider Switcher helps manage Codex sign-in mode and already configured third-party API connections on Windows.",
      "No manual configuration-file editing is required, but switching a connection changes local Codex settings.",
      "Back up local settings before switching. Check the connection methods supported by your current version and their conditions. This description does not extend that support scope.",
    ].join("\n\n"),
  },
  "local-ai-voice-generator-for-voiceover-materials": {
    summary:
      "Local AI Voice Generator is an offline Windows desktop tool for text-to-speech, authorized voice cloning, voice design, multi-speaker dialogue, and reusable audio asset management.",
    content: [
      "Local AI Voice Generator is an offline Windows desktop application based on the open-source Qwen3-TTS project. It supports text-to-speech, authorized voice cloning, voice design, multi-speaker dialogue, voice management, and model fine-tuning for local audio-production workflows.",
      "Creators can use it to prepare short-video narration, course explanations, product demonstrations, corporate training material, dialogue prototypes, reading material, podcast drafts, and multilingual voice assets. Generated audio is stored in the local output directory, and the interface supports both Chinese and English.",
      "Voice cloning must only be used with audio and voices that you are authorized to process. Review the Windows environment requirements, model setup, storage needs, and delivery instructions before purchase or installation.",
    ].join("\n\n"),
  },
};

const reviewedEnglishIndexableToolSlugs = new Set([
  "gmail-google",
  "chatgpt-codex-dalle",
  "chatgpt-plus-100",
  "ai-ai-ilo5a5",
  "ai-monetization-side-hustle-course",
  "ai-at8nui",
  "high-frequency-ai-prompts-for-work-learning-and-teaching",
]);

const englishIndexingHoldToolSlugs = new Set(["searchscope-seo-geo"]);

const cjkPattern = /[\u3400-\u9fff]/;
const latinWordPattern = /[A-Za-z][A-Za-z0-9'+-]*/g;
const sentenceBreakPattern = /[。！？!?；;\n]+/;

const localizedBlockPattern = /\[\[(zh|en)\]\]([\s\S]*?)\[\[\/\1\]\]/g;

const userFirstToolCopyOverrides: Record<string, Partial<Record<Locale, string>>> = {
  "codex-api": {
    zh: "在 Windows 上管理 Codex 官方登录模式与已配置的第三方 API 连接。无需手动编辑配置文件；切换连接时，工具会修改本机连接设置。",
  },
  "windows-ai": {
    zh: "Lumi-OS 适合想把 AI 用到真实任务里的用户：整理待办、保留长期记忆、辅助创作和推进桌面工作流，同时保留更清晰的隐私边界。",
    en: "Lumi-OS helps users apply AI to real tasks: planning work, keeping memory, supporting creation, and running more private desktop workflows.",
  },
  "local-ai-voice-generator-for-voiceover-materials": {
    zh: "适合需要旁白、配音和多角色对话素材的创作者，在本地电脑生成可复用音频，减少上传原始素材的顾虑。",
    en: "A local voiceover workspace for creators who need reusable narration, dubbing, and dialogue assets while reducing raw-material upload concerns.",
  },
  "ultimate-edition-ai-video-generation-suite": {
    zh: "适合想稳定生成视频素材的创作者：在本地电脑完成文生视频、图生视频和素材管理，减少上传敏感素材的顾虑，适合短视频、课程、广告草稿和个人内容创作。",
    en: "A local video-generation workflow for creators who need text-to-video, image-to-video, and material management for drafts, courses, ads, and personal content.",
  },
  "faceswap-studio-ai": {
    zh: "FaceSwap Studio 面向需要人物素材处理、换脸预览和创作草稿的用户，在本地完成素材导入、处理与结果检查，降低素材外传顾虑，并把常用步骤整理成可重复、可控制的创作工作流。",
    en: "A local workflow for face-swap previews and creator drafts, focused on reducing material upload concerns and making the process repeatable.",
  },
  "gmail-google": {
    zh: "帮助用户了解 Gmail 与 Google 生态的基础使用场景、注意事项、访问路径和服务边界，适合需要先确认规则再使用的用户。",
    en: "Guidance for Gmail and Google ecosystem access paths, practical scenarios, service boundaries, and usage notes.",
  },
  "chatgpt-codex-dalle": {
    zh: "帮助用户先弄清 ChatGPT、Codex、DALL-E 的能力入口、适合场景、使用边界和注意事项，再决定是否需要服务支持。",
    en: "Guidance for understanding ChatGPT, Codex, and DALL-E access paths, use cases, boundaries, and support scope.",
  },
  "gemini-pro": {
    zh: "帮助用户确认 Gemini Pro 的访问方式、权益范围、使用边界、周期说明和平台规则，适合需要清楚决策再使用的用户。",
    en: "Guidance for Gemini Pro access paths, subscription scope, usage boundaries, cycle notes, and platform rules.",
  },
  "gemini-pro-google-ai-pro-3": {
    zh: "帮助用户确认 Google AI Pro 的权益、周期、适合场景和使用边界，避免在不了解规则时直接下单。",
    en: "Guidance for Google AI Pro benefits, cycle notes, suitable scenarios, usage boundaries, and platform rules.",
  },
  "ai-monetization-side-hustle-course": {
    zh: "通过项目练习建立从工具使用到实际执行的路径，适合想把 AI 方法落到真实副业任务的用户。",
    en: "A practical course for turning AI tool use into executable side-project tasks and reusable workflows.",
  },
  "high-frequency-ai-prompts-for-work-learning-and-teaching": {
    zh: "把写作、学习、教学和办公任务整理成可复用提示词，适合希望快速提升日常效率并沉淀模板的用户。",
    en: "Reusable prompt patterns for writing, learning, teaching, and everyday productivity tasks.",
  },
  "chatgpt-plus-100": {
    zh: "帮助用户了解 ChatGPT Plus 相关入口、适合场景、使用边界和注意事项，购买前先确认服务范围与平台规则。",
    en: "Guidance for ChatGPT Plus access paths, use cases, boundaries, service scope, and platform rules.",
  },
  "gemini-12-20-80": {
    zh: "帮助用户对比 Gemini 相关使用周期、权益范围和适合场景，先确认需求再选择服务方案。",
    en: "Guidance for comparing Gemini usage cycles, benefit scope, suitable scenarios, and service options.",
  },
};

function normalizeText(value: string | null | undefined) {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function getUserFirstToolCopyOverride(
  tool: LocalizedToolInput,
  locale: Locale,
) {
  if (locale === "en") return "";

  if (tool.type === "software" && (tool.slug === "windows-ai" || tool.slug === "faceswap-studio-ai")) {
    const { blocks } = extractLocalizedBlocks(tool.shortDescription);
    if (blocks.zh && blocks.en) return "";
  }

  if (
    tool.type === "online" &&
    (hasAccountServiceRiskCopy(tool.shortDescription) ||
      hasAccountServiceRiskCopy(tool.content))
  ) {
    return "";
  }

  return normalizeText(userFirstToolCopyOverrides[tool.slug]?.[locale]);
}

const chineseToolContentOverrides: Record<string, string> = {
  "codex-api": [
    "Codex Provider Switcher 用于在 Windows 上管理 Codex 官方登录模式和已配置的第三方 API 连接。",
    "切换连接时无需手动编辑配置文件；工具会调整本机 Codex 连接设置。",
    "切换前请备份本机设置，并核对当前版本支持的连接方式及适用条件。本说明不扩展当前版本未列出的支持范围。",
  ].join("\n\n"),
};

function normalizeRichText(value: string | null | undefined) {
  return value?.trim() ? value.replace(/\r\n?/g, "\n") : "";
}

function isPlaceholderSummary(value: string) {
  const normalized = normalizeText(value).toLowerCase();
  if (!normalized) return true;

  return [
    "draft",
    "tbd",
    "todo",
    "coming soon",
    "placeholder",
    "test",
    "n/a",
  ].includes(normalized);
}

function extractLocalizedBlocks(value: string | null | undefined) {
  const source = value ?? "";
  const blocks: Partial<Record<Locale, string>> = {};
  let hasMatch = false;

  for (const match of source.matchAll(localizedBlockPattern)) {
    const locale = match[1] as Locale;
    const content = match[2]?.trim() ?? "";
    blocks[locale] = content;
    hasMatch = true;
  }

  return {
    hasMatch,
    blocks,
  };
}

function extractImplicitLocalizedBlocks(value: string | null | undefined) {
  const source = normalizeRichText(value);
  const lines = source.split("\n");
  if (lines.length < 2) return null;

  let inCode = false;
  const englishStart = lines.findIndex((line, index) => {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      return false;
    }
    if (inCode || index === 0 || hasCjk(line) || countLatinWords(line) < 3) return false;

    const chineseSection = lines.slice(0, index).join(" ");
    const englishSection = lines.slice(index).join(" ");
    return (
      hasCjk(chineseSection) &&
      !hasCjk(englishSection) &&
      countLatinWords(englishSection) >= 12
    );
  });
  if (englishStart < 1) return null;

  return {
    zh: lines.slice(0, englishStart).join("\n").trim(),
    en: lines.slice(englishStart).join("\n").trim(),
  } satisfies Record<Locale, string>;
}

export function resolveLocalizedInlineCopy(
  value: string | null | undefined,
  locale: Locale,
  normalizer: (value: string | null | undefined) => string,
) {
  const localized = extractLocalizedBlocks(value);
  if (!localized.hasMatch) {
    const implicit = extractImplicitLocalizedBlocks(value);
    return normalizer(implicit?.[locale] ?? value);
  }

  if (locale === "en") {
    return normalizer(localized.blocks.en);
  }

  return normalizer(localized.blocks.zh ?? localized.blocks.en);
}

function sanitizeAccountServiceRichCopy(
  value: string | null | undefined,
  locale: Locale,
) {
  const richText = normalizeRichText(value);
  if (!richText) return "";

  const compactText = normalizeText(value);
  const sanitized = sanitizeAccountServiceCopy(compactText, locale);
  return sanitized === compactText ? richText : sanitized;
}

function getDefaultToolLabel(type: ToolType, locale: Locale) {
  if (locale === "en") {
    if (type === "online") return "AI Account Service";
    if (type === "skill_learning") return "AI Skill Course";
    if (type === "ai_skill") return "AI Skill";
    if (type === "ai_workflow") return "AI Workflow";
    if (type === "ai_model") return "Local AI Model";
    if (type === "comfyui_workflow") return "ComfyUI workflow";
    return "AI Software App";
  }

  if (type === "online") return "AI账号服务";
  if (type === "skill_learning") return "AI技能课程";
  if (type === "ai_skill") return "AI Skill";
  if (type === "ai_workflow") return "AI 工作流";
  if (type === "ai_model") return "本地部署模型";
  if (type === "comfyui_workflow") return "ComfyUI 工作流";
  return "AI软件应用";
}

function getEnglishSentenceToolLabel(type: ToolType) {
  if (type === "online") return "AI account service";
  if (type === "skill_learning") return "AI skill course";
  if (type === "ai_skill") return "AI Skill";
  if (type === "ai_workflow") return "AI workflow";
  if (type === "ai_model") return "local AI model";
  if (type === "comfyui_workflow") return "ComfyUI workflow";
  return "AI software app";
}

function hasCjk(value: string) {
  return cjkPattern.test(value);
}

function withoutMediaReferences(value: string) {
  return value
    .replace(/!(?:video)?\[[^\]\r\n]*\]\([^\r\n)]*\)|\[\[media[:=][\w-]+\]\]/giu, " ")
    .replace(/(?:https?|cos):\/\/[^\s]+/giu, " ");
}

function countLatinWords(value: string) {
  return withoutMediaReferences(value).match(latinWordPattern)?.length ?? 0;
}

function isEnglishLike(value: string, minimumWords = 2) {
  const normalized = normalizeText(value);
  if (!normalized) return false;

  const latinWords = countLatinWords(normalized);
  if (latinWords < minimumWords) return false;

  const hasMeaningfulCjk = hasCjk(normalized);
  if (!hasMeaningfulCjk) return true;

  const cjkChars = normalized.match(/[\u3400-\u9fff]/g)?.length ?? 0;
  const latinChars = normalized.match(/[A-Za-z]/g)?.length ?? 0;
  return latinChars > cjkChars * 2;
}

function isLocalizedEnglishCopy(value: string, minimumWords = 2) {
  const normalized = normalizeText(value);
  return (
    Boolean(normalized) &&
    !hasCjk(normalized) &&
    isEnglishLike(normalized, minimumWords)
  );
}

export function buildLocalizedToolOptionalText(
  value: string | null | undefined,
  locale: Locale,
  options: { allowUntranslated?: boolean } = {},
) {
  const localized = resolveLocalizedInlineCopy(value, locale, normalizeRichText);
  if (options.allowUntranslated) return localized || resolveLocalizedInlineCopy(value, "zh", normalizeRichText);
  const emojiOnly = /\p{Extended_Pictographic}|\p{Emoji_Presentation}/u.test(localized) && !localized.replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Number}\p{Punctuation}\p{White_Space}\u200d\ufe0f]/gu, "");
  if (locale === "en" && !isLocalizedEnglishCopy(localized, 1) && !emojiOnly) return "";
  return localized;
}

function buildEnglishSummaryFromContent(value: string | null | undefined) {
  const localizedContent = withoutMediaReferences(resolveLocalizedInlineCopy(
    value,
    "en",
    normalizeRichText,
  ));
  if (!isLocalizedEnglishCopy(localizedContent, 12)) return "";

  const firstParagraph = localizedContent
    .split(/\n{2,}/)
    .map(normalizeText)
    .find((paragraph) => isLocalizedEnglishCopy(paragraph, 6));
  return firstParagraph ?? normalizeText(localizedContent);
}

function isPromotionalName(value: string) {
  const normalized = normalizeText(value);
  return normalized.length > 26 || /[，。,.;；!?！？]/.test(normalized);
}

function hasAccountServiceRiskCopy(value: string | null | undefined) {
  const normalized = normalizeText(value);
  return (
    Boolean(normalized) &&
    (sanitizeAccountServiceCopy(normalized, "zh") !== normalized ||
      hasAccountServiceRiskTerms(normalized))
  );
}

function hasAccountServiceCategoryRisk(value: string | null | undefined) {
  const normalized = normalizeText(value);
  return (
    /账号购买|账号代充|代充|官方代充|低价|永久可用|共享账号|破解|绕过限制|保证不封号|黑卡|免风控/i.test(
      normalized,
    ) || hasAccountServiceRiskTerms(normalized)
  );
}

function extractAccountServiceProductName(
  value: string | null | undefined,
  fallback: string,
) {
  const normalized = normalizeText(value);
  const productMatch = normalized.match(
    /(?:ChatGPT|Gemini|Claude|Midjourney|OpenAI|Google AI|Perplexity|Sora|Runway|Kling|Grok)(?:\s+(?:Plus|Pro|Team|Enterprise|API|Studio|Ultra|Max|Advanced|AI|Google AI Pro|3 Flash))*|[A-Za-z][A-Za-z0-9.+-]*(?:\s+[A-Za-z0-9.+-]+){0,3}/i,
  );
  const productName = normalizeText(productMatch?.[0] ?? "");
  return productName || fallback;
}

function buildAccountServiceEnglishName(
  value: string | null | undefined,
  fallback: string,
) {
  const productName = extractAccountServiceProductName(value, fallback);
  const normalizedProduct = normalizeText(productName);
  if (!normalizedProduct || normalizedProduct === fallback) {
    return "AI Account Service Guidance";
  }
  if (/account service guidance$/i.test(normalizedProduct)) {
    return normalizedProduct;
  }
  if (/account service$/i.test(normalizedProduct)) {
    return `${normalizedProduct} Guidance`;
  }
  if (/guidance$/i.test(normalizedProduct)) {
    return normalizedProduct;
  }
  return `${normalizedProduct} AI Account Service Guidance`;
}

function sanitizeAccountServiceName(
  value: string | null | undefined,
  locale: Locale,
  fallback: string,
) {
  const normalized = normalizeText(value);
  if (!normalized) return fallback;
  if (!hasAccountServiceRiskCopy(normalized)) return normalized;

  if (locale === "en") {
    return buildAccountServiceEnglishName(normalized, "AI");
  }

  return `${extractAccountServiceProductName(normalized, "AI工具")} AI账号服务咨询`;
}

function humanizeSlugWord(word: string) {
  const lower = word.toLowerCase();
  return (
    englishWordOverrides[lower] ??
    `${lower.slice(0, 1).toUpperCase()}${lower.slice(1)}`
  );
}

function humanizeSlug(slug: string) {
  const normalized = normalizeText(slug).replace(/^\/+|\/+$/g, "");
  if (
    !normalized ||
    generatedSlugPatterns.some((pattern) => pattern.test(normalized)) ||
    /\d{8,}/.test(normalized)
  ) {
    return "";
  }

  const parts = normalized.split("-").filter(Boolean);
  if (!parts.length || parts.some((part) => part.length > 24)) return "";

  return parts.map(humanizeSlugWord).join(" ");
}

function buildEnglishCategoryFromChinese(name: string, type: ToolType) {
  if (!name) return getDefaultToolLabel(type, "en");
  if (name.includes("办公效率") || name.includes("办公与效率")) return "Office Productivity Tools";
  if (name.includes("文件处理")) return "File Processing Tools";
  if (name.includes("系统实用")) return "System Utilities";
  if (name.includes("数据分析")) return "Data Analysis Tools";
  if (name.includes("提升效率")) return "Productivity Tools";
  if (name === "数字人口播") return "Talking Avatar Videos";
  if (name === "视频生成" || name === "AI视频生成") return "Video Generation";
  if (name.includes("视频/图片处理")) return "Video/Image Processing";
  if (name.includes("图片")) return "AI Image Tool";
  if (name.includes("账号订购")) return "Account Subscription";
  if (name.includes("升级订阅")) return "Subscription Upgrade";
  if (name.includes("提示词")) return "AI Prompt";
  if (name.includes("副业变现")) return "AI Side Income";
  if (name.includes("智能体")) return "AI Agent";
  if (name.includes("自动化")) return "Automation Software";
  if (name.includes("电脑软件") || name.includes("桌面"))
    return "AI Desktop Software";
  if (name.includes("在线处理")) return "Online Processing";
  if (name.includes("账号购买")) return "AI Account Service";
  if (name.includes("代充")) return "AI Account Service";
  if (name.includes("在线") && name.includes("工具")) return "Online AI Tool";
  if (name.includes("视频")) return "AI Video Tool";
  if (name.includes("音频") || name.includes("语音")) return "AI Audio Tool";
  if (name.includes("课程") || name.includes("学习")) return "AI Skill Course";
  if (name.includes("实用")) return "Everyday AI Tool";
  return getDefaultToolLabel(type, "en");
}

function buildEnglishTagFromChinese(name: string) {
  if (!name) return "";
  if (name.includes("效率") || name.includes("办公")) return "Productivity";
  if (name.includes("自动化")) return "Automation";
  if (name.includes("写作") || name.includes("文案")) return "Writing";
  if (name.includes("运营")) return "Operations";
  if (name.includes("内容")) return "Content Creation";
  if (name.includes("视频")) return "Video";
  if (name.includes("图片") || name.includes("绘图") || name.includes("设计"))
    return "Image & Design";
  if (name.includes("语音") || name.includes("音频")) return "Audio";
  if (name.includes("账号")) return "Account Service";
  if (name.includes("课程") || name.includes("学习")) return "Learning";
  if (name.includes("代码") || name.includes("编程")) return "Coding";
  return "";
}

export function resolveLocalizedToolCategoryName(
  name: string | null | undefined,
  type: ToolType,
  locale: Locale,
) {
  const normalized = normalizeText(name);
  if (!normalized) return getDefaultToolLabel(type, locale);
  if (locale === "zh") {
    if (type === "online" && hasAccountServiceCategoryRisk(normalized))
      return "AI账号服务咨询";
    if (type === "online" && hasAccountServiceRiskCopy(normalized))
      return "AI账号服务咨询";
    return normalized;
  }
  if (!hasCjk(normalized) && isEnglishLike(normalized, 1)) return normalized;
  return buildEnglishCategoryFromChinese(normalized, type);
}

export function resolveLocalizedToolTagName(
  name: string | null | undefined,
  locale: Locale,
) {
  const normalized = normalizeText(name);
  if (!normalized) return "";
  if (locale === "zh") return normalized;
  if (!hasCjk(normalized) && isEnglishLike(normalized, 1)) return normalized;
  return buildEnglishTagFromChinese(normalized);
}

export function buildLocalizedToolTagItems(
  tagLinks: LocalizedTagInput[],
  locale: Locale,
  type?: ToolType,
) {
  return tagLinks
    .filter(({ tag }) => type !== "online" || !hasAccountServiceRiskCopy(tag.name))
    .map(({ tag }) => ({
      id: tag.id,
      name: resolveLocalizedToolTagName(tag.name, locale),
    }))
    .filter((tag) => tag.name);
}

const approvedNamesBySlug: Record<string, { zh: string; en: string }> = {
  "searchscope-seo-geo": { zh: "SearchScope｜网站问题检查与修复建议", en: "SearchScope | Website Review & Recommendations" },
  codex: { zh: "Codex Backup｜项目与工作资料备份", en: "Codex Backup | Project & Work Context Backup" },
  github: { zh: "GitHub Backup｜将项目备份到电脑", en: "GitHub Backup | Local Repository Backup" },
  "ai-codex": { zh: "Product Video Studio｜产品介绍视频制作", en: "Product Video Studio | Product Videos with Codex" },
  "product-video": { zh: "Product Video Studio｜产品介绍视频制作", en: "Product Video Studio | Product Videos with Codex" },
  "ai-ai-zorvp8": { zh: "AgentGuardian｜AI配置风险检查", en: "AgentGuardian | AI Configuration Risk Review" },
  "windows-ai": { zh: "Lumi-OS｜桌面AI助手", en: "Lumi-OS | Desktop AI Assistant" },
  "ai-ai": { zh: "AI配音｜旁白与多角色对话", en: "AI Voice Generator | Narration & Dialogue" },
  "local-ai-voice-generator-for-voiceover-materials": { zh: "AI配音｜旁白与多角色对话", en: "AI Voice Generator | Narration & Dialogue" },
  "ai-video-studio-ai-ai-video-studio-ai": { zh: "AI视频生成｜用文字或图片制作视频", en: "AI Video Workspace | Text-to-Video & Image-to-Video" },
  "ultimate-edition-ai-video-generation-suite": { zh: "AI视频生成｜用文字或图片制作视频", en: "AI Video Workspace | Text-to-Video & Image-to-Video" },
  "tool-mq12l5w6": { zh: "聊天界面模拟器｜对话演示图制作", en: "Chat Interface Simulator | Chat Mockups" },
  "no-code-chat-screenshot-maker": { zh: "聊天界面模拟器｜对话演示图制作", en: "Chat Interface Simulator | Chat Mockups" },
  "faceswap-studio-ai": { zh: "FaceSwap Studio｜授权人像与视频合成", en: "FaceSwap Studio | Image & Video Compositing" },
  zfb: { zh: "链接与二维码整理工具", en: "Link & QR Organizer" },
  "zfb-transfer-link-qr-code-generator": { zh: "链接与二维码整理工具", en: "Link & QR Organizer" },
  "codex-api": { zh: "Codex Provider Switcher｜连接配置切换", en: "Codex Provider Switcher | Switch Codex Connections" },
  "infinitetalk-ai": { zh: "InfiniteTalk｜数字人口播视频制作", en: "InfiniteTalk | Talking Avatar Videos" },
  "ai-prompt": { zh: "AI提示词库桌面版", en: "AI Prompt Library | Desktop Edition" },
  "ai-prompt-management-system-418-bilingual-prompts-for-writing-seo-and-ai-creation": { zh: "AI提示词库桌面版", en: "AI Prompt Library | Desktop Edition" },
  "ai-ai-skill": { zh: "Bilingual Prose Craft｜中英文写作润色", en: "Bilingual Prose Craft | Chinese & English Editing" },
  "ai-skill-ai": { zh: "短剧分镜助手｜将剧本整理成镜头提示词", en: "AI Storyboarding | Shot Prompts from Scripts" },
  skill: { zh: "AI资讯写作｜双平台图文草稿", en: "AI News Content | Drafts for Two Platforms" },
  "ai-skill": { zh: "IntentBridge｜需求澄清与确认", en: "IntentBridge | Clarify & Confirm Requirements" },
  intentbridge: { zh: "IntentBridge｜需求澄清与确认", en: "IntentBridge | Clarify & Confirm Requirements" },
  "a-skill": { zh: "AShareTrace｜A股研究资料整理", en: "AShareTrace | A-Share Research Notes" },
  "seo-geo-skill": { zh: "SEO + GEO Website Audit｜公开网页检查", en: "SEO + GEO Website Audit | Public Page Review" },
};

export function getApprovedLocalizedToolName(slug: string, locale: Locale) {
  return approvedNamesBySlug[slug]?.[locale] ?? null;
}

export function resolveLocalizedToolIdentity(
  tool: Pick<LocalizedToolInput, "slug" | "name" | "englishName" | "type">,
  locale: Locale,
) {
  const approvedNames = approvedNamesBySlug[tool.slug];
  if (approvedNames) {
    return locale === "zh"
      ? { primaryName: approvedNames.zh, secondaryName: approvedNames.en }
      : { primaryName: approvedNames.en, secondaryName: approvedNames.zh };
  }

  const localizedFallbackName = getDefaultToolLabel(tool.type, locale);
  const name = normalizeText(tool.name);
  const englishName = normalizeText(tool.englishName);

  if (locale === "zh") {
    const primaryName =
      tool.type === "online"
        ? sanitizeAccountServiceName(
            name || englishName,
            "zh",
            localizedFallbackName,
          )
        : name || englishName || localizedFallbackName;
    const secondaryCandidate =
      englishName && englishName.toLowerCase() !== primaryName.toLowerCase()
        ? englishName
        : "";
    return {
      primaryName,
      secondaryName:
        tool.type === "online" && hasAccountServiceRiskCopy(secondaryCandidate)
          ? ""
          : secondaryCandidate,
    };
  }

  if (englishName && isEnglishLike(englishName, 1)) {
    const primaryName =
      tool.type === "online"
        ? sanitizeAccountServiceName(englishName, "en", localizedFallbackName)
        : englishName;
    const secondaryCandidate =
      name && name.toLowerCase() !== primaryName.toLowerCase() ? name : "";
    return {
      primaryName,
      secondaryName:
        tool.type === "online" && hasAccountServiceRiskCopy(secondaryCandidate)
          ? ""
          : secondaryCandidate,
    };
  }

  if (name && isEnglishLike(name, 1) && !isPromotionalName(name)) {
    return {
      primaryName:
        tool.type === "online"
          ? sanitizeAccountServiceName(name, "en", localizedFallbackName)
          : name,
      secondaryName: "",
    };
  }

  const humanizedSlug = humanizeSlug(tool.slug);
  if (humanizedSlug) {
    return {
      primaryName: humanizedSlug,
      secondaryName:
        name && name.toLowerCase() !== humanizedSlug.toLowerCase() ? name : "",
    };
  }

  return {
    primaryName: localizedFallbackName,
    secondaryName:
      name && name.toLowerCase() !== localizedFallbackName.toLowerCase()
        ? name
        : "",
  };
}

function buildEnglishToolSentence(tool: LocalizedToolInput) {
  const localizedTool = resolveLocalizedToolIdentity(tool, "en");
  const categoryName = resolveLocalizedToolCategoryName(
    tool.categoryName,
    tool.type,
    "en",
  );
  const defaultLabel = getDefaultToolLabel(tool.type, "en");
  const primaryIsGeneric = localizedTool.primaryName === defaultLabel;
  const categoryIsGeneric = categoryName === defaultLabel;

  if (tool.type === "ai_workflow") {
    return `${localizedTool.primaryName} is an AI workflow entry. Review its source, delivery method, runtime requirements, and verification status before use.`;
  }
  if (tool.type === "ai_model") {
    return `${localizedTool.primaryName} is a model for local AI deployment. Review its capabilities, hardware requirements, runtime options, license, and download details before use.`;
  }

  if (primaryIsGeneric && categoryIsGeneric) {
    if (tool.type === "online") {
      return "Review pricing, delivery notes, and access guidance for this AI account service on ENHE AI.";
    }

    if (tool.type === "skill_learning") {
      return "Review learning access, lesson structure, and current availability for this AI skill course on ENHE AI.";
    }

    if (tool.type === "ai_skill") {
      return "Review supported agents, pricing, package access, and setup notes for this AI Skill on ENHE AI.";
    }

    return "Review pricing, version details, and download access for this AI software app on ENHE AI.";
  }

  if (tool.type === "online") {
    if (categoryIsGeneric) {
      return `${localizedTool.primaryName} provides AI tool subscription guidance, delivery notes, access support, and compliance guidance on ENHE AI. Review the official platform policy before using any third-party service.`;
    }

    return `${localizedTool.primaryName} is an AI account service for ${categoryName.toLowerCase()} access support, delivery notes, and compliance guidance on ENHE AI. Review the official platform policy before using any third-party service.`;
  }

  if (tool.type === "skill_learning") {
    if (categoryIsGeneric) {
      return `${localizedTool.primaryName} is an AI skill course. Review learning access, lesson structure, and current availability on ENHE AI.`;
    }

    return `${localizedTool.primaryName} is an AI skill course for ${categoryName.toLowerCase()}. Review learning access, lesson structure, and current availability on ENHE AI.`;
  }

  if (tool.type === "ai_skill") {
    if (categoryIsGeneric) {
      return `${localizedTool.primaryName} is an AI Skill. Review supported agents, pricing, package access, and setup notes on ENHE AI.`;
    }

    return `${localizedTool.primaryName} is an AI Skill for ${categoryName.toLowerCase()}. Review supported agents, pricing, package access, and setup notes on ENHE AI.`;
  }

  if (categoryIsGeneric) {
    return `${localizedTool.primaryName} is an AI software app. Review pricing, version details, and download access on ENHE AI.`;
  }

  return `${localizedTool.primaryName} is an AI software app in ${categoryName.toLowerCase()}. Review pricing, version details, and download access on ENHE AI.`;
}

export function buildLocalizedToolSummary(
  tool: LocalizedToolInput,
  locale: Locale,
  options: { preferAuthored?: boolean } = {},
) {
  const englishOverride = options.preferAuthored ? undefined : englishToolContentOverrides[tool.slug];
  if (locale === "en" && englishOverride) return englishOverride.summary;

  const override = getUserFirstToolCopyOverride(tool, locale);
  if (locale === "zh" && override && !options.preferAuthored) return override;

  const shortDescription = resolveLocalizedInlineCopy(
    tool.shortDescription,
    locale,
    normalizeRichText,
  );
  if (locale === "zh")
    return tool.type === "online"
      ? sanitizeAccountServiceCopy(shortDescription, "zh")
      : shortDescription;
  const summary = withoutMediaReferences(shortDescription).trim();
  if (isLocalizedEnglishCopy(summary, 4) && !isPlaceholderSummary(summary)) {
    return summary;
  }
  const contentSummary = buildEnglishSummaryFromContent(tool.content);
  if (contentSummary) return contentSummary;
  return buildEnglishToolSentence(tool);
}

export function buildLocalizedToolLongContent(
  tool: LocalizedToolInput,
  locale: Locale,
  options: { preferAuthored?: boolean } = {},
) {
  if (locale === "zh" && !options.preferAuthored) {
    const chineseOverride = chineseToolContentOverrides[tool.slug];
    if (chineseOverride) return chineseOverride;
  }

  const englishOverride = options.preferAuthored ? undefined : englishToolContentOverrides[tool.slug];
  if (locale === "en" && englishOverride) return englishOverride.content;

  const content = normalizeRichText(tool.content);
  const localizedContent = resolveLocalizedInlineCopy(
    tool.content,
    locale,
    normalizeRichText,
  );
  if (locale === "zh")
    return tool.type === "online"
      ? sanitizeAccountServiceRichCopy(
          localizedContent ||
            resolveLocalizedInlineCopy(
              tool.shortDescription,
              "zh",
              normalizeRichText,
            ),
          "zh",
        )
      : localizedContent || content;
  if (isLocalizedEnglishCopy(localizedContent, 8)) return localizedContent;

  const summary = buildLocalizedToolSummary(tool, locale);
  return [
    summary,
    "This English page gives readers the core overview, access guidance, workflow context, and support guidance needed to evaluate the tool quickly.",
  ].join(" ");
}

export function shouldIndexEnglishToolPage(
  tool: Pick<
    LocalizedToolInput,
    "slug" | "name" | "englishName" | "shortDescription" | "content" | "type"
  >,
) {
  if (englishIndexingHoldToolSlugs.has(tool.slug)) return false;

  const localizedIdentity = resolveLocalizedToolIdentity(tool, "en");
  const localizedSummary = buildLocalizedToolSummary(tool, "en");
  const localizedContent = buildLocalizedToolLongContent(tool, "en");
  const englishOverride = englishToolContentOverrides[tool.slug];
  const sourceSummary =
    englishOverride?.summary ??
    resolveLocalizedInlineCopy(tool.shortDescription, "en", normalizeText);
  const sourceContent =
    englishOverride?.content ??
    resolveLocalizedInlineCopy(tool.content, "en", normalizeRichText);
  const defaultLabel = getDefaultToolLabel(tool.type, "en");
  const englishName = normalizeText(tool.englishName);
  const hasReadableEnglishName =
    localizedIdentity.primaryName !== defaultLabel ||
    isEnglishLike(englishName, 1);

  const hasReadableLocalizedCopy =
    isLocalizedEnglishCopy(localizedSummary, 6) &&
    isLocalizedEnglishCopy(localizedContent, 12);

  if (
    !hasReadableEnglishName ||
    !Boolean(englishName) ||
    !hasReadableLocalizedCopy
  ) {
    return false;
  }

  if (reviewedEnglishIndexableToolSlugs.has(tool.slug)) return true;

  // Thin English tool pages dilute site quality signals (GSC: English pages
  // took 72% of impressions at 0.34% CTR). Require substantive English body
  // copy before indexing; reviewed slugs above stay exempt.
  return (
    (isLocalizedEnglishCopy(sourceSummary, 6) ||
      Boolean(englishOverride) ||
      Boolean(buildEnglishSummaryFromContent(tool.content))) &&
    isLocalizedEnglishCopy(sourceContent, 60)
  );
}

export function isVisibleInEnglishContent(
  value: string | null | undefined,
  minimumWords = 3,
) {
  return isLocalizedEnglishCopy(
    resolveLocalizedInlineCopy(value, "en", normalizeText),
    minimumWords,
  );
}

export function buildLocalizedToolMetaHeading(
  tool: Pick<LocalizedToolInput, "slug" | "name" | "englishName" | "type">,
  locale: Locale,
) {
  const localizedTool = resolveLocalizedToolIdentity(tool, locale);
  const defaultToolLabel = getDefaultToolLabel(tool.type, locale);

  if (locale === "en") {
    return localizedTool.primaryName === defaultToolLabel
      ? defaultToolLabel
      : `${localizedTool.primaryName} - ${defaultToolLabel}`;
  }

  return localizedTool.primaryName;
}

export function buildLocalizedToolMetaDescription(
  tool: LocalizedToolInput,
  locale: Locale,
) {
  if (locale === "zh") {
    const override = getUserFirstToolCopyOverride(tool, "zh");
    if (override) return override;

    const description =
      resolveLocalizedInlineCopy(tool.shortDescription, "zh", normalizeText) ||
      resolveLocalizedInlineCopy(tool.content, "zh", normalizeText);
    return tool.type === "online"
      ? sanitizeAccountServiceCopy(description, "zh")
      : description;
  }

  return buildLocalizedToolSummary(tool, "en");
}

export function buildLocalizedToolPreviewText(
  tool: LocalizedToolInput,
  locale: Locale,
) {
  if (locale === "zh") {
    const override = getUserFirstToolCopyOverride(tool, "zh");
    if (override) return override.split(sentenceBreakPattern)[0]?.trim() ?? override;

    const preview = resolveLocalizedInlineCopy(
      tool.shortDescription,
      "zh",
      normalizeText,
    );
    return tool.type === "online"
      ? sanitizeAccountServiceCopy(preview, "zh")
      : preview;
  }

  const summary = buildLocalizedToolSummary(tool, "en");
  return summary.split(sentenceBreakPattern).find(Boolean)?.trim() ?? summary;
}

export function replaceLegacyMemberPurchaseLine(content: string, locale: Locale) {
  let inCode = false;
  const membershipLine = locale === "en"
    ? "Download access: available with an active ENHE membership."
    : "下载方式：开通 ENHE 会员后领取。";
  return content.split("\n").map((line) => {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      return line;
    }
    if (inCode) return line;
    const text = line.replace(/\*\*/g, "").trim();
    const legacyPurchase = /^(?:(?:下载方式|模型下载|下载)\s*[：:]\s*)?(?:请\s*)?点击购买(?:下载|获取(?:越狱模型|模型)?下载链接)?[。.!！]?$|^(?:Download(?: access)?\s*:\s*)?Click to (?:buy|purchase)(?: and download)?\.?$/i;
    if (legacyPurchase.test(text)) return membershipLine;
    return line.replace(/【\s*点击购买获取(?:越狱模型|模型)?下载链接\s*】/g, "【会员专享下载】");
  }).join("\n");
}

export function buildLocalizedToolOfferName(
  name: string | null | undefined,
  type: ToolType,
  locale: Locale,
  index: number,
) {
  const normalized = normalizeText(name);
  if (locale === "zh") {
    if (type === "online" && hasAccountServiceRiskCopy(normalized))
      return `AI账号服务咨询方案 ${index + 1}`;
    return normalized;
  }
  if (type === "online" && hasAccountServiceRiskCopy(normalized))
    return `Service option ${index + 1}`;
  if (isEnglishLike(normalized, 1) && !hasCjk(normalized)) return normalized;

  if (type === "skill_learning") return `Course option ${index + 1}`;
  if (type === "software" || type === "ai_skill") return `Download option ${index + 1}`;
  return `Service option ${index + 1}`;
}

export function isPublicToolVisibleInLocale(tool: LocalizedToolInput, locale: Locale) {
  // A published product with an English display name can use the localized
  // catalog fallback. Full-text SEO eligibility still applies to its metadata.
  const namedDownload = (tool.type === "software" || tool.type === "comfyui_workflow") &&
    isEnglishLike(normalizeText(tool.englishName), 1);
  if (locale === "en" && tool.type !== "ai_model" && !namedDownload) return shouldIndexEnglishToolPage(tool);
  return Boolean(tool.name.trim() && buildLocalizedToolPreviewText(tool, "zh").trim());
}

function buildEnglishFaqFallback(
  tool: LocalizedToolInput,
): LocalizedFaqInput[] {
  const summary = buildEnglishToolSentence(tool);
  const typeLabel = getEnglishSentenceToolLabel(tool.type);

  if (tool.type === "ai_skill") {
    return [
      {
        id: "localized-faq-skill-purpose-en",
        question: "What does this skill pack help me do?",
        answer:
          "Check the product overview and delivered files for the tasks this Skill supports; capabilities depend on the specific Skill and compatible AI agent.",
      },
      {
        id: "localized-faq-skill-agents-en",
        question: "Which AI assistants is it compatible with?",
        answer:
          "Use only the AI agents listed on this product page. Compatibility and setup steps may vary by Skill.",
      },
    ];
  }

  if (tool.type === "ai_model") {
    return [
      { id: "localized-faq-model-capability-en", question: "What can this model do?", answer: summary },
      { id: "localized-faq-model-deployment-en", question: "What should I check before local deployment?", answer: "Check the model publisher's license, hardware requirements, model format, and supported inference runtime before downloading or deploying it." },
    ];
  }

  return [
    {
      id: "localized-faq-overview",
      question: `What is this ${typeLabel} for?`,
      answer: summary,
    },
    {
      id: "localized-faq-access",
      question: "How do I access it after purchase?",
      answer:
        tool.type === "software"
          ? "Follow the payment method and access instructions on the order page. Once access is unlocked, the related download-link content is available in your account center."
          : tool.type === "skill_learning"
            ? "Follow the payment and access instructions on the order page. Once access is unlocked, the course content and practical learning materials are available in your account center."
            : "Follow the payment and access instructions on the order page. Once access is unlocked, the service access notes, delivery scope, and compliance reminders are available in your account center.",
    },
  ];
}

function buildChineseFaqFallback(
  tool: LocalizedToolInput,
): LocalizedFaqInput[] {
  if (tool.type === "online") {
    return [
      {
        id: "localized-faq-service-scope",
        question: "这项AI账号服务主要提供什么支持？",
        answer:
          "该服务主要提供AI工具订阅与账号使用支持、访问建议、交付说明和售后边界说明。使用前请遵守对应平台规则；如涉及第三方平台，请以官方政策为准。",
      },
      {
        id: "localized-faq-compliance",
        question: "使用账号服务时需要注意什么？",
        answer:
          "请按对应平台规则合规使用，不承诺绕过平台限制，也不保证第三方平台政策长期不变。遇到访问、订阅或使用问题时，可联系ENHE AI客服获取使用建议。",
      },
    ];
  }

  if (tool.type === "skill_learning") {
    return [
      {
        id: "localized-faq-course-access",
        question: "购买课程后如何学习？",
        answer:
          "请按订单页面显示的支付方式和解锁条件操作。权限解锁后，可在用户中心查看课程内容、学习资料和相关使用说明。",
      },
      {
        id: "localized-faq-course-fit",
        question: "课程适合什么用户？",
        answer:
          "课程适合希望系统学习AI工具、提示词、自动化流程和实战方法的用户。建议先阅读课程介绍和目录，再决定是否购买。",
      },
    ];
  }

  if (tool.type === "ai_skill") {
    return [
      {
        id: "localized-faq-skill-purpose",
        question: "这个技能包能帮我做什么？",
        answer:
          "请阅读详情页的产品介绍、适用 AI 智能体、使用步骤和获取方式；不同 Skill 的具体用法以对应页面说明为准。",
      },
      {
        id: "localized-faq-skill-access",
        question: "适用于哪些 AI 助手？",
        answer:
          "请以详情页列出的适用 AI 智能体和技能包说明为准；兼容范围和设置步骤可能因技能包而异。",
      },
      {
        id: "localized-faq-skill-install",
        question: "如何安装与使用？",
        answer:
          "请先查看技能包详情页中的使用步骤和获取方式，再按对应 AI 助手的说明安装；如页面未提供安装步骤，请查看技能包内的说明文件。",
      },
    ];
  }

  return [
    {
      id: "localized-faq-software-access",
      question: "购买软件后如何获取下载内容？",
      answer:
        "请按订单页面显示的支付方式和解锁条件操作。权限解锁后，可在用户中心查看对应软件的下载链接、版本信息和使用说明。",
    },
    {
      id: "localized-faq-software-requirements",
      question: "使用前需要确认什么？",
      answer:
        "请先查看系统要求、版本记录、产品介绍和使用教程，确认软件适合你的设备环境和工作流程。",
    },
  ];
}

const minimumToolFaqCount = 5;

function buildWorkflowFaqFallback(tool: LocalizedToolInput, locale: Locale): LocalizedFaqInput[] {
  const isEnglish = locale === "en";
  let accessAnswer: string;
  if (!tool.workflowDeliveryMode) {
    accessAnswer = isEnglish
      ? "Check the delivery section for the original project link or package download instructions."
      : "请在本页获取区查看原项目链接或交付包的下载说明。";
  } else if (tool.workflowDeliveryMode === "repository_link") {
    accessAnswer = isEnglish
      ? "Choose View Original Project to open the upstream GitHub repository. Follow its setup instructions to deploy the source."
      : "点击“查看原项目”前往上游 GitHub 仓库，按项目说明部署源码。";
  } else if (tool.isDownloadPaid === true && Number.isFinite(tool.workflowPackagePrice) && Number(tool.workflowPackagePrice) > 0) {
    accessAnswer = isEnglish
      ? "Review the price and package version before purchase. Successful payment unlocks the protected download entry for the purchased version."
      : "购买前核对价格和交付版本。支付成功后，系统解锁已购买版本的受保护下载入口。";
  } else if (tool.isDownloadPaid === false) {
    accessAnswer = isEnglish
      ? "Use the free package's protected download entry on this page and follow the sign-in and access instructions shown there."
      : "请使用本页免费交付包的受保护下载入口，并按页面提示完成登录和访问检查。";
  } else {
    accessAnswer = isEnglish
      ? "Check the price and access method on this page before continuing. Package availability alone does not confirm its price or access conditions."
      : "请先查看价格与获取方式，再按本页说明操作。存在交付包不代表其价格或访问条件已经确认。";
  }

  return [
    {
      id: "localized-faq-workflow-access",
      question: isEnglish ? "How can I access this project?" : "如何获取这个项目？",
      answer: accessAnswer,
    },
    {
      id: "localized-faq-workflow-requirements",
      question: isEnglish ? "What should I check before using it?" : "使用前需要确认什么？",
      answer: isEnglish
        ? "Check the upstream setup instructions, runtime requirements, version, and the verification status shown on this page. A repository link does not mean ENHE has verified the complete workflow."
        : "请核对原仓库的安装说明、运行环境、版本及本页核验状态。提供仓库链接不代表 ENHE 已验证完整运行流程。",
    },
    {
      id: "localized-faq-workflow-costs",
      question: isEnglish ? "Does access include third-party services and permissions?" : "获取后是否包含第三方服务费用和使用许可？",
      answer: isEnglish
        ? "Check the upstream license and each service provider's terms. Model APIs, accounts, hosting, and other dependencies may have separate requirements or charges; follow the stated delivery scope."
        : "请查看原仓库许可证及各服务方的条款。模型 API、账号、部署资源等依赖可能另有使用条件或费用，请以明确标注的交付范围为准。",
    },
  ];
}

function buildGeneratedFaqQuestion(
  tool: LocalizedToolInput,
  locale: Locale,
  slot: number,
) {
  const zhName = normalizeText(tool.name || tool.englishName) || "该内容";
  const enName =
    resolveLocalizedToolIdentity(tool, "en").primaryName ||
    getDefaultToolLabel(tool.type, "en");

  if (locale === "en") {
    if (tool.type === "skill_learning") {
      return [
        `What is ${enName} for?`,
        `How do I access ${enName} after purchase?`,
        `Who is ${enName} suitable for?`,
        "Do I need prior experience before learning it?",
        "What result should I expect after learning it?",
      ][slot];
    }

    if (tool.type === "software") {
      return [
        `What is ${enName} used for?`,
        `How do I access ${enName} after purchase?`,
        "What should I check before using it?",
        "How should I use it in a real workflow?",
        "What support is available after purchase?",
      ][slot];
    }

    if (tool.type === "ai_skill") {
      return [
        "What does this skill pack help me do?",
        "Which AI assistants is it compatible with?",
        "How do I install and use this skill pack?",
        "What should I check before using it?",
        "Where can I get help with access or use?",
      ][slot];
    }

    if (tool.type === "ai_model") {
      return [
        `What can ${enName} do?`,
        `How do I download and run ${enName} locally?`,
        "What hardware and runtime does this model require?",
        "Which license applies to the model weights and code?",
        "Which inference tools or runtimes are compatible?",
      ][slot];
    }

    return [
      `What is this AI account service for?`,
      "How do I access it after purchase?",
      "What should I confirm before using it?",
      "Can I get support if I have questions?",
      "Will the service notes change over time?",
    ][slot];
  }

  if (tool.type === "skill_learning") {
    return [
      `${zhName}主要学习什么？`,
      "购买课程后如何开始学习？",
      `${zhName}适合哪些用户？`,
      "学习前需要具备基础吗？",
      "学完后可以获得什么结果？",
    ][slot];
  }

  if (tool.type === "software") {
    return [
      `${zhName}主要用来做什么？`,
      "购买软件后如何获取下载内容？",
      "使用前需要确认什么？",
      `${zhName}如何融入实际工作流？`,
      "遇到下载、安装或使用问题怎么办？",
    ][slot];
  }

  if (tool.type === "ai_skill") {
    return [
      `${zhName}是什么？`,
      `如何获取和使用${zhName}？`,
      `${zhName}适用于哪些 AI 智能体？`,
      "使用前需要确认什么？",
      "遇到获取或使用问题怎么办？",
    ][slot];
  }

  if (tool.type === "ai_model") {
    return [
      `${zhName}适合完成哪些任务？`,
      `如何下载并本地运行${zhName}？`,
      "运行该模型需要什么硬件和软件环境？",
      "模型权重和代码适用什么许可证？",
      "该模型兼容哪些推理工具或运行框架？",
    ][slot];
  }

  return [
    "这项AI账号服务主要提供什么支持？",
    "购买后如何查看服务说明？",
    "这类服务适合哪些使用场景？",
    "使用账号服务时需要注意什么？",
    "遇到访问或使用问题怎么办？",
  ][slot];
}

function buildGeneratedFaqAnswer(
  tool: LocalizedToolInput,
  locale: Locale,
  slot: number,
) {
  const zhName = normalizeText(tool.name || tool.englishName) || "该内容";
  const enName =
    resolveLocalizedToolIdentity(tool, "en").primaryName ||
    getDefaultToolLabel(tool.type, "en");
  const summary =
    locale === "en"
      ? buildEnglishToolSentence(tool)
      : buildLocalizedToolSummary(tool, locale);

  if (locale === "en") {
    if (slot === 0) return summary;

    if (tool.type === "skill_learning") {
      return [
        summary,
        `Follow the order page's payment and access instructions. Once access is unlocked, ${enName} course content, practical materials, and learning notes are available in your account center.`,
        "It is suitable for users who want to learn AI tools, prompts, automation workflows, and practical methods through a structured learning path.",
        "Most lessons start from practical scenarios and operating steps. If the course involves specific software, accounts, or local deployment, review the preparation notes first.",
        "Use the course to understand the workflow, practice the key steps, and turn the method into a repeatable work, learning, or content-production outcome.",
      ][slot];
    }

    if (tool.type === "software") {
      return [
        summary,
        `Follow the order page's payment and access instructions. Once access is unlocked, ${enName} download-link content, version notes, and usage guidance are available in your account center.`,
        "Check the system requirements, version notes, price, delivery scope, and whether the tool fits your device environment and current workflow.",
        "Start from a clear task, review the tool detail page and related tutorials, then test the output quality before using it in repeated work.",
        "You can review the current page notes and contact ENHE AI support for access, download, usage, or update-related guidance when needed.",
      ][slot];
    }

    if (tool.type === "ai_model") {
      return [
        summary,
        `Follow the listed access instructions to download ${enName}. Check the model card and license before deploying it locally.`,
        "Check memory, storage, supported hardware, quantization, and runtime requirements against your own device before downloading.",
        "Follow the model publisher's official setup instructions and test with non-sensitive data before using the model in a regular workflow.",
        "Model weights, source code, and third-party runtimes can have separate licenses and requirements. Review each one before use.",
      ][slot];
    }

    if (tool.type === "ai_skill") {
      return [
        summary,
        "Use only the AI agents listed on this product page. Compatibility and setup steps may vary by Skill.",
        "Follow the installation steps on the product page or in the delivered Skill files. If no steps are provided, check the compatible AI assistant's official instructions.",
        "Review the product instructions, required permissions, and any prerequisites before using the Skill.",
        "Check the delivery and support details on the product page, then contact ENHE AI support if you have an access or usage question.",
      ][slot];
    }

    return [
      summary,
      "Follow the payment and access instructions on the order page. Once access is unlocked, the service access notes, delivery scope, and compliance reminders are available in your account center.",
      "Review the service scope, delivery notes, platform rules, official platform policy, and support boundary before purchase or use.",
      "You can contact ENHE AI support for access guidance, usage suggestions, compliance guidance, and service-boundary clarification.",
      "ENHE AI may update page notes when platform policy, access conditions, delivery details, or support guidance changes.",
    ][slot];
  }

  if (tool.type === "skill_learning") {
    return [
      `${zhName}围绕 AI 工具使用、流程方法和实战落地展开，帮助你把学习内容转化为可执行的工作步骤。`,
      "请按订单页面显示的支付方式和解锁条件操作。权限解锁后，可在用户中心查看课程内容、学习资料、操作说明和相关补充信息。",
      "适合希望系统学习 AI 工具、提示词、自动化流程和实战方法的用户。建议先阅读课程介绍和目录，再判断是否符合当前目标。",
      "大多数内容会从实际场景和操作步骤切入。如果课程涉及特定软件、账号或本地部署环境，请先查看详情页中的适用条件和准备说明。",
      "你可以把课程中的方法用于内容创作、运营提效、工具配置或工作流搭建，并形成可复用的实践步骤。",
    ][slot];
  }

  if (tool.type === "software") {
    return [
      `${zhName}用于辅助完成 AI 工具应用、内容生产、流程处理或效率提升类任务。使用前建议结合详情页说明确认适用场景。`,
      "请按订单页面显示的支付方式和解锁条件操作。权限解锁后，可在用户中心查看对应软件的下载链接、版本信息和使用说明。",
      "请先查看系统要求、版本记录、产品介绍和使用教程，确认软件适合你的设备环境和工作流程。",
      "建议先明确要完成的任务，再按照详情页和教程进行小范围测试，确认输出质量、操作步骤和成本后再用于高频工作。",
      "可以先查看详情页、教程和版本说明；如果仍有问题，可联系 ENHE AI 客服获取下载、安装、使用或更新相关支持。",
    ][slot];
  }

  if (tool.type === "ai_model") {
    return [
      `${zhName}用于在本地设备或服务器部署 AI 模型。请结合详情页核对模型能力、硬件要求、运行框架和许可范围。`,
      "请按页面说明获取模型文件和部署资料；下载前核对文件来源、版本和许可证。",
      "请检查显存或内存、存储空间、支持的硬件、量化版本和推理框架，再确认设备是否满足运行要求。",
      "建议依据模型发布方的官方说明完成部署，并先使用非敏感数据进行小范围试运行。",
      "模型权重、源代码和第三方运行框架可能适用不同许可证或要求，请分别核对后再使用。",
    ][slot];
  }

  if (tool.type === "ai_skill") {
    return [
      `${zhName}用于在详情页标明的 AI 智能体中辅助完成特定任务；具体能力请以产品介绍和交付内容为准。`,
      "请以详情页列出的适用 AI 智能体和 Skill 自带的使用说明为准；不同 Skill 的兼容范围可能不同。",
      "请按产品页或技能包内提供的安装步骤操作；如果未提供步骤，请查看对应 AI 助手的官方说明。",
      "使用前请阅读产品说明、所需权限和前置条件，确认符合你的使用环境。",
      "请先查看产品页中的获取和支持说明；如有权限或使用问题，可联系 ENHE AI 客服。",
    ][slot];
  }

  return [
    "该服务主要提供AI工具订阅与账号使用支持、访问建议、交付说明和售后边界说明。使用前请遵守对应平台规则。",
    "请按订单页面显示的支付方式和解锁条件操作。权限解锁后，可在用户中心查看对应服务说明、交付范围、使用建议和支持入口。",
    "适合需要了解AI工具访问、订阅方案、账号使用边界和合规注意事项的用户。涉及第三方平台时，请以对应平台官方政策为准。",
    "请按对应平台规则合规使用，不承诺绕过平台限制，也不保证第三方平台政策长期不变。",
    "可联系ENHE AI客服获取使用建议和服务边界说明。平台能力、订阅规则和访问条件可能变化，请以当前页面说明为准。",
  ][slot];
}

function ensureMinimumLocalizedFaqItems(
  faqs: LocalizedFaqInput[],
  tool: LocalizedToolInput,
  locale: Locale,
) {
  const existingQuestions = new Set(
    faqs.map((faq) => normalizeText(faq.question).toLowerCase()),
  );
  const completed = [...faqs];

  for (
    let slot = 0;
    completed.length < minimumToolFaqCount && slot < minimumToolFaqCount;
    slot += 1
  ) {
    const question = buildGeneratedFaqQuestion(tool, locale, slot);
    const answer = buildGeneratedFaqAnswer(tool, locale, slot);
    const normalizedQuestion = normalizeText(question).toLowerCase();
    if (!question || !answer || existingQuestions.has(normalizedQuestion))
      continue;
    existingQuestions.add(normalizedQuestion);
    completed.push({
      id: `localized-faq-generated-${slot + 1}`,
      question,
      answer,
    });
  }

  return completed.slice(0, Math.max(completed.length, minimumToolFaqCount));
}

export function buildLocalizedToolFaqItems(
  faqs: LocalizedFaqInput[],
  tool: LocalizedToolInput,
  locale: Locale,
) {
  const localizedFaqs = faqs.map((faq) => ({
    ...faq,
    question: resolveLocalizedInlineCopy(faq.question, locale, normalizeText),
    answer: resolveLocalizedInlineCopy(faq.answer, locale, normalizeRichText),
  })).filter((faq) => faq.question.trim() && faq.answer.trim());

  if (tool.slug === "codex-api") {
    return locale === "en"
      ? [
          {
            id: "codex-api-local-settings-en",
            question: "Does switching a connection change local settings?",
            answer:
              "Yes. No manual configuration-file editing is required, but switching changes local connection settings for Codex.",
          },
          {
            id: "codex-api-backup-en",
            question: "What should I do before switching?",
            answer:
              "Back up local settings first and check that the connection method is listed by your current version.",
          },
          {
            id: "codex-api-support-scope-en",
            question: "Which connection methods are supported?",
            answer:
              "Use the connection options shown by your current version. This page does not imply support for options that are not listed there.",
          },
        ]
      : [
          {
            id: "codex-api-local-settings-zh",
            question: "切换连接时会修改本机设置吗？",
            answer: "会。无需手动编辑配置文件，但切换时会修改本机连接设置以切换 Codex 连接。",
          },
          {
            id: "codex-api-backup-zh",
            question: "切换前需要做什么？",
            answer: "请先备份本机设置，并确认当前版本实际列出的连接方式适用。",
          },
          {
            id: "codex-api-support-scope-zh",
            question: "具体支持哪些连接方式？",
            answer: "请以本机当前版本实际显示的连接选项为准；本页说明不扩展其支持范围。",
          },
        ];
  }

  if (tool.type === "ai_model" || tool.type === "comfyui_workflow" || tool.isMemberOnly) {
    return localizedFaqs.filter(({ question, answer }) => {
      const copy = `${question} ${answer}`;
      if (/账号服务|对应软件的下载链接|购买软件后|account service|after purchasing (?:the )?software/i.test(copy)) return false;
      if (tool.isMemberOnly && /点击购买|如何购买|购买后|how (?:do I|to) (?:buy|purchase)|after (?:purchase|purchasing)/i.test(copy)) return false;
      return locale === "zh" ||
        (isVisibleInEnglishContent(question, 2) && isVisibleInEnglishContent(answer, 5));
    });
  }

  const typeAppropriateFaqs = tool.type === "ai_skill"
    ? localizedFaqs.filter((faq) => {
        const copy = `${faq.question} ${faq.answer}`.toLowerCase();
        return !(
          copy.includes("ai账号服务") ||
          copy.includes("ai工具订阅与账号使用支持") ||
          copy.includes("购买软件后如何获取下载内容") ||
          copy.includes("对应软件的下载链接") ||
          copy.includes("ai account service")
        );
      })
    : localizedFaqs;

  if (tool.type === "ai_workflow") {
    const workflowFaqs = locale === "zh" ? localizedFaqs : localizedFaqs.filter((faq) =>
      isVisibleInEnglishContent(faq.question, 2) && isVisibleInEnglishContent(faq.answer, 5),
    );
    return workflowFaqs.length ? workflowFaqs : buildWorkflowFaqFallback(tool, locale);
  }

  if (locale === "zh") {
    if (!typeAppropriateFaqs.length)
      return ensureMinimumLocalizedFaqItems(
        buildChineseFaqFallback(tool),
        tool,
        locale,
      );
    if (tool.type !== "online")
      return ensureMinimumLocalizedFaqItems(typeAppropriateFaqs, tool, locale);

    return ensureMinimumLocalizedFaqItems(
      typeAppropriateFaqs.map((faq) => ({
        ...faq,
        answer: sanitizeAccountServiceRichCopy(faq.answer, "zh"),
      })),
      tool,
      locale,
    );
  }

  const visibleLocalizedFaqs = typeAppropriateFaqs.filter(
    (faq) =>
      isVisibleInEnglishContent(faq.question, 2) &&
      isVisibleInEnglishContent(faq.answer, 5),
  );

  return ensureMinimumLocalizedFaqItems(
    visibleLocalizedFaqs.length
      ? visibleLocalizedFaqs
      : buildEnglishFaqFallback(tool),
    tool,
    locale,
  );
}

function buildEnglishTutorialFallback(
  tool: LocalizedToolInput,
): LocalizedTutorialInput[] {
  const summary = buildEnglishToolSentence(tool);
  const accessText =
    tool.type === "software" || tool.type === "ai_skill" || tool.type === "ai_model" || tool.type === "comfyui_workflow"
      ? "Check the version, system requirements, price, and download access before using it in your workflow."
      : tool.type === "skill_learning"
        ? "Check the course scope, purchase status, and lesson access before starting the learning path."
        : "Review pricing, delivery notes, and access guidance before using the service.";

  return [
    {
      id: "localized-tutorial-access",
      title: "Access and usage guide",
      content: `${summary} ${accessText}`,
      notes: null,
      commonErrors: null,
      videoUrl: null,
    },
  ];
}

export function buildLocalizedToolTutorialItems(
  tutorials: LocalizedTutorialInput[],
  tool: LocalizedToolInput,
  locale: Locale,
) {
  const localizedTutorials = tutorials.map((tutorial) => ({
    ...tutorial,
    title: resolveLocalizedInlineCopy(tutorial.title, locale, normalizeText),
    content: resolveLocalizedInlineCopy(
      tutorial.content,
      locale,
      normalizeRichText,
    ),
    notes: resolveLocalizedInlineCopy(
      tutorial.notes,
      locale,
      normalizeRichText,
    ),
    commonErrors: resolveLocalizedInlineCopy(
      tutorial.commonErrors,
      locale,
      normalizeRichText,
    ),
  }));

  if (locale === "zh") {
    return localizedTutorials.filter((tutorial) =>
      [tutorial.title, tutorial.content, tutorial.notes, tutorial.commonErrors]
        .some((value) => Boolean(value?.trim())),
    );
  }

  const visibleLocalizedTutorials = localizedTutorials.filter(
    (tutorial) =>
      isVisibleInEnglishContent(tutorial.title, 2) &&
      isVisibleInEnglishContent(tutorial.content, 6),
  );

  if (tool.type === "ai_workflow") return visibleLocalizedTutorials;

  return visibleLocalizedTutorials.length
    ? visibleLocalizedTutorials
    : buildEnglishTutorialFallback(tool);
}
