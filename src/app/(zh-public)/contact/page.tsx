import { ContactPageShell, contactMetadata } from "@/app/contact/page-shell";

export const metadata = contactMetadata("zh");

export default function ContactPage() {
  return <ContactPageShell locale="zh" />;
}
