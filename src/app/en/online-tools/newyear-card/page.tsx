import { renderWordsEditorPage, wordsEditorMetadata, type WordsEditorPageProps } from "@/app/online-tools/newyear-card/page-shell";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return wordsEditorMetadata("en");
}

export default function NewYearCardPage(props: WordsEditorPageProps) {
  return renderWordsEditorPage("en", props);
}
