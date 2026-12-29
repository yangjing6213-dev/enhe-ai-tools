import { EmojiField, EmojiTextarea } from "@/app/admin/emoji-textarea";
import Link from "next/link";
import Image from "next/image";
import { deleteToolAction, upsertToolAction } from "@/app/admin/actions";
import { AdminContentShell, Field, inputClass, selectClass, SubmitButton, textareaClass } from "@/app/admin/admin-ui";
import { supportsMemberDownloads } from "@/lib/membership-plans";
import { HoldDeleteForm } from "@/components/hold-delete-form";
import { ToolMediaUploadGuard } from "@/app/admin/tool-media-upload-guard";
import { RichTextEditor } from "@/components/rich-text-editor";
import { ToolVideoUploadField } from "@/app/admin/tool-video-upload-field";
import { AiSkillPackageUploadField } from "@/app/admin/ai-skill-package-upload-field";
import { ToolUsageEditor } from "@/app/admin/tool-usage-editor";
import { supportedAiAgentOptions } from "@/lib/ai-skill";
import { getAdminToolBasePath, getAdminToolEditPath, getAdminToolNewPath } from "@/lib/admin-tool-routes";
import { ADMIN_TOOL_DELETE_PROTECTED_RECORDS, decideAdminToolHardDelete } from "@/lib/admin-delete-protection";
import type { Locale } from "@/lib/i18n";
import { resolveToolImageSrc } from "@/lib/tool-image";
import { getPrimaryToolPrice, type ToolPriceSpecStatus } from "@/lib/tool-price-specs";
import { getToolPublishIssues } from "@/lib/tool-publish-check";
import { normalizeToolUsageSteps } from "@/lib/tool-usage-instructions";
import { isFeaturedCatalog, type CatalogSelection } from "@/lib/catalog-featured";
import { CatalogFeatureCheckbox, CatalogFeaturePanel } from "./catalog-feature-panel";

type AdminToolType = "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";

type ToolItem = {
  id: string;
  name: string;
  englishName: string | null;
  slug: string;
  type: AdminToolType;
  status: string;
  sortOrder: number;
  shortDescription: string;
  valueProposition: string | null;
  englishValueProposition: string | null;
  content: string;
  coverImage: string | null;
  screenshots: string[];
  videoUrl: string | null;
  videoTitle: string | null;
  videoDescription: string | null;
  videoUrl2: string | null;
  videoTitle2: string | null;
  videoDescription2: string | null;
  videoUrl3: string | null;
  videoTitle3: string | null;
  videoDescription3: string | null;
  version: string | null;
  systemRequirement: string | null;
  creatorId?: string | null;
  creator?: { id: string; nickname: string | null; avatar: string | null; creatorBio: string | null } | null;
  securityReviewedAt?: Date | string | null;
  supportedAgents: string[];
  isVipRequired: boolean;
  isMemberOnly?: boolean;
  isDownloadPaid: boolean;
  isDownloadLinkVipOnly: boolean;
  isHomeRecommended: boolean;
  downloadPrice: unknown;
  onlineUrl: string | null;
  downloadFileId: string | null;
  deliveryMode?: string;
  usageSteps?: unknown;
  installPrompt?: string | null;
  downloadFile?: { fileName: string; filePath: string; fileUrl: string | null; fileSize: bigint | null } | null;
  priceSpecs?: ToolPriceSpecItem[];
  categoryId: string | null;
  category?: { name: string } | null;
  _count?: { orders: number; purchases: number };
};

type ToolCategoryItem = { id: string; name: string; type: string };
type ToolPriceSpecItem = { id: string; name: string; price: unknown; sortOrder: number; status: ToolPriceSpecStatus; _count?: { orders: number; purchases: number } };
type Notice = Record<string, string | undefined>;
type ToolListFilters = { q: string; status?: string; categoryId?: string; page: number };

const statusTextZh: Record<string, string> = {
  draft: "草稿",
  published: "发布",
  offline: "下架"
};

const statusTextEn: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  offline: "Offline"
};

const statusClass: Record<string, string> = {
  draft: "enhe-admin-tool-status--draft",
  published: "enhe-admin-tool-status--published",
  offline: "enhe-admin-tool-status--offline"
};

function NoticeBar({ notice, locale }: { notice?: Notice; locale: Locale }) {
  const copy = toolAdminCopy[locale];
  if (notice?.saved) {
    return <p className="status-success mt-4">{copy.saved}</p>;
  }
  if (notice?.deleted) {
    return <p className="status-success mt-4">{copy.deleted}</p>;
  }
  if (notice?.error === ADMIN_TOOL_DELETE_PROTECTED_RECORDS) return null;
  if (notice?.error) {
    return <p className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-100">{copy.failed}: {notice.error}</p>;
  }
  return null;
}

function formatPrice(price: unknown) {
  const value = Number(price ?? 0);
  return Number.isFinite(value) ? `¥${value.toFixed(2)}` : "¥0.00";
}

function getDirectDownloadUrl(tool?: ToolItem) {
  const file = tool?.downloadFile;
  if (!file?.fileUrl) return "";
  return file.filePath === file.fileUrl ? file.fileUrl : "";
}

function getToolDisplayPrice(tool: ToolItem) {
  return getPrimaryToolPrice(tool.priceSpecs ?? [], tool.downloadPrice);
}

function hasToolPrice(tool: ToolItem) {
  return getToolDisplayPrice(tool) > 0;
}

function buildEditorPriceSpecRows(tool?: ToolItem) {
  const existing = [...(tool?.priceSpecs ?? [])].sort((left, right) => left.sortOrder - right.sortOrder);
  const legacyRows = !existing.length && Number(tool?.downloadPrice ?? 0) > 0
    ? [{
        id: "",
        name: tool?.type === "online" ? "默认服务" : "默认授权",
        price: tool?.downloadPrice ?? 0,
        sortOrder: 0,
        status: "active" as ToolPriceSpecStatus
      }]
    : [];
  const rows = [...existing, ...legacyRows].map((spec, index) => ({
    id: spec.id,
    name: spec.name,
    price: spec.price,
    sortOrder: spec.sortOrder ?? index,
    status: spec.status
  }));
  while (rows.length < 4) {
    rows.push({ id: "", name: "", price: "", sortOrder: rows.length, status: "disabled" as ToolPriceSpecStatus });
  }
  return rows.slice(0, 20);
}

function Badge({ children, className = "" }: React.PropsWithChildren<{ className?: string }>) {
  return <span className={`rounded-full border px-3 py-1 text-xs ${className}`}>{children}</span>;
}

