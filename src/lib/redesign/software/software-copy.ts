import type { RedesignLocale } from "@/components/redesign/types";

export type SoftwareSectionCopy = {
  heading: string;
  description: string;
};

export type SoftwarePageCopy = {
  h1: string;
  intro: string;
};

export type SoftwareActionCopy = {
  detail: string;
  loadMore: string;
  pageTwo: string;
};

export type SoftwareCopy = {
  page: SoftwarePageCopy;
  sections: {
    newReleases: SoftwareSectionCopy;
    featuredProducts: SoftwareSectionCopy;
    allProducts: SoftwareSectionCopy;
  };
  actions: SoftwareActionCopy;
};

export const SOFTWARE_COPY: Record<RedesignLocale, SoftwareCopy> = {
  zh: {
    page: {
      h1: "精选 AI 工具",
      intro: "按真实任务找到已公开的 ENHE AI 工具、课程和效率入口，再进入对应详情页了解价格与使用教程。",
    },
    sections: {
      newReleases: {
        heading: "最新推荐",
        description: "公开页面中最近呈现的四个工具入口。",
      },
      featuredProducts: {
        heading: "精选推荐",
        description: "两项适合对比浏览的代表性公开产品。",
      },
      allProducts: {
        heading: "全部AI工具",
        description: "按分类浏览十一个已冻结的公开产品与课程入口。",
      },
    },
    actions: {
      detail: "查看详情",
      loadMore: "加载更多",
      pageTwo: "第 2 页",
    },
  },
  en: {
    page: {
      h1: "Featured AI tools",
      intro: "Find public ENHE AI tools, courses, and a free audit by task, then open the matching detail page for price and boundaries.",
    },
    sections: {
      newReleases: {
        heading: "New releases",
        description: "Four entries recently presented in the public catalog.",
      },
      featuredProducts: {
        heading: "Featured products",
        description: "Two public products chosen for side-by-side browsing.",
      },
      allProducts: {
        heading: "All products",
        description: "Browse the full set of eleven frozen public products and course entries.",
      },
    },
    actions: {
      detail: "View details",
      loadMore: "Load more",
      pageTwo: "Page 2",
    },
  },
};

export const AI_MODEL_COPY: Record<RedesignLocale, SoftwareCopy> = {
  zh: {
    page: {
      h1: "本地部署 AI 模型",
      intro: "查找适合个人电脑或本地服务器运行的模型与部署资源。查看模型能力、设备要求、运行方式和许可说明，再判断是否适合你的本地环境。",
    },
    sections: {
      newReleases: { heading: "近期发布", description: "查看近期收录的本地部署模型。" },
      featuredProducts: { heading: "精选模型", description: "浏览在本站精选展示的本地部署模型。" },
      allProducts: { heading: "全部本地部署模型", description: "按模型方向筛选，查看模型卡片和详细部署信息。" },
    },
    actions: SOFTWARE_COPY.zh.actions,
  },
  en: {
    page: {
      h1: "AI models for local deployment",
      intro: "Find models and deployment resources for personal computers or local servers. Review capabilities, hardware requirements, run instructions, and license details before choosing a model for your environment.",
    },
    sections: {
      newReleases: { heading: "Recent additions", description: "Recently listed models for local deployment." },
      featuredProducts: { heading: "Featured models", description: "Explore selected local deployment models listed on ENHE AI." },
      allProducts: { heading: "All local deployment models", description: "Filter by model family and open a card for deployment details." },
    },
    actions: SOFTWARE_COPY.en.actions,
  },
};

export const AI_WORKFLOW_COPY: Record<RedesignLocale, SoftwareCopy> = {
  zh: {
    page: {
      h1: "ComfyUI AI 工作流",
      intro: "查找可在 ComfyUI 中使用的图像、视频、对话与多模态工作流。查看节点依赖、模型要求、输入示例和运行说明，再下载或按步骤配置。",
    },
    sections: {
      newReleases: { heading: "最新工作流", description: "最近发布的 ComfyUI 工作流。" },
      featuredProducts: { heading: "精选工作流", description: "按生成任务浏览经过整理的工作流。" },
      allProducts: { heading: "全部 AI 工作流", description: "从分类筛选 ComfyUI 工作流，并在详情页查看依赖与配置方式。" },
    },
    actions: SOFTWARE_COPY.zh.actions,
  },
  en: {
    page: {
      h1: "ComfyUI AI workflows",
      intro: "Find ComfyUI workflows for images, video, chat, and multimodal tasks. Review node dependencies, model requirements, input examples, and setup notes before downloading or configuring a workflow.",
    },
    sections: {
      newReleases: { heading: "New workflows", description: "Recently published ComfyUI workflows." },
      featuredProducts: { heading: "Featured workflows", description: "Explore curated workflows by generation task." },
      allProducts: { heading: "All AI workflows", description: "Filter ComfyUI workflows by task and open a detail page for dependencies and setup." },
    },
    actions: SOFTWARE_COPY.en.actions,
  },
};
