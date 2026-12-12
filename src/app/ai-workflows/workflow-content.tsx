import { ToolRichContent } from "@/components/tool-rich-content";

const sectionHeadings = new Set([
  "项目简介", "项目使用场景", "项目作用与解决的问题", "项目使用方法", "项目安装方法", "来源与使用说明",
  "Project overview", "Use cases", "What it does and problems it solves", "How to use", "Installation", "Source and usage notes",
]);

export function AiWorkflowContent({ content, toolId }: { content: string; toolId?: string }) {
  const sections: { heading?: string; body: string }[] = [];
  let heading: string | undefined;
  let start = 0;
  let inCode = false;

  for (const match of content.matchAll(/^[^\S\r\n]*```[^\r\n]*|^## ([^\r\n]+)\r?$/gm)) {
    const sectionHeading = match[1];
    if (sectionHeading === undefined) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !sectionHeadings.has(sectionHeading)) continue;
    const body = content.slice(start, match.index).trim();
    if (heading || body) sections.push({ heading, body });
    heading = sectionHeading;
    start = match.index + match[0].length;
  }
  const body = content.slice(start).trim();
  if (heading || body) sections.push({ heading, body });

  return (
    <div className="space-y-6">
      {sections.map((section, index) => (
        <section key={index}>
          {section.heading ? <h3 className="mb-3 text-xl font-semibold text-[#F6FAFF]">{section.heading}</h3> : null}
          <ToolRichContent content={section.body} toolId={toolId} />
        </section>
      ))}
    </div>
  );
}
