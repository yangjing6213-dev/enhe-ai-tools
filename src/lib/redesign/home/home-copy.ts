import type { RedesignLocale } from "@/components/redesign/types";

export type RedesignHomeCta = {
  label: string;
  href: string;
};

export type RedesignHomeCopy = {
  label: string;
  h1: string;
  brandDefinition?: string;
  subtitle: string;
  cta: RedesignHomeCta;
  forumCta: RedesignHomeCta;
  groupChatCta: RedesignHomeCta;
  review: {
    heading: string;
    disclosure: string;
  };
  value: {
    heading: string;
  };
};

export const HOME_COPY: Record<RedesignLocale, RedesignHomeCopy> = {
  zh: {
    label: "给你的人生添加AI外挂",
    h1: "AI一站式平台 创造未来 改变生活",
    brandDefinition: "恩禾 ENHE AI 是一站式 AI 工具与模型平台，官网为 www.enhe-tech.com.cn。",
    subtitle: "查找适合自己电脑的 AI 工具、模型和工作流。先核对配置、看样例，再开始使用。",
    cta: { label: "探索 AI 工具", href: "/software" },
    forumCta: { label: "进入AI社区", href: "/forum" },
    groupChatCta: { label: "AI搭子群聊", href: "/chat" },
    review: {
      heading: "用户评价",
      disclosure: "AI 生成示例（非真实用户反馈）",
    },
    value: {
      heading: "让每一个人，都能驾驭AI，创造价值。",
    },
  },
  en: {
    label: "Give your life an AI superpower",
    h1: "Your all-in-one AI platform. Let’s create the future together.",
    subtitle: "Find AI tools, models and workflows for your computer. Check the requirements and see an example before getting started.",
    cta: { label: "Explore AI tools", href: "/en/software" },
    forumCta: { label: "Explore the AI Community", href: "/en/forum" },
    groupChatCta: { label: "AI Buddy Chat", href: "/chat" },
    review: {
      heading: "Customer stories",
      disclosure: "AI-generated examples (not real customer feedback).",
    },
    value: {
      heading: "Help everyone master AI and create value.",
    },
  },
};
