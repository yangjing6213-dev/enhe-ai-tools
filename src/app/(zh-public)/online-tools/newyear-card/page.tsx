import { generateNewYearCardMetadata, NewYearCardPageShell } from "@/app/online-tools/newyear-card/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const dynamic = "force-dynamic";
export function generateMetadata() { return generateNewYearCardMetadata(); }
export default function NewYearCardPage() {
  return (<PublicSiteChrome forceLocale="zh"><NewYearCardPageShell /></PublicSiteChrome>);
}
