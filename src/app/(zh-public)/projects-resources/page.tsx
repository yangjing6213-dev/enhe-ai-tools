import type { Metadata } from "next";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { Container } from "@/components/ui";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...buildPageMetadata({
      title: "项目与资料 - ENHE AI",
      description: "项目与资料目录目前没有公开内容。",
      path: "/projects-resources",
      locale: "zh_CN",
      localeKey: "zh",
    }),
    robots: { index: false, follow: true },
  };
}

export default function ProjectsResourcesPage() {
  return (
    <PublicSiteChrome forceLocale="zh">
      <main>
        <Container className="min-h-[42vh] py-16">
          <h1 className="text-3xl font-semibold">项目与资料</h1>
          <p className="mt-4 text-muted-foreground">当前没有公开的项目或资料。</p>
        </Container>
      </main>
    </PublicSiteChrome>
  );
}
