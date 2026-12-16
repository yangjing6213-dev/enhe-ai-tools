export const SITE_ENTRY_NOTICE_SESSION_KEY = "enhe-entry-notice-dismissed-v1";

export function isSiteEntryNoticeHomePath(pathname: string) {
  return pathname === "/" || pathname === "/en";
}
