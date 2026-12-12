import type { Metadata } from "next";
import { PublicSiteChrome } from "@/components/public-site-chrome";
import { Container } from "@/components/ui";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...buildPageMetadata({
      title: "Projects & Resources - ENHE AI",
      description: "There are currently no public projects or resources in this directory.",
      path: "/projects-resources",
      locale: "en_US",
      localeKey: "en",
    }),
    robots: { index: false, follow: true },
  };
}

export default function EnglishProjectsResourcesPage() {
  return (
    <PublicSiteChrome forceLocale="en">
      <main>
        <Container className="min-h-[42vh] py-16">
          <h1 className="text-3xl font-semibold">Projects &amp; Resources</h1>
          <p className="mt-4 text-muted-foreground">There are currently no public projects or resources.</p>
        </Container>
      </main>
    </PublicSiteChrome>
  );
}
