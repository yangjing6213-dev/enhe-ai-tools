import { MembershipPageShell, membershipMetadata } from "@/app/membership/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const metadata = membershipMetadata("en");

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return (
    <PublicSiteChrome forceLocale="en" showFooterMascot={false}>
      <MembershipPageShell locale="en" status={status} />
    </PublicSiteChrome>
  );
}
