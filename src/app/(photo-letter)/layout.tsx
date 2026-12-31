import { RootDocument, sharedRootMetadata } from "@/app/root-layout-shared";
import "./viewer.css";

export const metadata = sharedRootMetadata;

export default function PhotoLetterLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootDocument lang="zh-CN" disableLegacyVisualEffects>
      {children}
    </RootDocument>
  );
}
