"use client";

import { useMemo, useRef, useState } from "react";
import {
  cleanTable,
  parseCsvText,
  summarizeTable,
  toCsvText,
  type CellValue,
} from "@/lib/table-cleaner";

const FREE_ROW_LIMIT = 200;
const FREE_INSIGHT_LIMIT = 3;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 50000;

type Parsed = { headers: string[]; rows: CellValue[][]; fileName: string };

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function TableCleanerTool({ entitled }: { entitled: boolean }) {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [error, setError] = useState("");
  const [dedupe, setDedupe] = useState(true);
  const [showOriginal, setShowOriginal] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const result = useMemo(() => {
    if (!parsed) return null;
    const cleaned = cleanTable(parsed.headers, parsed.rows, { dedupe, normalize: true });
    return { ...cleaned, summary: summarizeTable(cleaned.headers, cleaned.rows) };
  }, [parsed, dedupe]);

  async function handleFile(file: File) {
    setError("");
    if (file.size === 0) return setError("文件是空的，请选择有内容的 .xlsx 或 .csv 表格。");
    if (file.size > MAX_FILE_BYTES) return setError("文件超过 10MB 上限，请拆分后再上传。");
    const lower = file.name.toLowerCase();
    try {
      let headers: string[] = [];
      let rows: CellValue[][] = [];
      if (lower.endsWith(".csv")) {
        ({ headers, rows } = parseCsvText(await file.text()));
      } else if (lower.endsWith(".xlsx")) {
        const XLSX = await import("xlsx");
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        if (!sheet) throw new Error("no sheet");
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null, raw: true });
        headers = (aoa[0] ?? []).map((h, i) => String(h ?? `列${i + 1}`).trim() || `列${i + 1}`);
        rows = aoa.slice(1).map((r) =>
          headers.map((_, i) => {
            const v = r[i];
            if (v instanceof Date) return v.toISOString().slice(0, 10);
            return (v as CellValue) ?? null;
          })
        );
      } else {
        return setError("只支持 .xlsx / .csv 文件。");
      }
      rows = rows.filter((r) => r.some((c) => c !== null && String(c).trim() !== ""));
      if (!headers.length || !rows.length) return setError("没有读到数据行，请确认第一行是表头、下面有数据。");
      if (rows.length > MAX_ROWS) return setError(`数据超过 ${MAX_ROWS} 行上限，请拆分后再上传。`);
      setParsed({ headers, rows, fileName: file.name });
      setShowOriginal(false);
    } catch {
      setError("文件读取失败，可能已损坏或格式不对，请换一个 .xlsx / .csv 文件重试。");
    }
  }

  const previewRows = result
    ? (showOriginal ? parsed!.rows : result.rows).slice(0, entitled ? 50 : FREE_ROW_LIMIT > 50 ? 50 : FREE_ROW_LIMIT)
    : [];
  const insights = result ? result.summary.insights.slice(0, entitled ? undefined : FREE_INSIGHT_LIMIT) : [];
  const overFreeLimit = !!parsed && !entitled && parsed.rows.length > FREE_ROW_LIMIT;

  async function exportXlsx() {
    if (!result || !entitled) return;
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([result.headers, ...result.rows]), "清洗后");
    const summaryAoa: CellValue[][] = [
      ["经营摘要"],
      ...result.summary.insights.map((s) => [s]),
      [],
      ["指标", "合计", "平均", "最小", "最大", "样本数"],
      ...result.summary.numericStats.map((s) => [s.column, s.sum, s.avg, s.min, s.max, s.count]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryAoa), "经营摘要");
    XLSX.writeFile(wb, "表格清洗结果.xlsx");
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-5 sm:p-8" aria-label="表格清洗工具">
      <div
        className="rounded-2xl border-2 border-dashed border-border p-8 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) void handleFile(f);
        }}
      >
        <p className="text-2xl font-black">把乱表格拖到这里</p>
        <p className="mt-1 font-semibold text-muted-foreground">或点击下方按钮选择文件，上传后自动清洗</p>
        <p className="mt-2 text-sm text-muted-foreground">
          支持 .xlsx / .csv，单文件 ≤10MB、≤{MAX_ROWS} 行。表格只在你的浏览器里处理，不上传、不留存。
        </p>
        <button
          type="button"
          className="mt-5 min-h-12 w-full rounded-full bg-primary px-8 py-4 text-lg font-black text-primary-foreground sm:w-auto"
          onClick={() => inputRef.current?.click()}
        >
          一键上传并清洗
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.csv"
          className="hidden"
          aria-label="选择表格文件"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = "";
          }}
        />
        {parsed && <p className="mt-3 text-sm">已读取：{parsed.fileName}（{parsed.rows.length} 行）</p>}
        {error && <p role="alert" className="mt-3 font-semibold text-destructive">{error}</p>}
      </div>

      {result && parsed && (
        <div className="mt-8 space-y-8">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} />
              去除重复行
            </label>
            <button type="button" className="min-h-11 rounded-full border border-border px-4 py-2 text-sm font-bold" onClick={() => setShowOriginal((v) => !v)}>
              {showOriginal ? "看清洗后" : "恢复看原表"}
            </button>
          </div>

          <div>
            <h2 className="text-xl font-bold">清洗报告</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["原表行数", result.report.inputRows],
                ["清洗后行数", result.report.outputRows],
                ["删除重复行", result.report.duplicatesRemoved],
                ["修正单元格", result.report.cellsFixed],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-muted p-4">
                  <p className="text-2xl font-black">{value}</p>
                  <p className="text-sm text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
            {result.report.categoryMerges.length > 0 && (
              <p className="mt-3 text-sm">类别合并：{result.report.categoryMerges.map((m) => `「${m.from}」→「${m.to}」×${m.count}`).join("；")}</p>
            )}
            {result.report.anomalies.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer font-semibold">异常清单（{result.report.anomalies.length} 条）</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {result.report.anomalies.slice(0, 50).map((a, i) => (
                    <li key={i}>第 {a.row} 行「{a.column}」= {a.value}：{a.reason}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <div>
            <h2 className="text-xl font-bold">经营摘要</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {result.summary.numericStats.slice(0, 6).map((s) => (
                <div key={s.column} className="rounded-2xl bg-muted p-4">
                  <p className="font-bold">{s.column}</p>
                  <p className="mt-1 text-sm text-muted-foreground">合计 {s.sum.toLocaleString()} · 平均 {s.avg.toLocaleString()} · 样本 {s.count}</p>
                </div>
              ))}
            </div>
            {result.summary.topCategory && (
              <div className="mt-4">
                <p className="font-semibold">「{result.summary.topCategory.column}」Top 项</p>
                <div className="mt-2 space-y-1">
                  {result.summary.topCategory.items.map((item) => {
                    const max = result.summary.topCategory!.items[0].count || 1;
                    return (
                      <div key={item.name} className="flex items-center gap-2 text-sm">
                        <span className="w-28 shrink-0 truncate">{item.name}</span>
                        <span className="h-4 rounded bg-primary" style={{ width: `${Math.max(4, (item.count / max) * 60)}%` }} />
                        <span>{item.count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <ul className="mt-4 list-disc space-y-1 pl-5">
              {insights.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
            {!entitled && result.summary.insights.length > FREE_INSIGHT_LIMIT && (
              <p className="mt-2 text-sm text-muted-foreground">免费额度显示前 {FREE_INSIGHT_LIMIT} 条解读，买断后看全部。</p>
            )}
          </div>

          <details>
            <summary className="cursor-pointer font-bold">查看清洗后表格预览</summary>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full text-left text-sm">
              <thead><tr>{result.headers.map((h) => <th key={h} className="border-b border-border p-2">{h}</th>)}</tr></thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-border p-2">{c ?? ""}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          </details>
          <p className="text-sm text-muted-foreground">预览前 {previewRows.length} 行{overFreeLimit ? `；免费额度预览上限 ${FREE_ROW_LIMIT} 行，全量清洗与导出需买断解锁` : ""}。</p>

          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={!entitled} onClick={() => void exportXlsx()} className="min-h-11 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground disabled:opacity-40">
              导出清洗后表格 + 摘要 (.xlsx)
            </button>
            <button
              type="button"
              disabled={!entitled}
              onClick={() => result && downloadBlob(new Blob([toCsvText(result.headers, result.rows)], { type: "text/csv;charset=utf-8" }), "表格清洗结果.csv")}
              className="min-h-11 rounded-full border border-border px-6 py-3 font-bold disabled:opacity-40"
            >
              导出 .csv
            </button>
            {!entitled && <p className="self-center text-sm font-semibold">导出已锁定：9.9 元终身买断，免费更新，解锁全量清洗与导出。</p>}
          </div>
        </div>
      )}
    </section>
  );
}