export function ToolAdminList({
  title,
  type,
  locale = "zh",
  tools,
  featured,
  notice,
  categories = [],
  filters,
  total,
  pageCount,
  buildPageHref
}: {
  title: string;
  type: AdminToolType;
  locale?: Locale;
  tools: ToolItem[];
  featured?: CatalogSelection;
  notice?: Notice;
  categories?: ToolCategoryItem[];
  filters?: ToolListFilters;
  total?: number;
  pageCount?: number;
  buildPageHref?: (page: number) => string;
}) {
  const copy = toolAdminCopy[locale];
  const statusText = locale === "en" ? statusTextEn : statusTextZh;
  const listPath = getAdminToolBasePath(type);
  const matchingCategories = categories.filter((category) => category.type === type);
  const isAccountService = type === "online";
  const isSkillLearning = type === "skill_learning";
  const isAiSkill = type === "ai_skill";
  const isAiModel = type === "ai_model";
  const isComfyUiWorkflow = type === "comfyui_workflow";

  return (
    <AdminContentShell className="enhe-admin-tool-workflow">
      <div className="enhe-admin-content-toolbar flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="enhe-admin-title text-3xl font-semibold">{title}</h1>
          <p className="enhe-admin-intro mt-3 max-w-3xl text-sm leading-6 text-[#8B95A7]">
            {isComfyUiWorkflow ? copy.comfyUiWorkflowListIntro : isAiModel ? copy.aiModelListIntro : isAiSkill ? copy.aiSkillListIntro : isSkillLearning ? copy.courseListIntro : isAccountService ? copy.serviceListIntro : copy.listIntro}
          </p>
        </div>
        <Link href={getAdminToolNewPath(type)} className="enhe-admin-tool-primary-action rounded-full bg-[var(--marketing-accent)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-[var(--blue-12)]">
          {isComfyUiWorkflow ? copy.newComfyUiWorkflow : isAiModel ? copy.newAiModel : isAiSkill ? copy.newAiSkill : isSkillLearning ? copy.newCourse : isAccountService ? copy.newService : copy.newTool}
        </Link>
      </div>

      <NoticeBar notice={notice} locale={locale} />

      {filters && buildPageHref ? (
        <>
          <form className="filter-surface enhe-admin-content-form enhe-admin-tool-filter-form mt-6 grid gap-3 md:grid-cols-[1fr_180px_220px_auto]" action={listPath}>
            <input name="q" defaultValue={filters.q} placeholder={isSkillLearning ? copy.courseSearchPlaceholder : isAccountService ? copy.serviceSearchPlaceholder : copy.searchPlaceholder} className={inputClass} />
            <select name="status" defaultValue={filters.status ?? ""} className={selectClass}>
              <option value="">{copy.allStatus}</option>
              <option value="draft">{statusText.draft}</option>
              <option value="published">{statusText.published}</option>
              <option value="offline">{statusText.offline}</option>
            </select>
            <select name="categoryId" defaultValue={filters.categoryId ?? ""} className={selectClass}>
              <option value="">{copy.allCategories}</option>
              {matchingCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <button className="rounded-full border border-white/12 px-5 py-3 text-sm font-semibold text-[#E8EEF8]">{copy.filter}</button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#8B95A7]">
            <span>{copy.pagination.replace("{total}", String(total ?? tools.length)).replace("{page}", String(filters.page)).replace("{pageCount}", String(pageCount ?? 1))}</span>
            <div className="flex gap-2">
              <Link
                href={buildPageHref(filters.page - 1)}
                aria-disabled={filters.page <= 1}
                className={`rounded-full border border-white/12 px-4 py-2 ${filters.page <= 1 ? "pointer-events-none opacity-40" : ""}`}
              >
                {copy.prev}
              </Link>
              <Link
                href={buildPageHref(filters.page + 1)}
                aria-disabled={filters.page >= (pageCount ?? 1)}
                className={`rounded-full border border-white/12 px-4 py-2 ${filters.page >= (pageCount ?? 1) ? "pointer-events-none opacity-40" : ""}`}
              >
                {copy.next}
              </Link>
            </div>
          </div>
        </>
      ) : null}

      <ToolListFeatures type={type} selection={featured} locale={locale}>
        <div className="enhe-admin-tool-table-heading grid min-w-[1080px] grid-cols-[1.4fr_0.8fr_0.6fr_0.8fr_1.1fr_0.6fr] gap-4 border-b border-white/10 px-5 py-3 text-xs uppercase tracking-wide text-[#8B95A7]">
          <span>{isSkillLearning ? copy.course : isAccountService ? copy.service : copy.tool}</span>
          <span>{copy.category}</span>
          <span>{copy.status}</span>
          <span>{isSkillLearning ? copy.coursePrice : isAccountService ? copy.servicePrice : copy.accessPrice}</span>
          <span>{copy.publishCheck}</span>
          <span className="text-right">{copy.actions}</span>
        </div>

        {tools.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[#8B95A7]">{isSkillLearning ? copy.noCourses : isAccountService ? copy.noServices : copy.noTools}</div>
        ) : (
          <div className="enhe-admin-tool-list-rows min-w-[1080px] divide-y divide-white/10">
            {tools.map((tool) => {
              const publishIssues = getToolPublishIssues(tool);
              const coverImage = resolveToolImageSrc(tool.coverImage);
              const displayPrice = getToolDisplayPrice(tool);

              return (
                <div key={tool.id} className="enhe-admin-tool-list-row grid grid-cols-[1.4fr_0.8fr_0.6fr_0.8fr_1.1fr_0.6fr] items-center gap-4 px-5 py-4 text-sm transition-colors">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B1220]">
                      {coverImage ? (
                        <Image src={coverImage} alt={tool.name} fill className="object-cover" sizes="96px" unoptimized />
                      ) : (
                        <div className="enhe-admin-tool-empty-image absolute inset-0" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-[#E8EEF8]">{tool.name}</p>
                      {tool.englishName ? <p className="mt-1 break-words text-xs font-medium text-[var(--marketing-accent)]">{tool.englishName}</p> : null}
                      <p className="mt-1 text-xs text-[#8B95A7]">{tool.slug}</p>
                      {featured ? <CatalogFeatureCheckbox id={tool.id} name={tool.name} published={tool.status === "published"} /> : null}
                    </div>
                  </div>
                  <div className="text-[#C5D0E2]">{tool.category?.name ?? copy.uncategorized}</div>
                  <div>
                    <Badge className={statusClass[tool.status] ?? statusClass.draft}>{statusText[tool.status] ?? tool.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-center">
                    {hasToolPrice(tool) ? (
                      <Badge className="enhe-admin-tool-price">{formatPrice(displayPrice)}</Badge>
                    ) : (
                      <Badge className="enhe-admin-tool-status--draft">{copy.free}</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-center">
                    {publishIssues.length ? (
                      <>
                        {publishIssues.slice(0, 3).map((issue) => (
                          <Badge key={issue} className="enhe-admin-tool-status--warning">{localizePublishIssue(issue, locale)}</Badge>
                        ))}
                        {publishIssues.length > 3 ? <Badge className="enhe-admin-tool-status--draft">+{publishIssues.length - 3}</Badge> : null}
                      </>
                    ) : (
                      <Badge className="enhe-admin-tool-status--published">{copy.publishable}</Badge>
                    )}
                  </div>
                  <div className="text-right">
                    <Link href={getAdminToolEditPath(type, tool.id)} className="enhe-admin-tool-edit-action rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-[#E8EEF8] transition hover:border-[var(--marketing-accent)]/50 hover:text-[var(--marketing-accent)]">
                      {copy.viewEdit}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ToolListFeatures>
    </AdminContentShell>
  );
}

function ToolListFeatures({ type, selection, locale, children }: React.PropsWithChildren<{
  type: AdminToolType;
  selection?: CatalogSelection;
  locale: Locale;
}>) {
  const table = (
    <div data-tool-type={type} className="enhe-admin-content-table enhe-admin-tool-table mt-8 overflow-x-auto rounded-2xl border border-white/12 bg-white/6">
      {children}
    </div>
  );
  return selection ? <CatalogFeaturePanel selection={selection} locale={locale}>{table}</CatalogFeaturePanel> : table;
}

export function ToolEditor({
  title,
  type,
  locale = "zh",
  tool,
  categories,
  notice,
  currentUser
}: {
  title: string;
  type: AdminToolType;
  locale?: Locale;
  tool?: ToolItem;
  categories: ToolCategoryItem[];
  notice?: Notice;
  currentUser?: { id: string; nickname: string | null; creatorBio: string | null };
}) {
  const copy = toolAdminCopy[locale];
  const statusText = locale === "en" ? statusTextEn : statusTextZh;
  const editorPath = getAdminToolEditPath(type, tool?.id ?? "new");
  const listPath = getAdminToolBasePath(type);
  const matchingCategories = categories.filter((category) => category.type === type);
  const directDownloadUrl = getDirectDownloadUrl(tool);
  const isAccountService = type === "online";
  const isSkillLearning = type === "skill_learning";
  const isAiSkill = type === "ai_skill";
  const isAiWorkflow = type === "ai_workflow";
  const isAiModel = type === "ai_model";
  const isComfyUiWorkflow = type === "comfyui_workflow";
  const priceSpecRows = buildEditorPriceSpecRows(tool);
  const priceSpecProtectedCounts = (tool?.priceSpecs ?? []).reduce(
    (counts, priceSpec) => ({
      orders: counts.orders + (priceSpec._count?.orders ?? 0),
      purchases: counts.purchases + (priceSpec._count?.purchases ?? 0),
    }),
    { orders: 0, purchases: 0 },
  );
  const deleteDecision = tool
    ? decideAdminToolHardDelete({
        orders: (tool._count?.orders ?? 0) + priceSpecProtectedCounts.orders,
        purchases: (tool._count?.purchases ?? 0) + priceSpecProtectedCounts.purchases,
      })
    : null;

  return (
    <AdminContentShell className="enhe-admin-tool-workflow">
      <div className="enhe-admin-content-toolbar flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="enhe-admin-title text-3xl font-semibold">{title}</h1>
          <p className="enhe-admin-intro mt-3 max-w-3xl text-sm leading-6 text-[#8B95A7]">
            {isComfyUiWorkflow ? copy.comfyUiWorkflowEditorIntro : isAiSkill ? copy.aiSkillEditorIntro : isAiModel ? copy.aiModelEditorIntro : isSkillLearning ? copy.courseEditorIntro : isAccountService ? copy.serviceEditorIntro : copy.editorIntro}
          </p>
        </div>
        <Link href={listPath} className="enhe-admin-tool-back-action rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-[#E8EEF8] transition hover:border-[var(--marketing-accent)]/50 hover:text-[var(--marketing-accent)]">
          {copy.backToList}
        </Link>
      </div>

      <NoticeBar notice={notice} locale={locale} />

      <form action={upsertToolAction} className="enhe-admin-tool-editor-form mt-8 grid gap-6">
        {tool ? <input type="hidden" name="id" value={tool.id} /> : null}
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="returnTo" value={editorPath} />
        <input type="hidden" name="coverImage" value={tool?.coverImage ?? ""} />
        {!isAiSkill ? <input type="hidden" name="downloadFileId" value={tool?.downloadFileId ?? ""} /> : null}
        <input type="hidden" name="downloadPrice" value={isAiWorkflow ? String(tool?.downloadPrice ?? 0) : "0"} />

        <EditorSection title={copy.basicSection} intro={isComfyUiWorkflow ? copy.basicComfyUiWorkflowIntro : isAiModel ? copy.basicAiModelIntro : isAccountService ? copy.basicServiceIntro : isSkillLearning ? copy.basicCourseIntro : copy.basicToolIntro}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={isSkillLearning ? copy.courseName : isAccountService ? copy.serviceName : copy.toolName}>
              <input name="name" required defaultValue={tool?.name ?? ""} className={inputClass} />
            </Field>
            <Field label={copy.englishName}>
              <input name="englishName" defaultValue={tool?.englishName ?? ""} placeholder={copy.englishNamePlaceholder} className={inputClass} />
            </Field>
            <Field label="Slug">
              <input name="slug" defaultValue={tool?.slug ?? ""} placeholder={copy.slugPlaceholder} className={inputClass} />
            </Field>
            <Field label={copy.category}>
              <select name="categoryId" defaultValue={tool?.categoryId ?? ""} className={selectClass}>
                <option value="">{copy.uncategorized}</option>
                {matchingCategories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </Field>
            <Field label={copy.status}>
              <select name="status" defaultValue={tool?.status ?? "draft"} className={selectClass}>
                <option value="draft">{statusText.draft}</option>
                <option value="published">{statusText.published}</option>
                <option value="offline">{statusText.offline}</option>
              </select>
            </Field>
            <Field label={copy.sortOrder}>
              <input name="sortOrder" type="number" defaultValue={tool?.sortOrder ?? 0} className={inputClass} />
            </Field>
          </div>
        </EditorSection>

        <EditorSection title={copy.displaySection} intro={copy.displaySectionIntro}>
          <div className="grid gap-4 md:grid-cols-2">
            {!isFeaturedCatalog(type) ? (
              <>
                <label className="flex min-h-14 items-center gap-3 rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#F6FAFF]">
                  <input name="isHomeRecommended" type="checkbox" defaultChecked={tool?.isHomeRecommended ?? false} /> {copy.homeRecommended}
                </label>
                <p className="text-xs leading-5 text-[#8B95A7] md:col-span-2">{copy.homeRecommendedHint}</p>
              </>
            ) : (
              <Link className="text-sm text-[var(--enhe-action)] underline md:col-span-2" href={getAdminToolBasePath(type)}>
                {locale === "en" ? "Manage featured picks in the list" : "精选推荐请在列表中设置"}
              </Link>
            )}
            <Field label={copy.coverUpload}>
              <ToolMediaUploadGuard name="coverImageFile" inputClass={inputClass} />
              <span className="mt-2 block text-xs leading-5 text-[#8B95A7]">
                {copy.coverHint}
              </span>
            </Field>
            {!isAccountService && !isSkillLearning ? (
              <>
                <Field label={copy.version}>
                  <input name="version" defaultValue={tool?.version ?? ""} className={inputClass} />
                </Field>
                <Field label={copy.systemRequirement}>
                  <input name="systemRequirement" defaultValue={tool?.systemRequirement ?? ""} className={inputClass} />
                </Field>
              </>
            ) : null}
            {type === "software" || isAiModel || isAiSkill || isComfyUiWorkflow ? (
              <div className="grid gap-4 md:col-span-2 md:grid-cols-2">
                <div>
                  <label className="flex min-h-14 items-center gap-3 rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#F6FAFF]">
                    <input name="securityReviewed" type="checkbox" defaultChecked={Boolean(tool?.securityReviewedAt)} />
                    {copy.securityReviewed}
                  </label>
                  <p className="mt-2 text-xs leading-5 text-[#8B95A7]">{copy.securityReviewedHint}</p>
                  <p className="mt-2 text-xs leading-5 text-[var(--marketing-muted)]">{locale === "en"
                    ? "Before publishing, add the tested version, hardware, example, result and limitations to the introduction or version history. For models and workflows, include the source, license and required dependencies."
                    : "发布前请在详细介绍或对应版本的更新日志写明测试版本、设备、样例、结果和适用边界。模型及工作流应附来源、许可和必要依赖。"}</p>
                </div>
                {currentUser ? (
                  <Field label={copy.creator}>
                    <select name="creatorId" defaultValue={tool ? (tool.creatorId ?? "") : currentUser.id} className={selectClass}>
                      <option value="">{copy.noCreator}</option>
                      <option value={currentUser.id}>{currentUser.nickname?.trim() || currentUser.id} ({copy.currentUser})</option>
                      {tool?.creator && tool.creator.id !== currentUser.id ? (
                        <option value={tool.creator.id}>{tool.creator.nickname?.trim() || tool.creator.id}</option>
                      ) : null}
                    </select>
                  </Field>
                ) : null}
                <div className="md:col-span-2">
                  <Field label={copy.creatorBio}>
                    <textarea
                      name="creatorBio"
                      rows={3}
                      maxLength={1000}
                      defaultValue={tool?.creator?.creatorBio ?? (tool?.creatorId ? "" : currentUser?.creatorBio ?? "")}
                      placeholder={copy.creatorBioPlaceholder}
                      className={textareaClass}
                    />
                  </Field>
                  <p className="mt-2 text-xs leading-5 text-[#8B95A7]">{copy.creatorBioHint}</p>
                </div>
              </div>
            ) : null}
            {isAiSkill || type === "software" || isAiModel || isComfyUiWorkflow ? (
              <fieldset className="md:col-span-2 rounded-2xl border border-white/10 bg-white/6 p-4">
                <legend className="px-1 text-sm font-semibold text-[#F6FAFF]">{type === "software" || isAiModel || isComfyUiWorkflow ? (locale === "en" ? "Compatible AI agents" : "适用 AI 代理") : copy.supportedAgents}</legend>
                <p className="mt-1 text-xs leading-5 text-[#8B95A7]">{type === "software" || isAiModel || isComfyUiWorkflow ? (locale === "en" ? "Select the AI agents or workflow runtimes supported by this product. Selected options appear on its detail page." : "勾选此产品支持的 AI 代理或工作流运行环境，选中后会在产品详情页显示。") : copy.supportedAgentsHint}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {supportedAiAgentOptions.map((agent) => (
                    <label key={agent} className="flex min-h-12 items-center gap-3 rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#F6FAFF]">
                      <input name="supportedAgents" type="checkbox" value={agent} defaultChecked={tool?.supportedAgents.includes(agent) ?? false} />
                      {agent}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </div>
        </EditorSection>

        <EditorSection title={copy.priceSpecSection} intro={isAccountService ? copy.servicePriceSpecIntro : copy.softwarePriceSpecIntro}>
          {supportsMemberDownloads(type) ? (
            <div className="mb-4 grid gap-2">
              <label className="flex w-fit items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="isMemberOnly" defaultChecked={tool?.isMemberOnly ?? false} aria-describedby="member-download-hint" />
                {locale === "en" ? "Members-only download" : "会员专享下载"}
              </label>
              <p id="member-download-hint" className="text-sm leading-6">
                {locale === "en"
                  ? "The introduction stays public. Membership unlocks delivery. New individual sales pause while checked, and earlier purchases keep access. Enter delivery links in the download field."
                  : "详情介绍公开。会员可以下载。勾选期间暂停新的单独购买，已购订单仍可下载。请把交付链接填在下载字段。"}
              </p>
            </div>
          ) : null}
          <input type="hidden" name="priceSpecRowCount" value={priceSpecRows.length} />
          <div className="grid gap-3">
            {priceSpecRows.map((spec, index) => (
              <div key={spec.id || `blank-${index}`} className="grid gap-3 rounded-2xl border border-white/10 bg-white/6 p-4 md:grid-cols-[1.1fr_0.8fr_0.55fr_auto]">
                <input type="hidden" name={`priceSpecId_${index}`} value={spec.id} />
                <Field label={copy.priceSpecName}>
                  <input name={`priceSpecName_${index}`} defaultValue={spec.name} placeholder={copy.priceSpecNamePlaceholder} className={inputClass} />
                </Field>
                <Field label={copy.purchasePrice}>
                  <input name={`priceSpecPrice_${index}`} type="number" step="0.01" min="0" defaultValue={spec.price != null ? String(spec.price) : ""} placeholder="9.90" className={inputClass} />
                </Field>
                <Field label={copy.priceSpecSortOrder}>
                  <input name={`priceSpecSortOrder_${index}`} type="number" defaultValue={spec.sortOrder} className={inputClass} />
                </Field>
                <label className="flex items-center gap-2 self-end rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#F6FAFF]">
                  <input name={`priceSpecActive_${index}`} type="checkbox" defaultChecked={spec.status === "active"} /> {copy.priceSpecActive}
                </label>
              </div>
            ))}
          </div>
        </EditorSection>

        <EditorSection title={copy.detailSection} intro={copy.detailSectionIntro}>
          <div className="grid gap-4">
            <EmojiField label={copy.valueProposition}>
              <EmojiTextarea locale="zh" name="valueProposition" maxLength={240} defaultValue={tool?.valueProposition ?? ""} className={textareaClass} />
            </EmojiField>
            <EmojiField label={copy.englishValueProposition}>
              <EmojiTextarea locale="en" name="englishValueProposition" maxLength={240} defaultValue={tool?.englishValueProposition ?? ""} className={textareaClass} />
            </EmojiField>
            <EmojiField label={copy.shortDescription}>
              <EmojiTextarea locale={locale} name="shortDescription" required defaultValue={tool?.shortDescription ?? ""} className={textareaClass} />
            </EmojiField>
            <EmojiField label={copy.content}>
              <RichTextEditor locale={locale} name="content" newsMedia ariaLabel={copy.content} required defaultValue={tool?.content ?? ""} className={`${textareaClass} enhe-authored-text`} />
            </EmojiField>
            <p className="text-sm leading-6 text-[#8B95A7]">{copy.contentMediaHint}</p>
            {tool?.screenshots.map((image, index) => <input key={`${image}-${index}`} type="hidden" name="existingScreenshots" value={image} />)}
            <div>
              <p className="mb-2 block text-sm text-[#F6FAFF]">{copy.productVideo}</p>
              <div className="rounded-2xl border border-white/10 bg-white/6 p-4">
                <div className="grid gap-5">
                  <div className="rounded-2xl border border-white/10 bg-[#07101E]/55 p-4">
                    <p className="mb-3 text-sm font-semibold text-[#F6FAFF]">{copy.productVideo} 1</p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label={`${copy.productVideoUrl} / ${copy.productVideoUpload} 1`}>
                        <ToolVideoUploadField
                          urlName="videoUrl"
                          currentUrl={tool?.videoUrl}
                          inputClass={inputClass}
                          toolSlug={tool?.slug}
                          uploadLabel={`${copy.productVideoUpload} 1`}
                        />
                      </Field>
                      <Field label={`${copy.productVideoTitle} 1`}>
                        <input name="videoTitle" defaultValue={tool?.videoTitle ?? ""} placeholder={copy.productVideoTitlePlaceholder} className={inputClass} />
                      </Field>
                      <EmojiField label={`${copy.productVideoDescription} 1`}>
                        <EmojiTextarea locale={locale} name="videoDescription" defaultValue={tool?.videoDescription ?? ""} placeholder={copy.productVideoDescriptionPlaceholder} className={textareaClass} />
                      </EmojiField>
                    </div>
                    {tool?.videoUrl ? (
                      <p className="mt-4 break-all rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#C5D0E2]">
                        {copy.currentProductVideo} 1: {tool.videoUrl}
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#07101E]/55 p-4">
                    <p className="mb-3 text-sm font-semibold text-[#F6FAFF]">{copy.productVideo} 2</p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label={`${copy.productVideoUrl} / ${copy.productVideoUpload} 2`}>
                        <ToolVideoUploadField
                          urlName="videoUrl2"
                          currentUrl={tool?.videoUrl2}
                          inputClass={inputClass}
                          toolSlug={tool?.slug}
                          uploadLabel={`${copy.productVideoUpload} 2`}
                        />
                      </Field>
                      <Field label={`${copy.productVideoTitle} 2`}>
                        <input name="videoTitle2" defaultValue={tool?.videoTitle2 ?? ""} placeholder={copy.productVideoTitlePlaceholder} className={inputClass} />
                      </Field>
                      <EmojiField label={`${copy.productVideoDescription} 2`}>
                        <EmojiTextarea locale={locale} name="videoDescription2" defaultValue={tool?.videoDescription2 ?? ""} placeholder={copy.productVideoDescriptionPlaceholder} className={textareaClass} />
                      </EmojiField>
                    </div>
                    {tool?.videoUrl2 ? (
                      <p className="mt-4 break-all rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#C5D0E2]">
                        {copy.currentProductVideo} 2: {tool.videoUrl2}
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#07101E]/55 p-4">
                    <p className="mb-3 text-sm font-semibold text-[#F6FAFF]">{copy.productVideo} 3</p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label={`${copy.productVideoUrl} / ${copy.productVideoUpload} 3`}>
                        <ToolVideoUploadField
                          urlName="videoUrl3"
                          currentUrl={tool?.videoUrl3}
                          inputClass={inputClass}
                          toolSlug={tool?.slug}
                          uploadLabel={`${copy.productVideoUpload} 3`}
                        />
                      </Field>
                      <Field label={`${copy.productVideoTitle} 3`}>
                        <input name="videoTitle3" defaultValue={tool?.videoTitle3 ?? ""} placeholder={copy.productVideoTitlePlaceholder} className={inputClass} />
                      </Field>
                      <EmojiField label={`${copy.productVideoDescription} 3`}>
                        <EmojiTextarea locale={locale} name="videoDescription3" defaultValue={tool?.videoDescription3 ?? ""} placeholder={copy.productVideoDescriptionPlaceholder} className={textareaClass} />
                      </EmojiField>
                    </div>
                    {tool?.videoUrl3 ? (
                      <p className="mt-4 break-all rounded-xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-[#C5D0E2]">
                        {copy.currentProductVideo} 3: {tool.videoUrl3}
                      </p>
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#8B95A7]">{copy.productVideoHint}</p>
              </div>
            </div>
            {isSkillLearning ? (
              <div className="surface-panel-soft p-5">
                <p className="text-sm font-semibold text-[#F6FAFF]">{copy.courseContentSectionTitle}</p>
                <p className="mt-2 text-sm leading-6 text-[#8B95A7]">{copy.courseContentSectionIntro}</p>
                {tool?.id ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <a href={`/admin/tutorials?toolId=${tool.id}`} className="inline-block rounded-full bg-[var(--marketing-accent)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-[var(--blue-12)]">{copy.manageTutorials}</a>
                    <a href={`/admin/faqs?toolId=${tool.id}`} className="inline-block rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-[#E8EEF8] transition hover:border-[var(--marketing-accent)]/50 hover:text-[var(--marketing-accent)]">{copy.manageFaq}</a>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[#FFB86B]">{copy.saveBeforeContent}</p>
                )}
              </div>
            ) : isAiSkill ? (
              <AiSkillPackageUploadField
                locale={locale}
                currentFileId={tool?.downloadFileId}
                currentFileName={tool?.downloadFile?.fileName}
                labels={{
                  title: copy.aiSkillPackage,
                  hint: copy.aiSkillPackageHint,
                  choose: copy.aiSkillPackageChoose,
                  uploading: copy.aiSkillPackageUploading,
                  uploaded: copy.aiSkillPackageUploaded,
                  remove: copy.aiSkillPackageRemove,
                  failed: copy.aiSkillPackageFailed,
                }}
              />
            ) : type === "software" || isAiModel || isAiWorkflow || isComfyUiWorkflow ? (
              <ToolUsageEditor
                locale={locale}
                defaultMode={tool?.deliveryMode ?? "link"}
                defaultSteps={normalizeToolUsageSteps(tool?.usageSteps)}
                defaultPrompt={tool?.installPrompt ?? ""}
                downloadFileUrl={directDownloadUrl}
                downloadFileUrlHint={copy.downloadFileUrlHint}
              />
            ) : !isAccountService ? (
              <EmojiField label={copy.downloadFileUrl}>
                <EmojiTextarea locale={locale}
                  name="downloadFileUrl"
                  defaultValue={directDownloadUrl}
                  placeholder={copy.downloadFileUrlPlaceholder}
                  className={textareaClass}
                />
                <span className="mt-2 block text-xs leading-5 text-[#8B95A7]">
                  {copy.downloadFileUrlHint}
                </span>
              </EmojiField>
            ) : null}
          </div>
        </EditorSection>

        <div>
          <SubmitButton>
            {tool
              ? (isSkillLearning ? copy.saveCourse : isAccountService ? copy.saveService : copy.saveTool)
              : (isSkillLearning ? copy.createCourse : isAccountService ? copy.createService : isComfyUiWorkflow ? copy.createComfyUiWorkflow : copy.createTool)}
          </SubmitButton>
        </div>
      </form>

      {tool && deleteDecision?.allowed ? (
        <HoldDeleteForm action={deleteToolAction} label={isSkillLearning ? copy.deleteCourse : isAccountService ? copy.deleteService : copy.deleteTool} locale={locale} className="enhe-admin-tool-danger-form mt-4">
          <input type="hidden" name="id" value={tool.id} />
          <input type="hidden" name="type" value={type} />
        </HoldDeleteForm>
      ) : tool && deleteDecision?.allowed === false ? (
        <p role="status" className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/8 px-4 py-3 text-sm text-amber-100">
          {copy.deleteProtectedIntro} {copy.deleteProtectedFallback}
        </p>
      ) : null}
    </AdminContentShell>
  );
}

function EditorSection({ title, intro, children }: React.PropsWithChildren<{ title: string; intro: string }>) {
  return (
    <section className="enhe-admin-tool-editor-section surface-panel p-6">
      <div className="mb-5">
        <h2 className="text-xl font-semibold text-[#F6FAFF]">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-[#8B95A7]">{intro}</p>
      </div>
      {children}
    </section>
  );
}

const toolAdminCopy = {
  zh: {
    saved: "保存成功。",
    deleted: "删除成功。",
    failed: "操作失败",
    listIntro: "以清单模式管理已保存工具，点击查看/编辑进入单独详情页后再修改、上下架或删除。",
    serviceListIntro: "以清单模式管理 AI 账号服务，点击查看/编辑进入单独详情页后再修改服务信息、价格、上下架或删除。",
    aiSkillListIntro: "管理可出售的 AI Skill、支持智能体、价格和 ZIP 交付包。",
    aiModelListIntro: "管理本地部署模型的模型信息、运行要求、许可、封面、图文介绍和下载交付。",
    comfyUiWorkflowListIntro: "发布和管理 ComfyUI 工作流、节点依赖、模型要求、使用步骤与工作流文件。",
    comfyUiWorkflowEditorIntro: "为 ComfyUI 工作流维护双语介绍、分类、适用代理、依赖说明、截图和交付包。",
    basicComfyUiWorkflowIntro: "维护 ComfyUI 工作流名称、分类、状态和排序。",
    newTool: "新增工具",
    newService: "新增服务",
    newAiSkill: "新增 AI Skill",
    newAiModel: "新增本地模型",
    newComfyUiWorkflow: "新增 ComfyUI 工作流",
    createComfyUiWorkflow: "新增工作流",
    searchPlaceholder: "搜索工具名称、Slug、简介",
    serviceSearchPlaceholder: "搜索服务名称、Slug、简介",
    allStatus: "全部状态",
    allCategories: "全部分类",
    filter: "筛选",
    pagination: "共 {total} 个工具，当前第 {page} / {pageCount} 页",
    prev: "上一页",
    next: "下一页",
    tool: "工具",
    service: "服务",
    category: "分类",
    status: "状态",
    accessPrice: "权限/价格",
    publishCheck: "上架检查",
    actions: "操作",
    noTools: "暂无工具，先新增一个工具。",
    noServices: "暂无服务，先新增一个服务。",
    uncategorized: "未分类",
    free: "免费",
    publishable: "可上架",
    viewEdit: "查看/编辑",
    editorIntro: "在单独详情页编辑工具基础信息、权限、封面、图文介绍、下载文件和下载链接。",
    serviceEditorIntro: "在单独详情页编辑 AI 账号服务的基础信息、服务价格、封面、简介和图文介绍。",
    aiSkillEditorIntro: "编辑 AI Skill 的商品信息、支持智能体、价格和购买后可下载的 ZIP 交付包。",
    aiModelEditorIntro: "在这里发布本地部署模型，维护模型介绍、运行环境、兼容工具、许可说明和下载交付。",
    basicSection: "基础信息",
    basicToolIntro: "维护 AI 软件应用名称、分类、状态和排序。",
    basicServiceIntro: "维护 AI 账号服务名称、分类、状态和排序。",
    basicAiModelIntro: "维护本地部署模型名称、模型类型、公开状态和排序。",
    displaySection: "展示设置",
    displaySectionIntro: "设置产品封面和基础运行信息。首页轮播在“首页推荐产品管理”中单独维护。",
    priceSpecSection: "规格与价格",
    softwarePriceSpecIntro: "按授权规格设置购买价格。第一条启用且大于 0 的规格会作为列表和筛选中的主价格。",
    servicePriceSpecIntro: "按服务规格设置服务价格。可配置不同账号、时长或套餐规格。",
    detailSection: "详情内容",
    detailSectionIntro: "维护简介、图文介绍、产品视频和购买后可见的下载链接内容。",
    priceSpecName: "规格名称",
    priceSpecNamePlaceholder: "留空自动使用工具名称",
    purchasePrice: "购买价格",
    priceSpecSortOrder: "排序",
    priceSpecActive: "启用",
    backToList: "返回工具清单",
    toolName: "工具名称",
    serviceName: "服务名称",
    englishName: "英文名称",
    englishNamePlaceholder: "例如：ENHE Batch Renamer",
    slugPlaceholder: "留空自动生成",
    sortOrder: "排序",
    coverUrl: "封面图地址",
    coverPlaceholder: "/uploads/cover.jpg 或 https://...",
    coverUpload: "本地上传封面图",
    coverHint: "建议尺寸 1200x675 或 16:9，JPG/PNG/WebP，8MB 以内。上传后会自动覆盖封面图地址。",
    version: "版本",
    systemRequirement: "系统要求",
    securityReviewed: "通过人工和AI安全验证",
    securityReviewedHint: "请在当前版本通过人工和 AI 两项安全验证后勾选。勾选只记录确认日期，不会自动运行检测。",
    creator: "创作者账号",
    noCreator: "暂不显示创作者",
    currentUser: "当前登录账号",
    creatorBio: "创作者个人简介",
    creatorBioPlaceholder: "介绍创作者背景、经验或产品方向",
    creatorBioHint: "新产品默认归属当前登录账号。已有产品不会自动补填创作者；可以选择当前账号或保留原创作者。简介保存在创作者账号中。",
    supportedAgents: "支持智能体",
    supportedAgentsHint: "选择该 Skill 已适配并经过验证的智能体。",
    aiSkillPackage: "Skill ZIP 交付包",
    aiSkillPackageHint: "仅支持 ZIP，最大 100MB。上传成功后还需保存本页，才能绑定到该商品。",
    aiSkillPackageChoose: "选择并上传 ZIP",
    aiSkillPackageUploading: "正在上传...",
    aiSkillPackageUploaded: "已上传",
    aiSkillPackageRemove: "移除当前交付包",
    aiSkillPackageFailed: "上传失败",
    downloadFile: "下载文件",
    downloadFileUrl: "下载链接",
    downloadFileUrlPlaceholder: "可填写网盘链接、提取码、下载说明、中文备注等任意内容",
    downloadFileUrlHint: "填写后会自动创建或更新文件记录，并作为该工具详情页的下载链接内容；如同时选择下载文件，将优先使用这里填写的内容。",
    unbound: "不绑定",
    needVip: "需要付费",
    downloadLinkVipOnly: "下载链接需购买后可见",
    homeRecommended: "AI 工具列表精选",
    homeRecommendedHint: "首页推荐仅影响 AI 工具精选区域，不影响首页产品展示卡片。",
    deleteProtectedIntro: "该产品关联了历史订单或购买权益，因此暂不支持删除。",
    deleteProtectedFallback: "如需停止展示，请将状态改为“下架”；原有交易记录和权益会保留。",
    servicePrice: "服务价格",
    valueProposition: "价值文案（中文）",
    englishValueProposition: "价值文案（英文）",
    shortDescription: "简介",
    content: "详细介绍",
    contentMediaHint: "可直接调整文字格式，并在光标位置插入图片、视频、代码块和表格。支持 JPG、PNG、WebP、GIF、MP4、WebM、MOV，单个文件最大 500MB。",
    productVideo: "详细介绍产品视频",
    productVideoUrl: "当前视频地址",
    productVideoUrlPlaceholder: "/uploads/tool-videos/demo.mp4 或 https://...",
    productVideoUpload: "本地上传视频",
    productVideoTitle: "视频标题",
    productVideoTitlePlaceholder: "例如：产品功能演示",
    productVideoDescription: "视频说明",
    productVideoDescriptionPlaceholder: "可简要说明视频内容、适用场景或观看重点",
    productVideoHint: "最多上传 3 个产品视频，支持 MP4/WebM/MOV，建议单个 500MB 以内。上传新视频会自动替换对应视频地址；不上传则保留已填写的视频地址。",
    currentProductVideo: "当前视频",
    saveTool: "保存工具",
    createTool: "新增工具",
    saveService: "保存服务",
    createService: "新增服务",
    deleteTool: "删除工具",
    deleteService: "删除服务",
    courseListIntro: "以清单模式管理 AI 技能学习课程，点击查看/编辑进入课程详情页后修改课程信息、价格和教程内容。",
    newCourse: "新增课程",
    courseSearchPlaceholder: "搜索课程名称、Slug、简介",
    course: "课程",
    noCourses: "暂无课程，请先新增一个课程。",
    courseEditorIntro: "在详情页编辑 AI 技能学习基础信息、价格、封面图和教程内容。",
    coursePrice: "课程价格",
    saveCourse: "保存课程",
    createCourse: "新增课程",
    deleteCourse: "删除课程",
    courseName: "课程名称",
    basicCourseIntro: "维护 AI 技能学习名称、分类、状态和排序。",
    courseContentSectionTitle: "课程内容管理",
    courseContentSectionIntro: "付费课程内容通过「教程管理」添加。购买后用户可查看所有已发布的教程内容。也可以通过「FAQ 管理」添加常见问题。",
    manageTutorials: "管理教程内容",
    manageFaq: "管理常见问题",
    saveBeforeContent: "请先保存课程，然后再添加教程内容。"
  },
  en: {
    saved: "Saved successfully.",
    deleted: "Deleted successfully.",
    failed: "Operation failed",
    listIntro: "Manage saved tools in list mode. Open View/Edit to update details, publish status, or delete a tool.",
    serviceListIntro: "Manage AI account services in list mode. Open View/Edit to update service details, price, publish status, or delete a service.",
    aiSkillListIntro: "Manage sellable AI Skills, supported agents, pricing, and ZIP delivery packages.",
    aiModelListIntro: "Manage local deployment model details, runtime requirements, licensing, cover images, rich introductions, and download delivery.",
    comfyUiWorkflowListIntro: "Publish and manage ComfyUI workflows, node dependencies, model requirements, setup steps, and workflow files.",
    comfyUiWorkflowEditorIntro: "Maintain bilingual workflow details, categories, compatible agents, dependencies, screenshots, and delivery files.",
    basicComfyUiWorkflowIntro: "Maintain the ComfyUI workflow name, category, status, and sort order.",
    newTool: "New tool",
    newService: "New service",
    newAiSkill: "New AI Skill",
    newAiModel: "New local model",
    newComfyUiWorkflow: "New ComfyUI workflow",
    createComfyUiWorkflow: "Create workflow",
    searchPlaceholder: "Search name, slug, or description",
    serviceSearchPlaceholder: "Search service name, slug, or description",
    allStatus: "All statuses",
    allCategories: "All categories",
    filter: "Filter",
    pagination: "{total} tools, page {page} / {pageCount}",
    prev: "Previous",
    next: "Next",
    tool: "Tool",
    service: "Service",
    category: "Category",
    status: "Status",
    accessPrice: "Access / price",
    publishCheck: "Publish check",
    actions: "Actions",
    noTools: "No tools yet. Create one first.",
    noServices: "No services yet. Create one first.",
    uncategorized: "Uncategorized",
    free: "Free",
    publishable: "Publishable",
    viewEdit: "View/Edit",
    editorIntro: "Edit tool basics, permissions, cover image, rich introduction, download file, and download-link content on this detail page.",
    serviceEditorIntro: "Edit AI account service basics, service price, cover image, short description, and rich introduction.",
    aiSkillEditorIntro: "Edit AI Skill product details, supported agents, pricing, and the ZIP package unlocked after purchase.",
    aiModelEditorIntro: "Publish a locally deployable model with its overview, runtime requirements, compatible tools, license notes, and download delivery.",
    basicSection: "Basic information",
    basicToolIntro: "Maintain AI software app name, category, status, and display order.",
    basicServiceIntro: "Maintain AI account service name, category, status, and display order.",
    basicAiModelIntro: "Maintain the local model name, model category, publication status, and display order.",
    displaySection: "Display settings",
    displaySectionIntro: "Set the product cover and runtime details. Manage the homepage carousel in “Homepage Featured Products”.",
    priceSpecSection: "Specifications and prices",
    softwarePriceSpecIntro: "Set purchase prices by authorization specification. The first active price above zero becomes the primary list price.",
    servicePriceSpecIntro: "Set service prices by account, duration, or package specification.",
    detailSection: "Detail content",
    detailSectionIntro: "Maintain short description, rich introduction, product video, and post-purchase download-link content.",
    priceSpecName: "Specification name",
    priceSpecNamePlaceholder: "Leave blank to use the product name",
    purchasePrice: "Purchase price",
    priceSpecSortOrder: "Sort",
    priceSpecActive: "Active",
    backToList: "Back to tool list",
    toolName: "Tool name",
    serviceName: "Service name",
    englishName: "English name",
    englishNamePlaceholder: "e.g. ENHE Batch Renamer",
    slugPlaceholder: "Leave blank to auto-generate",
    sortOrder: "Sort order",
    coverUrl: "Cover image URL",
    coverPlaceholder: "/uploads/cover.jpg or https://...",
    coverUpload: "Upload local cover",
    coverHint: "Recommended size: 1200x675 or 16:9, JPG/PNG/WebP, under 8MB. Uploading will replace the cover image URL.",
    version: "Version",
    systemRequirement: "System requirement",
    securityReviewed: "Passed human and AI safety checks",
    securityReviewedHint: "Select only after this version has passed both checks. This records your confirmation date and does not run a scan.",
    creator: "Creator account",
    noCreator: "Do not show a creator",
    currentUser: "Current account",
    creatorBio: "Creator bio",
    creatorBioPlaceholder: "Describe the creator’s background, experience, or product focus",
    creatorBioHint: "New products default to the signed-in account. Existing products are not assigned automatically; choose the current account or keep the existing creator. The bio is saved on the creator account.",
    supportedAgents: "Supported agents",
    supportedAgentsHint: "Select the agents this Skill has been adapted and tested for.",
    aiSkillPackage: "Skill ZIP package",
    aiSkillPackageHint: "ZIP only, up to 100MB. Save this page after upload to bind the package to the product.",
    aiSkillPackageChoose: "Choose and upload ZIP",
    aiSkillPackageUploading: "Uploading...",
    aiSkillPackageUploaded: "Uploaded",
    aiSkillPackageRemove: "Remove current package",
    aiSkillPackageFailed: "Upload failed",
    downloadFile: "Download file",
    downloadFileUrl: "Download link",
    downloadFileUrlPlaceholder: "Enter any download link, extraction code, instructions, notes, or plain text",
    downloadFileUrlHint: "When filled, the system will create or update a file record and show this content in the tool detail download-link area. This content takes priority over the selected file.",
    unbound: "Unbound",
    needVip: "Requires payment",
    downloadLinkVipOnly: "Download link visible after purchase",
    homeRecommended: "Featured in AI tool lists",
    homeRecommendedHint: "This option affects the AI tools featured area, not the homepage product cards.",
    deleteProtectedIntro: "This product has historical orders or purchase entitlements, so it cannot be deleted.",
    deleteProtectedFallback: "To stop showing it, change its status to “Offline”. Existing transactions and entitlements will be retained.",
    servicePrice: "Service price",
    valueProposition: "Value proposition (Chinese)",
    englishValueProposition: "Value proposition (English)",
    shortDescription: "Short description",
    content: "Detailed introduction",
    contentMediaHint: "Format text directly and insert images, videos, code blocks and tables at the caret. Supports JPG, PNG, WebP, GIF, MP4, WebM and MOV, up to 500MB per file.",
    productVideo: "Product video in detail intro",
    productVideoUrl: "Current video URL",
    productVideoUrlPlaceholder: "/uploads/tool-videos/demo.mp4 or https://...",
    productVideoUpload: "Upload local video",
    productVideoTitle: "Video title",
    productVideoTitlePlaceholder: "e.g. Product feature demo",
    productVideoDescription: "Video description",
    productVideoDescriptionPlaceholder: "Briefly describe the video content, scenario, or viewing focus",
    productVideoHint: "Upload up to 3 product videos. MP4/WebM/MOV is supported, under 500MB each recommended. Uploading a new video replaces the matching video URL; leaving it empty keeps the URL you entered.",
    currentProductVideo: "Current video",
    saveTool: "Save tool",
    createTool: "Create tool",
    saveService: "Save service",
    createService: "Create service",
    deleteTool: "Delete tool",
    deleteService: "Delete service",
    courseListIntro: "Manage AI skill-learning courses. Open View/Edit to update course details, price, and tutorial content.",
    newCourse: "New course",
    courseSearchPlaceholder: "Search course name, slug, or description",
    course: "Course",
    noCourses: "No courses yet. Create one first.",
    courseEditorIntro: "Edit course basics, price, cover image, and tutorial content on this detail page.",
    coursePrice: "Course price",
    saveCourse: "Save course",
    createCourse: "Create course",
    deleteCourse: "Delete course",
    courseName: "Course name",
    basicCourseIntro: "Maintain AI skill-learning course name, category, status, and display order.",
    courseContentSectionTitle: "Course content",
    courseContentSectionIntro: "Paid course content is added through Tutorial Management. After purchase, users can view all published tutorials. You can also add FAQs through FAQ Management.",
    manageTutorials: "Manage tutorials",
    manageFaq: "Manage FAQ",
    saveBeforeContent: "Save the course first, then add tutorial content."
  }
} as const;

const publishIssueTranslations: Record<string, string> = {
  未选择分类: "No category selected",
  未设置封面图: "No cover image",
  未填写简介: "Missing short description",
  未填写详细介绍: "Missing detailed introduction",
  未填写下载链接: "No download link content",
  "付费下载价格需大于 0": "Paid-download price must be greater than 0"
};

function localizePublishIssue(issue: string, locale: Locale) {
  if (locale === "zh") return issue;
  return publishIssueTranslations[issue] ?? issue;
}
