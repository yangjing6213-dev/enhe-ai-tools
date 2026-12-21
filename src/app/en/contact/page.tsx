import { ContactPageShell, contactMetadata } from "@/app/contact/page-shell";

export const metadata = contactMetadata("en");

export default function ContactPage() {
  return <ContactPageShell locale="en" />;
}
