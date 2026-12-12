import { MembershipPageShell, membershipMetadata } from "@/app/membership/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const metadata = membershipMetadata("zh");

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ status?: string; product?: string }> }) {
  const { status, product } = await searchParams;
  return (
    <PublicSiteChrome forceLocale="zh" showFooterMascot={false}>
      <MembershipPageShell locale="zh" status={status} product={product} />
    </PublicSiteChrome>
  );
}
