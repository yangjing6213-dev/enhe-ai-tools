"use client";

import { useState, type FormEvent } from "react";
import { Paperclip, Send, X } from "lucide-react";
import { Field, textareaClass } from "@/app/admin/admin-ui";
import { Button } from "@/components/ui/button";

type DeliveryFormProps = {
  orderId: string;
  submissionId: string;
  accept: string;
  maxFiles: number;
  maxBytes: number;
  maxCharacters: number;
  hasHistory: boolean;
};

export function DeliveryForm({ orderId, submissionId, accept, maxFiles, maxBytes, maxCharacters, hasHistory }: DeliveryFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  const endpoint = `/api/admin/orders/${encodeURIComponent(orderId)}/delivery`;
  const limit = `每次最多 ${maxFiles} 个附件，合计不超过 ${maxBytes / 1024 / 1024} MB`;

  function selectFiles(next: File[]) {
    if (next.length > maxFiles || next.reduce((sum, item) => sum + item.size, 0) > maxBytes) {
      setError(`${limit}。此次选择未添加。`);
      return;
    }
    setError("");
    setFiles(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    data.delete("attachments");
    files.forEach(file => data.append("attachments", file));
    if (!files.length && !String(data.get("message") ?? "").trim()) {
      setError("请填写发货文案或添加附件。");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "POST", body: data, headers: { Accept: "application/json" } });
      const result = await response.json();
      if (response.ok && result.id === `delivery-${submissionId}`) {
        window.location.replace(`/admin/orders/${encodeURIComponent(orderId)}?sent=${result.id}#shipping`);
        return;
      }
      setError(result.error || "请核对发货记录后重试。");
    } catch {
      setError("未收到发送结果，请核对发货记录。原表单重试不会重复发货。");
    }
    setPending(false);
  }

  return (
    <form action={endpoint} method="post" encType="multipart/form-data" onSubmit={submit} className="mt-5 grid min-w-0 gap-4">
      <input type="hidden" name="submissionId" value={submissionId} />
      <Field label="发货文案">
        <textarea name="message" className={textareaClass} maxLength={maxCharacters} disabled={pending}
          placeholder="填写交付说明、使用方法或收货须知，也可仅发送附件。请勿填写密码或密钥。" />
      </Field>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-semibold focus-within:ring-2 focus-within:ring-blue-500">
          <Paperclip size={16} aria-hidden />添加附件
          <input type="file" name="attachments" accept={accept} multiple disabled={pending} aria-describedby="delivery-help"
            className="sr-only"
            onChange={event => {
              selectFiles([...files, ...Array.from(event.currentTarget.files ?? [])]);
              event.currentTarget.value = "";
            }} />
        </label>
        <span aria-live="polite" className="text-sm text-[var(--marketing-muted)]">
          {files.length ? `已选择 ${files.length} 个附件，共 ${bytes >= 1024 ** 2 ? (bytes / 1024 ** 2).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB"}` : "可添加文件、图片或视频"}
        </span>
      </div>
      <p id="delivery-help" className="text-xs leading-6 text-[var(--marketing-muted)]">
        {limit}，单张图片不超过 10 MB。支持 JPG、PNG、WebP、GIF、MP4、WebM、MOV、M4V、PDF、TXT、CSV、Office 文档及 ZIP、RAR、7Z 压缩包。
      </p>
      {files.length > 0 && (
        <ul className="grid gap-2 text-sm">
          {files.map((file, index) => (
            <li key={index} className="flex min-w-0 items-center gap-2 rounded-xl border px-3 py-1">
              <Paperclip size={16} aria-hidden className="shrink-0" />
              <span className="min-w-0 flex-1 break-all">{file.name}</span>
              <span className="shrink-0 text-xs">{Math.ceil(file.size / 1024)} KB</span>
              <button type="button" aria-label={`移除 ${file.name}`} disabled={pending} className="grid size-10 place-items-center rounded-lg"
                onClick={() => selectFiles(files.filter((_, i) => index !== i))}><X size={18} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      <Button type="submit" disabled={pending} className="h-auto min-h-11 w-fit gap-2 px-6 py-3 font-semibold">
        <Send size={16} aria-hidden />{pending ? "发货中…" : hasHistory ? "补充发货" : "发货"}
      </Button>
    </form>
  );
}
