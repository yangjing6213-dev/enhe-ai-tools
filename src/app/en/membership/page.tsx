import { MembershipPageShell, membershipMetadata } from "@/app/membership/page-shell";

export const metadata = membershipMetadata("en");

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ status?: string; product?: string; plan?: string }> }) {
  const { status, product, plan } = await searchParams;
  return <MembershipPageShell locale="en" status={status} product={product} plan={plan} />;
}
