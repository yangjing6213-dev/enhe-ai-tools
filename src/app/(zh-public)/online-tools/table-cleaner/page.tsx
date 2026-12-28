import {
  generateTableCleanerMetadata,
  TableCleanerPageShell,
} from "@/app/online-tools/table-cleaner/page-shell";
import { PublicSiteChrome } from "@/components/public-site-chrome";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return generateTableCleanerMetadata();
}

export default function TableCleanerPage() {
  return (
    <PublicSiteChrome forceLocale="zh">
      <TableCleanerPageShell />
    </PublicSiteChrome>
  );
}
