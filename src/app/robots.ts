import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

const privateDisallow = [
  "/admin",
  "/en/admin",
  "/dashboard",
  "/user-center",
  "/checkout",
  "/payment",
  "/orders",
  "/en/orders",
  "/user",
  "/en/user",
  "/login",
  "/en/login",
  "/register",
  "/en/register",
  "/search",
  "/en/search",
  "/chat",
  "/en/chat",
  "/redesign-preview",
  "/api",
];

const publicAllow = [
  "/",
  "/about",
  "/llms.txt",
  "/ai-news",
  "/ai-trends",
  "/software",
  "/ai-models",
  "/account-services",
  "/skill-learning",
  "/product-paths",
  "/product-demos",
  "/api/uploads/",
  "/api/tool-images$",
  "/api/tool-images?id=",
  "/api/tool-images?src=cos%3A%2F%2F",
  "/api/tool-videos?src=cos%3A%2F%2F",
  "/api/ai-workflows/covers/",
];

const answerEngineUserAgents = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "anthropic-ai",
  "Googlebot",
  "GoogleOther",
  "Google-Extended",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "Baiduspider",
  "Sogou web spider",
  "360Spider",
  "YisouSpider",
  "Bytespider",
  "Doubaobot",
  "KimiBot",
  "MoonshotBot",
  "DeepSeekBot",
  "BingPreview",
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...answerEngineUserAgents.map((userAgent) => ({
        userAgent,
        allow: publicAllow,
        disallow: privateDisallow,
      })),
      {
        userAgent: "*",
        allow: publicAllow,
        disallow: privateDisallow,
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
