"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { normalizeMediaSrc } from "@/lib/media";
import { safeRichTextHref } from "@/lib/rich-text-document";
import { editableHtmlToRichText, readEditableCodeText, richTextToEditableHtml } from "@/lib/rich-text-visual";

type EditorAttachment = { id: string; kind: string; originalName: string };
type InsertedMedia = { id: string; kind: string; name: string };

function withEditableMediaTail(markup: string) {
  return markup.includes('contenteditable="false"') ? `${markup}<p><br></p>` : markup;
}

type RichTextEditorProps = {
  name: string;
  locale: "zh" | "en";
  id?: string;
  ariaLabel?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  rows?: number;
  placeholder?: string;
  className?: string;
  emojiPicker?: boolean;
  newsMedia?: boolean;
  forumLinks?: boolean;
  forumVipTopic?: boolean;
  initialAttachments?: EditorAttachment[];
  headingStyle?: "forum" | "news";
};

export function insertTextAtSelection(textarea: HTMLTextAreaElement, inserted: string, media?: InsertedMedia) {
  if (textarea.dataset?.visualEditor) {
    textarea.dispatchEvent(new CustomEvent("rich-text-insert", { bubbles: true, detail: { text: inserted, media } }));
    return;
  }
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  textarea.setRangeText(inserted, start, end, "end");
  textarea.focus();
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

export function insertMarkdownTableAtSelection(textarea: HTMLTextAreaElement | null, locale: "zh" | "en") {
  if (!textarea) return;
  if (textarea.dataset?.visualEditor) {
    insertTextAtSelection(textarea, locale === "en" ? "| Column 1 | Column 2 |\n| --- | --- |\n| Content | Content |" : "| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |");
    return;
  }
  const before = textarea.value.slice(0, textarea.selectionStart);
  const after = textarea.value.slice(textarea.selectionEnd);
  const prefix = before ? (before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n") : "";
  const suffix = after ? (after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n") : "";
  const table = locale === "en"
    ? "| Column 1 | Column 2 |\n| --- | --- |\n| Content | Content |"
    : "| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |";
  insertTextAtSelection(textarea, `${prefix}${table}${suffix}`);
}

export function wrapTextSelection(value: string, start: number, end: number, prefix: string, suffix: string, fallback: string, block = false) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const leading = block && before ? (before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n") : "";
  const trailing = block && after ? (after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n") : "";
  const selected = value.slice(start, end) || fallback;
  const replacement = `${leading}${prefix}${selected}${suffix}${trailing}`;
  return {
    value: `${before}${replacement}${after}`,
    replacement,
    selectionStart: start + leading.length + prefix.length,
    selectionEnd: start + leading.length + prefix.length + selected.length,
  };
}

export function RichTextEditor({ name, locale, id, ariaLabel, defaultValue, value, onChange, required, minLength, maxLength, rows = 10, placeholder, className, emojiPicker = false, newsMedia = false, forumLinks = false, forumVipTopic = false, initialAttachments = [], headingStyle = "forum" }: RichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const selectionRef = useRef<Range | null>(null);
  const linkDialog = useRef<HTMLDialogElement>(null);
  const linkText = useRef<HTMLInputElement>(null);
  const linkUrl = useRef<HTMLInputElement>(null);
  const linkVip = useRef<HTMLInputElement>(null);
  const linkTarget = useRef<{ range: Range; anchor: HTMLAnchorElement | null } | null>(null);
  const [linkNotice, setLinkNotice] = useState("");
  const selectedFontSizeRef = useRef<string | null>(null);
  const initialValue = useRef(value ?? defaultValue ?? "");
  const lastValue = useRef(initialValue.current);
  const attachmentsRef = useRef(initialAttachments);
  const attachmentSignature = useRef(JSON.stringify(initialAttachments));
  const uploadingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [storedValue, setStoredValue] = useState(initialValue.current);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [boldActive, setBoldActive] = useState(false);
  const errorId = useId();
  const english = locale === "en";

  function resolvePreview(source: string) {
    if (newsMedia) {
      try {
        const url = new URL(source);
        if (/\.cos\.[^.]+\.(?:myqcloud\.com|tencentcos\.cn)$/i.test(url.hostname)) return `/api/product-content-media?preview=1&src=${encodeURIComponent(source)}`;
      } catch { /* Relative uploads are served by the upload API. */ }
    }
    return normalizeMediaSrc(source) ?? source;
  }

  const optionsRef = useRef({ resolveMediaSrc: resolvePreview, attachments: attachmentsRef.current, headingStyle, forumLinks, forumVipTopic });
  optionsRef.current = { resolveMediaSrc: resolvePreview, attachments: attachmentsRef.current, headingStyle, forumLinks, forumVipTopic };
  // Keep the prop object stable: React must not replace the live editable DOM on keystrokes.
  const initialMarkup = useRef<{ __html: string } | null>(null);
  if (initialMarkup.current === null) initialMarkup.current = { __html: withEditableMediaTail(richTextToEditableHtml(initialValue.current, optionsRef.current)) };

  function rememberSelection() {
    const selection = window.getSelection();
    const surface = surfaceRef.current;
    if (!selection?.rangeCount || !surface) return;
    const range = selection.getRangeAt(0);
    if (surface.contains(range.startContainer) && surface.contains(range.endContainer)) {
      selectionRef.current = range.cloneRange();
      setBoldActive(document.queryCommandState("bold"));
    }
  }

  function restoreSelection(range = selectionRef.current) {
    const surface = surfaceRef.current;
    const selection = window.getSelection();
    if (!surface || !selection) return null;
    surface.focus();
    if (!range || !surface.contains(range.startContainer) || !surface.contains(range.endContainer)) {
      range = document.createRange();
      range.selectNodeContents(surface);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    return selection;
  }

  function publishValue() {
    const surface = surfaceRef.current;
    const field = textareaRef.current;
    if (!surface || !field) return;
    if (selectedFontSizeRef.current) surface.querySelectorAll<HTMLElement>('font[size="7"]').forEach(element => {
      element.removeAttribute("size");
      element.style.fontSize = `${selectedFontSizeRef.current}px`;
    });
    const vipField = forumLinks ? field.form?.querySelector<HTMLInputElement>('input[type="checkbox"][name="isMemberOnly"]') : null;
    if (vipField && surface.querySelector('a[data-forum-link="vip"]')) {
      if (!vipField.checked) {
        vipField.checked = true;
        setLinkNotice(english ? "VIP downloads enabled. Change or remove all VIP links before disabling." : "已勾选话题的 VIP 专享下载。如需取消，请先将所有 VIP 下载链接改为普通链接或移除。");
      }
    } else if (forumLinks) setLinkNotice("");
    const next = editableHtmlToRichText(surface, { headingStyle, forumLinks, forumVipTopic: vipField?.checked });
    field.value = next;
    if (next !== lastValue.current) {
      lastValue.current = next;
      setStoredValue(next);
      onChangeRef.current?.(next);
    }
    setValidationError("");
    rememberSelection();
  }

  function replaceStoredValue(next: string) {
    lastValue.current = next;
    setStoredValue(next);
    if (textareaRef.current) textareaRef.current.value = next;
    if (surfaceRef.current) surfaceRef.current.innerHTML = withEditableMediaTail(richTextToEditableHtml(next, optionsRef.current));
    selectionRef.current = null;
  }

  function insertHtml(html: string, range?: Range | null) {
    if (!restoreSelection(range)) return;
    document.execCommand("insertHTML", false, html);
    publishValue();
  }

  function insertRichText(text: string, media?: InsertedMedia, range?: Range | null) {
    if (media) {
      attachmentsRef.current = [...attachmentsRef.current.filter(item => item.id !== media.id), { id: media.id, kind: media.kind, originalName: media.name }];
      optionsRef.current.attachments = attachmentsRef.current;
    }
    insertHtml(withEditableMediaTail(richTextToEditableHtml(text, optionsRef.current)), range);
  }

  function insertPastedText(text: string) {
    if (!text) return;
    rememberSelection();
    const selection = restoreSelection();
    if (!selection) return;
    const ancestor = selection.getRangeAt(0).commonAncestorContainer;
    const element = ancestor.nodeType === 1 ? ancestor as HTMLElement : ancestor.parentElement;
    if (element?.closest("pre")) {
      document.execCommand("insertText", false, text.replace(/\r\n?/gu, "\n"));
      publishValue();
    } else {
      insertRichText(text);
    }
  }

  function applyCommand(command: string, argument?: string) {
    if (!restoreSelection()) return;
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(command, false, argument);
    publishValue();
  }

  function applyFontSize(size: string) {
    if (!restoreSelection()) return;
    selectedFontSizeRef.current = size;
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("fontSize", false, "7");
    publishValue();
  }

  function insertCode(block: boolean) {
    const selection = restoreSelection();
    if (!selection) return;
    const code = document.createElement("code");
    const range = selection.getRangeAt(0);
    const text = block ? readEditableCodeText(range.cloneContents()) : selection.toString();
    code.textContent = text || (english ? "code" : "代码");
    if (block) {
      const surface = surfaceRef.current;
      if (!surface) return;
      const beforeRange = document.createRange();
      beforeRange.selectNodeContents(surface);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      const before = beforeRange.cloneContents();
      const afterRange = document.createRange();
      afterRange.selectNodeContents(surface);
      afterRange.setStart(range.endContainer, range.endOffset);
      const after = afterRange.cloneContents();
      const removeEmptyBoundary = (fragment: DocumentFragment, first: boolean) => {
        const node = first ? fragment.firstChild : fragment.lastChild;
        if (node instanceof HTMLElement && !node.textContent && !node.querySelector("br,img,video,table,[data-rich-forum-media],[data-rich-url-source]")) node.remove();
      };
      if (range.startContainer !== surface) removeEmptyBoundary(before, false);
      if (range.endContainer !== surface) removeEmptyBoundary(after, true);
      const paragraph = () => { const node = document.createElement("p"); node.append(document.createElement("br")); return node; };
      const isBlankParagraph = (node: ChildNode | null) => node instanceof HTMLElement && node.tagName === "P" && !node.textContent && !!node.querySelector("br");
      if (before.childNodes.length && !isBlankParagraph(before.lastChild)) before.append(paragraph());
      if (!after.childNodes.length || !isBlankParagraph(after.firstChild)) after.prepend(paragraph());
      const pre = document.createElement("pre");
      pre.append(code);
      // Native insertHTML strips PRE inside a paragraph; insert it between sibling blocks.
      surface.replaceChildren(before, pre, after);
      const caret = document.createRange();
      caret.selectNodeContents(code);
      caret.collapse(false);
      selection.removeAllRanges();
      selection.addRange(caret);
      publishValue();
    } else insertHtml(code.outerHTML);
  }

  function insertTable() {
    const table = english ? "| Column 1 | Column 2 |\n| --- | --- |\n| Content | Content |" : "| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |";
    insertHtml(`${richTextToEditableHtml(table)}<p><br></p>`);
  }

  function keepSelection(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    rememberSelection();
  }

  const latestHandlers = useRef({ rememberSelection, replaceStoredValue, insertRichText, publishValue, required, minLength, maxLength, english });
  latestHandlers.current = { rememberSelection, replaceStoredValue, insertRichText, publishValue, required, minLength, maxLength, english };

  useEffect(() => {
    const field = textareaRef.current;
    const form = field?.form;
    if (!field) return;
    const vipField = forumLinks ? form?.querySelector<HTMLInputElement>('input[type="checkbox"][name="isMemberOnly"]') : null;
    const onVipChange = () => latestHandlers.current.publishValue();
    vipField?.addEventListener("change", onVipChange);
    const onSelection = () => latestHandlers.current.rememberSelection();
    const onExternalInput = () => {
      if (field.value !== lastValue.current) {
        latestHandlers.current.replaceStoredValue(field.value);
        onChangeRef.current?.(field.value);
      }
    };
    const onInsert = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; media?: InsertedMedia }>).detail;
      if (typeof detail?.text === "string") latestHandlers.current.insertRichText(detail.text, detail.media);
    };
    const onSubmit = (event: SubmitEvent) => {
      const { required: needsContent, minLength: minimum, maxLength: maximum, english: en } = latestHandlers.current;
      const content = lastValue.current;
      const message = uploadingRef.current ? (en ? "Please wait for the upload." : "请等待上传完成。")
        : needsContent && !content.trim() ? (en ? "Please enter content." : "请填写内容。")
          : minimum != null && content.length < minimum ? (en ? `Enter at least ${minimum} characters.` : `内容至少需要 ${minimum} 个字符。`)
            : maximum != null && content.length > maximum ? (en ? `Use no more than ${maximum} characters.` : `内容不能超过 ${maximum} 个字符。`) : "";
      field.setCustomValidity(message);
      if (message) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setValidationError(message);
        surfaceRef.current?.focus();
      }
    };
    const onReset = () => requestAnimationFrame(() => latestHandlers.current.replaceStoredValue(initialValue.current));
    document.addEventListener("selectionchange", onSelection);
    field.addEventListener("input", onExternalInput);
    field.addEventListener("rich-text-insert", onInsert);
    form?.addEventListener("submit", onSubmit, { capture: true });
    form?.addEventListener("reset", onReset);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      vipField?.removeEventListener("change", onVipChange);
      field.removeEventListener("input", onExternalInput);
      field.removeEventListener("rich-text-insert", onInsert);
      form?.removeEventListener("submit", onSubmit, { capture: true });
      form?.removeEventListener("reset", onReset);
    };
  }, [forumLinks]);

  useEffect(() => {
    if (value !== undefined && value !== lastValue.current) latestHandlers.current.replaceStoredValue(value);
  }, [value]);

  useEffect(() => {
    const signature = JSON.stringify(initialAttachments);
    if (signature !== attachmentSignature.current) {
      attachmentSignature.current = signature;
      attachmentsRef.current = [...initialAttachments];
      optionsRef.current.attachments = attachmentsRef.current;
      if (surfaceRef.current) surfaceRef.current.innerHTML = withEditableMediaTail(richTextToEditableHtml(lastValue.current, optionsRef.current));
      selectionRef.current = null;
    }
  }, [initialAttachments]);

  async function insertNewsMedia(file: File) {
    const editor = textareaRef.current;
    if (!editor || uploadingRef.current) return;
    const kind = /^video\/(mp4|webm|quicktime)$/i.test(file.type) ? "video" : /^image\/(png|jpeg|webp|gif)$/i.test(file.type) ? "image" : null;
    if (!kind) {
      setUploadError(english ? "Choose a PNG, JPEG, WebP, GIF, MP4, WebM or MOV file." : "请选择 PNG、JPEG、WebP、GIF、MP4、WebM 或 MOV 文件。");
      return;
    }
    const insertionRange = selectionRef.current?.cloneRange();
    uploadingRef.current = true;
    setUploading(true);
    setUploadError("");
    editor.setCustomValidity(english ? "Please wait for the upload." : "请等待上传完成。");
    try {
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/upload", { method: "POST", body: data });
      if (!response.ok) throw new Error();
      const { fileUrl } = await response.json();
      if (typeof fileUrl !== "string" || !/^(?:https?:\/\/|\/uploads\/)/i.test(fileUrl) || /[\s\\]/u.test(fileUrl)) throw new Error();
      const label = file.name.replace(/[\r\n[\]]/g, " ");
      const url = fileUrl.replace(/\(/g, "%28").replace(/\)/g, "%29");
      insertRichText(`\n\n!${kind === "video" ? "video" : ""}[${label}](${url})\n\n`, undefined, insertionRange);
    } catch {
      setUploadError(english ? "Upload failed. Please try again." : "上传失败，请重试。");
    } finally {
      editor.setCustomValidity("");
      uploadingRef.current = false;
      setUploading(false);
    }
  }

  function openForumLink(clicked?: HTMLAnchorElement) {
    const dialog = linkDialog.current;
    const range = restoreSelection()?.getRangeAt(0).cloneRange();
    if (!dialog || !range || !linkText.current || !linkUrl.current || !linkVip.current) return;
    const node = range.commonAncestorContainer;
    const parent = node instanceof Element ? node : node.parentElement;
    const anchor = clicked ?? parent?.closest("a") ?? null;
    setLinkNotice("");
    if (!anchor && (parent?.closest("pre") || range.cloneContents().querySelector("a,pre,table,[contenteditable=false]"))) {
      setLinkNotice(english ? "Select plain text or click a single link to edit it." : "请选择一段文字，或直接点击已有链接进行修改。");
      return;
    }
    linkTarget.current = { range, anchor };
    linkText.current.value = anchor?.textContent ?? range.toString();
    linkUrl.current.value = anchor?.getAttribute("href") ?? "";
    linkVip.current.checked = anchor?.dataset.forumLink === "vip";
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    linkUrl.current.focus();
  }

  function closeForumLink() {
    const dialog = linkDialog.current;
    if (typeof dialog?.close === "function") dialog.close();
    else dialog?.removeAttribute("open");
    restoreSelection(linkTarget.current?.range);
    linkTarget.current = null;
  }

  function applyForumLink() {
    const target = linkTarget.current;
    const url = linkUrl.current;
    if (!target || !url || !linkVip.current || !linkText.current) return;
    const href = safeRichTextHref(url.value);
    if (!href) {
      url.setCustomValidity(english ? "Enter a valid http(s) URL or site path." : "请输入有效的 http(s) 链接或站内路径。");
      url.reportValidity();
      url.setCustomValidity("");
      return;
    }
    const { anchor, range } = target;
    const label = linkText.current.value.trim() || href;
    const link = anchor ?? document.createElement("a");
    link.setAttribute("href", href);
    link.dataset.forumLink = linkVip.current.checked ? "vip" : "public";
    closeForumLink();
    if (anchor) {
      if (link.textContent?.trim() !== label) link.textContent = label;
      publishValue();
    } else {
      if (!range.collapsed && range.toString().trim() === label) {
        const selection = range.cloneContents();
        const block = selection.firstElementChild;
        if (selection.childNodes.length === 1 && block?.matches("p,div,h2,h3,blockquote")) selection.replaceChildren(...block.childNodes);
        if (selection.querySelector("p,div,h2,h3,blockquote,br")) {
          setLinkNotice(english ? "Select text within one paragraph." : "请选择同一段落内的文字。");
          return;
        }
        link.append(selection);
      } else link.textContent = label;
      insertHtml(link.outerHTML, range);
    }
  }

  function addLink() {
    if (forumLinks) return openForumLink();
    const url = window.prompt(english ? "Enter an http(s) link" : "输入 http(s) 链接", "https://");
    if (!url || !/^https?:\/\//i.test(url.trim()) || /[\x00-\x20<>"']/u.test(url.trim())) return;
    const selection = restoreSelection();
    if (!selection) return;
    if (selection.isCollapsed) {
      const link = document.createElement("a");
      link.href = url.trim();
      link.textContent = english ? "link text" : "链接文字";
      insertHtml(link.outerHTML);
    } else applyCommand("createLink", url.trim());
  }

  const buttonBaseClass = "rounded-lg border border-[var(--enhe-border,#d8d8d8)] px-2.5 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";
  const buttonClass = `${buttonBaseClass} bg-white text-[var(--enhe-text,#080808)] hover:bg-slate-50`;
  const actionButtonClass = `${buttonBaseClass} bg-white text-[var(--enhe-text,#080808)] rich-text-editor__action`;
  return (
    <div className="rich-text-editor grid min-w-0 gap-2" aria-busy={uploading} data-no-card-glow>
      {uploadError && <p role="alert">{uploadError}</p>}
      {validationError && <p id={errorId} role="alert">{validationError}</p>}
      <div
        ref={surfaceRef}
        id={id}
        role="textbox"
        aria-label={ariaLabel ?? (english ? "Content" : "内容")}
        aria-multiline="true"
        aria-required={required}
        aria-invalid={validationError ? true : undefined}
        aria-describedby={validationError ? errorId : undefined}
        contentEditable
        suppressContentEditableWarning
        data-emoji-picker={emojiPicker ? "on" : undefined}
        data-placeholder={placeholder}
        data-empty={!storedValue.trim()}
        data-testid="rich-text-visual-editor"
        className={`rich-text-editor__surface rich-text-content ${className ?? "min-h-48 w-full rounded-xl border border-[var(--enhe-border,#d8d8d8)] bg-background p-3 text-[var(--enhe-text,#080808)]"}`}
        style={{ minHeight: `${Math.max(4, rows) * 1.5}rem` }}
        dangerouslySetInnerHTML={initialMarkup.current}
        onInput={publishValue}
        onCompositionEnd={publishValue}
        onKeyUp={rememberSelection}
        onMouseUp={rememberSelection}
        onFocus={rememberSelection}
        onClick={(event) => {
          const link = (event.target as HTMLElement).closest("a");
          if (!link) return;
          event.preventDefault();
          if (forumLinks && window.getSelection()?.isCollapsed) openForumLink(link);
        }}
        onPaste={(event) => { event.preventDefault(); insertPastedText(event.clipboardData.getData("text/plain")); }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); insertPastedText(event.dataTransfer.getData("text/plain")); }}
      />
      <div className="rich-text-editor__toolbar flex flex-wrap items-center gap-2" role="toolbar" aria-label={english ? "Text formatting" : "文字格式工具"}>
        <button type="button" className={actionButtonClass} aria-pressed={boldActive} onMouseDown={keepSelection} onClick={() => applyCommand("bold")}>{english ? "Bold" : "加粗"}</button>
        <label className="flex items-center gap-1 text-sm text-[var(--enhe-text,#080808)]">
          <span className="sr-only">{english ? "Font size" : "字体大小"}</span>
          <select className={buttonClass} defaultValue="" onMouseDown={rememberSelection} onChange={(event) => { if (event.target.value) applyFontSize(event.target.value); event.currentTarget.value = ""; }}>
            <option value="" disabled>{english ? "Size" : "字号"}</option>
            {[14, 16, 18, 24, 32].map((size) => <option key={size} value={size}>{size}px</option>)}
          </select>
        </label>
        <button type="button" className={actionButtonClass} onMouseDown={keepSelection} onClick={addLink}>{english ? "Link" : "超链接"}</button>
        <label className="flex items-center gap-1 text-sm text-[var(--enhe-text,#080808)]">
          <span className="sr-only">{english ? "Text background" : "文字背景"}</span>
          <select className={buttonClass} defaultValue="" onMouseDown={rememberSelection} onChange={(event) => { if (event.target.value) applyCommand("hiliteColor", event.target.value); event.currentTarget.value = ""; }}>
            <option value="" disabled>{english ? "Highlight" : "背景色"}</option>
            <option value="#fff3cd">{english ? "Yellow" : "黄色"}</option>
            <option value="#dbeafe">{english ? "Blue" : "蓝色"}</option>
            <option value="#fce7f3">{english ? "Pink" : "粉色"}</option>
          </select>
        </label>
        <button type="button" className={actionButtonClass} onMouseDown={keepSelection} onClick={() => insertCode(false)}>{english ? "Inline code" : "行内代码"}</button>
        <button type="button" className={actionButtonClass} onMouseDown={keepSelection} onClick={() => insertCode(true)}>{english ? "Code block" : "代码块"}</button>
        <button type="button" className={actionButtonClass} onMouseDown={keepSelection} onClick={insertTable}>{english ? "Insert table" : "插入表格"}</button>
        {newsMedia && <label className={`${buttonClass} cursor-pointer focus-within:outline`} onMouseDown={rememberSelection}>
          {uploading ? (english ? "Uploading…" : "上传中…") : (english ? "Insert image or video" : "插入图片或视频")}
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" disabled={uploading}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void insertNewsMedia(file);
            }} />
        </label>}
      </div>
      {forumLinks && <>
        {linkNotice && <p role="status" className="text-sm">{linkNotice}</p>}
        <dialog
          ref={linkDialog}
          className="rich-text-editor__link-dialog"
          aria-label={english ? "Link" : "超链接"}
          onCancel={(event) => { event.preventDefault(); closeForumLink(); }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              applyForumLink();
            }
          }}
        >
          <h2>{english ? "Link" : "超链接"}</h2>
          <label>{english ? "Link text" : "链接文字"}<input ref={linkText} type="text" autoComplete="off" /></label>
          <label>{english ? "Link URL" : "链接地址"}<input ref={linkUrl} type="text" inputMode="url" placeholder="https://" autoComplete="off" /></label>
          <label className="forum-vip-field">
            <input ref={linkVip} type="checkbox" />
            <span>{english ? "VIP download link" : "VIP 下载链接"}</span>
          </label>
          <p className="text-sm">{english ? "Leave unchecked for a public link. Selecting this also enables VIP downloads for the topic." : "不勾选时所有人都可访问。勾选后将自动开启话题的 VIP 专享下载。"}</p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={closeForumLink}>{english ? "Cancel" : "取消"}</button>
            <button type="button" onClick={applyForumLink}>{english ? "Apply" : "确定"}</button>
          </div>
        </dialog>
      </>}
      <textarea
        ref={textareaRef}
        name={name}
        hidden
        readOnly
        aria-hidden="true"
        data-visual-editor="true"
        value={storedValue}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        rows={rows}
        data-emoji-picker={emojiPicker ? "on" : undefined}
      />
    </div>
  );
}
