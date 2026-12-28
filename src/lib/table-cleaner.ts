/**
 * 表格清洗核心逻辑（纯函数、无依赖，可在浏览器与 Node 中运行）。
 *
 * 约定：
 * - 清洗报告中的计数（cellsFixed / emptyCells / categoryMerges / anomalies）
 *   均以原表输入为口径统计，包含后来被去重删除的行，方便与原表逐项对账。
 * - anomalies.row 为原表行号：表头是第 1 行，第一条数据是第 2 行。
 * - normalize=false 时不做格式规范化（不 trim、不转金额/日期、不合并类别），
 *   但空字符串仍统一转为 null，异常检测与去重照常进行。
 */

export type CellValue = string | number | null;

export interface CleanOptions {
  dedupe: boolean;
  normalize: boolean;
}

export interface Anomaly {
  row: number;
  column: string;
  value: string;
  reason: string;
}

export interface CleanReport {
  inputRows: number;
  outputRows: number;
  duplicatesRemoved: number;
  cellsFixed: number;
  emptyCells: number;
  anomalies: Anomaly[];
  categoryMerges: { from: string; to: string; count: number }[];
}

export interface NumericStat {
  column: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export interface TableSummary {
  numericStats: NumericStat[];
  topCategory: { column: string; items: { name: string; count: number }[] } | null;
  /** column 为被汇总的数值列名，points.label 为日期（YYYY-MM-DD）。 */
  trend: { column: string; points: { label: string; value: number }[] } | null;
  insights: string[];
}

/* ------------------------------------------------------------------ */
/* 文本规范化                                                          */
/* ------------------------------------------------------------------ */

/** 全角转半角：全角 ASCII、全角空格、全角货币符号。中文标点保持不变。 */
function toHalfWidth(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0xff01 && code <= 0xff5e) out += String.fromCodePoint(code - 0xfee0);
    else if (code === 0x3000) out += " ";
    else if (code === 0xffe5) out += "¥";
    else if (code === 0xffe1) out += "£";
    else out += ch;
  }
  return out;
}

/** 全角转半角 + 多空格（含换行/制表）压缩为单个空格 + trim。 */
function normalizeText(text: string): string {
  return toHalfWidth(text).replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------ */
/* 数值 / 日期解析                                                     */
/* ------------------------------------------------------------------ */

interface ParsedNumber {
  value: number;
  /** 是否带货币符号或「元」后缀（区别于纯数字串，如编号）。 */
  hasCurrency: boolean;
}

/**
 * 解析数值字符串：纯数字、千分位、金额（¥1,234.50 / -¥100 / 100元）均可。
 * 前导零的纯数字串（如编号 00123）与超过 15 位的整数串不转换，避免丢精度/改编号。
 */
function parseNumericString(text: string): ParsedNumber | null {
  const scientific = /^[+-]?(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+$/.test(text);
  if (scientific) {
    const value = Number(text);
    return Number.isFinite(value) ? { value, hasCurrency: false } : null;
  }
  const match = text.match(/^([+-]?)(?:([¥$€£])\s*)?([+-]?)([\d,]+(?:\.\d+)?|\.\d+)(\s*元)?$/);
  if (!match) return null;
  const [, signBefore, currency, signAfter, body, yuan] = match;
  if (signBefore && signAfter) return null;
  const hasCurrency = Boolean(currency || yuan);
  const [intPart, decPart] = body.split(".");
  if (intPart.includes(",")) {
    // 千分位必须分组正确，如 1,234 / 12,345,678；1,23 不算数值。
    if (!/^\d{1,3}(,\d{3})+$/.test(intPart)) return null;
  }
  const intDigits = intPart.replace(/,/g, "");
  if (!hasCurrency && intDigits.length > 1 && intDigits.startsWith("0")) return null;
  if (intDigits.length > 15) return null;
  const sign = signBefore || signAfter;
  const value = Number(`${sign}${intDigits}${decPart ? `.${decPart}` : ""}`);
  return Number.isFinite(value) ? { value, hasCurrency } : null;
}

function formatDateParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * 解析日期字符串并统一为 YYYY-MM-DD。
 * 支持 2026-1-2 / 2026/1/2 / 2026.1.2 / 2026年1月2日，可带时间部分（只保留日期）。
 * 校验真实日历日期，2026/2/30 之类返回 null。
 */
function parseDateString(text: string): string | null {
  const match = text.match(
    /^(\d{4})(?:[-/.](\d{1,2})[-/.](\d{1,2})|年(\d{1,2})月(\d{1,2})日)(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/,
  );
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2] ?? match[4]);
  const day = Number(match[3] ?? match[5]);
  return formatDateParts(year, month, day);
}

/** 20260102 形式的 8 位日期（仅在日期列语境下使用，避免误伤编号）。 */
function parseCompactDate(text: string): string | null {
  const match = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!match) return null;
  return formatDateParts(Number(match[1]), Number(match[2]), Number(match[3]));
}

/* ------------------------------------------------------------------ */
/* 列类型推断                                                          */
/* ------------------------------------------------------------------ */

const DATE_HEADER = /日期|date|datetime/i;
/** 「时间」表头较宽泛（如营业时间 9:00-18:00），仅在已有日期值时才作日期列提示。 */
const TIME_HEADER = /时间/;
const NUMERIC_HEADER =
  /金额|价格|单价|总价|销售额|收入|成本|利润|数量|销量|库存|件数|人数|次数|分数|得分|重量|面积|amount|price|total|revenue|sales|cost|qty|quantity|count/i;
const AMOUNT_HEADER = /金额|销售额|收入|总价|amount|revenue|sales|total/i;
const CATEGORY_HEADER =
  /类别|分类|类型|渠道|城市|地区|区域|省份|部门|状态|品类|来源|category|type|channel|city|region|status/i;
/** 编号/编码类列：即使值是数字串也不当数值列。 */
const ID_HEADER = /编号|编码|代码|单号|电话|手机|id|code/i;
/** 含这些词时，数值表头提示失效（如「金额单位」「数量类型」是文本列）。 */
const NUMERIC_HINT_BLOCKER = /单位|名称|类型|类别|状态|备注/;

type CellKind = "empty" | "number" | "date" | "text";

interface InterpretedCell {
  /** 清洗/汇总时使用的值。 */
  value: CellValue;
  kind: CellKind;
  /** 原始值的规范化展示形式，用于异常清单对账。 */
  display: string;
  /** 原始值为 NaN / Infinity 等非有限数值。 */
  invalidNumber: boolean;
}

/**
 * 解释单个单元格：判定类型，并在 convert=true 时给出转换后的值
 * （金额/纯数字串 → number，日期串 → YYYY-MM-DD，文本 → 规范化文本）。
 * convert=false 时保留原始值，但类型判定口径不变（供异常检测）。
 */
function interpretCell(raw: CellValue, header: string, convert: boolean): InterpretedCell {
  if (raw === null) return { value: null, kind: "empty", display: "", invalidNumber: false };
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) {
      return { value: null, kind: "empty", display: String(raw), invalidNumber: true };
    }
    // 日期列中的 20260102 形式的整数，按日期解释。
    if (DATE_HEADER.test(header) && Number.isInteger(raw)) {
      const date = parseCompactDate(String(raw));
      if (date) {
        return { value: convert ? date : raw, kind: "date", display: String(raw), invalidNumber: false };
      }
    }
    return { value: raw, kind: "number", display: String(raw), invalidNumber: false };
  }
  const text = normalizeText(raw);
  if (text === "") return { value: null, kind: "empty", display: "", invalidNumber: false };
  const date = parseDateString(text) ?? (DATE_HEADER.test(header) ? parseCompactDate(text) : null);
  if (date) {
    return { value: convert ? date : raw, kind: "date", display: text, invalidNumber: false };
  }
  const numeric = parseNumericString(text);
  if (numeric && (numeric.hasCurrency || !ID_HEADER.test(header))) {
    return {
      value: convert ? numeric.value : raw,
      kind: "number",
      display: text,
      invalidNumber: false,
    };
  }
  return { value: convert ? text : raw, kind: "text", display: text, invalidNumber: false };
}

interface ColumnInfo {
  index: number;
  header: string;
  numericCount: number;
  dateCount: number;
  textCount: number;
  emptyCount: number;
  isNumeric: boolean;
  isDate: boolean;
  median: number | null;
}

function medianOf(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function analyzeColumns(headers: string[], grid: InterpretedCell[][]): ColumnInfo[] {
  return headers.map((header, index) => {
    let numericCount = 0;
    let dateCount = 0;
    let textCount = 0;
    let emptyCount = 0;
    const numericValues: number[] = [];
    for (const row of grid) {
      const cell = row[index];
      if (cell.kind === "number") {
        numericCount += 1;
        if (typeof cell.value === "number") numericValues.push(cell.value);
        else {
          // normalize=false 时数值仍是字符串，解析出数值供中位数计算。
          const parsed = parseNumericString(cell.display);
          if (parsed) numericValues.push(parsed.value);
        }
      } else if (cell.kind === "date") dateCount += 1;
      else if (cell.kind === "text") textCount += 1;
      else emptyCount += 1;
    }
    const nonEmpty = numericCount + dateCount + textCount;
    const idColumn = ID_HEADER.test(header);
    const dateHint =
      (DATE_HEADER.test(header) || (TIME_HEADER.test(header) && dateCount > 0)) && !idColumn;
    const numericHint =
      NUMERIC_HEADER.test(header) && !NUMERIC_HINT_BLOCKER.test(header) && !idColumn;

    // 日期列：表头提示 + 有日期值（或全是文本、疑似写错的日期），
    // 或日期值占非空值一半以上。
    const isDate =
      !idColumn &&
      (dateHint
        ? dateCount > 0 || (textCount > 0 && numericCount === 0)
        : dateCount > 0 && dateCount * 2 >= nonEmpty && dateCount >= numericCount);
    // 数值列：表头提示，或数值占非空值一半以上。
    const isNumeric =
      !idColumn &&
      !isDate &&
      (numericHint
        ? numericCount > 0 || textCount > 0
        : numericCount > 0 && numericCount * 2 >= nonEmpty);

    return {
      index,
      header,
      numericCount,
      dateCount,
      textCount,
      emptyCount,
      isNumeric,
      isDate,
      median: medianOf(numericValues),
    };
  });
}

/** 统一行宽：以表头与最长行为准，缺失表头补「列N」，短行补 null，不丢数据。 */
function normalizeShape(
  headers: string[],
  rows: CellValue[][],
): { headers: string[]; rows: CellValue[][] } {
  const width = Math.max(headers.length, ...rows.map((row) => row.length), 0);
  const shapedHeaders = Array.from({ length: width }, (_, i) => headers[i] ?? `列${i + 1}`);
  const shapedRows = rows.map((row) =>
    Array.from({ length: width }, (_, i) => row[i] ?? null),
  );
  return { headers: shapedHeaders, rows: shapedRows };
}

/* ------------------------------------------------------------------ */
/* 数字格式化（确定性，不依赖 locale）                                  */
/* ------------------------------------------------------------------ */

function round6(value: number): number {
  return Number(value.toFixed(6));
}

/** 千分位 + 最多两位小数（极小值保留更多位），去掉尾零。 */
function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const abs = Math.abs(value);
  const decimals = abs > 0 && abs < 0.01 ? 6 : 2;
  const fixed = value.toFixed(decimals);
  const [intPart, decPart = ""] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmedDec = decPart.replace(/0+$/, "");
  return trimmedDec ? `${grouped}.${trimmedDec}` : grouped;
}

function formatPercent(part: number, total: number): string {
  if (total === 0) return "0.0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

/* ------------------------------------------------------------------ */
/* cleanTable                                                          */
/* ------------------------------------------------------------------ */

export function cleanTable(
  headers: string[],
  rows: CellValue[][],
  options: CleanOptions,
): { headers: string[]; rows: CellValue[][]; report: CleanReport } {
  const shaped = normalizeShape(headers, rows);
  const cleanHeaders = shaped.headers.map((header, i) => {
    if (!options.normalize) return header;
    return normalizeText(header) || `列${i + 1}`;
  });

  // 第一遍：逐单元格解释（转换或保留原值）。
  const grid: InterpretedCell[][] = shaped.rows.map((row) =>
    row.map((raw, col) => interpretCell(raw, cleanHeaders[col], options.normalize)),
  );
  const columns = analyzeColumns(cleanHeaders, grid);

  let emptyCells = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell.kind === "empty" && !cell.invalidNumber) emptyCells += 1;
    }
  }

  // 同义类别合并：文本列中 trim/全半角/大小写等价的值，统一为首次出现的形式。
  const mergeCounts = new Map<string, { from: string; to: string; count: number }>();
  if (options.normalize) {
    for (const column of columns) {
      // 编号/编码列大小写可能有别义，不做类别合并。
      if (column.isNumeric || column.isDate || ID_HEADER.test(column.header)) continue;
      const canonical = new Map<string, string>();
      for (const row of grid) {
        const cell = row[column.index];
        if (cell.kind !== "text" || typeof cell.value !== "string") continue;
        const key = cell.value.toLowerCase();
        const first = canonical.get(key);
        if (first === undefined) {
          canonical.set(key, cell.value);
        } else if (first !== cell.value) {
          const mergeKey = `${cell.value}\u0000${first}`;
          const existing = mergeCounts.get(mergeKey);
          if (existing) existing.count += 1;
          else mergeCounts.set(mergeKey, { from: cell.value, to: first, count: 1 });
          cell.value = first;
        }
      }
    }
  }

  // 修正单元格数：最终值与原值不同，且不含「空 → null」（单独计 emptyCells）。
  let cellsFixed = 0;
  grid.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const original = shaped.rows[rowIndex][colIndex];
      const wasEmpty = original === null || (typeof original === "string" && normalizeText(original) === "");
      if (!wasEmpty && cell.value !== original) cellsFixed += 1;
    });
  });

  // 异常检测（行号为原表行号，表头第 1 行）。
  const anomalies: Anomaly[] = [];
  grid.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const column = columns[colIndex];
      const base = { row: rowIndex + 2, column: column.header, value: cell.display };
      if (cell.invalidNumber) {
        anomalies.push({ ...base, reason: `「${column.header}」中出现非有限数值` });
        return;
      }
      if (column.isNumeric && (cell.kind === "text" || cell.kind === "date")) {
        anomalies.push({ ...base, reason: `数值列「${column.header}」中出现非数值文本` });
      } else if (column.isDate && cell.kind === "text") {
        anomalies.push({ ...base, reason: `日期列「${column.header}」中无法解析为日期` });
      } else if (column.isDate && cell.kind === "number") {
        anomalies.push({ ...base, reason: `日期列「${column.header}」中出现非日期数值` });
      }
      if (
        column.isNumeric &&
        cell.kind === "number" &&
        column.numericCount >= 5 &&
        column.median !== null &&
        column.median > 0
      ) {
        const value =
          typeof cell.value === "number" ? cell.value : parseNumericString(cell.display)?.value;
        if (value !== undefined && value > column.median * 10) {
          anomalies.push({
            ...base,
            reason:
              `「${column.header}」数值 ${formatNumber(value)} 超过该列中位数 ` +
              `${formatNumber(column.median)} 的 10 倍（阈值 ${formatNumber(column.median * 10)}）`,
          });
        }
      }
    });
  });

  // 整行去重（按清洗后的值比较，保留首次出现）。
  const cleanedRows = grid.map((row) => row.map((cell) => cell.value));
  let outputRows = cleanedRows;
  let duplicatesRemoved = 0;
  if (options.dedupe) {
    const seen = new Set<string>();
    outputRows = [];
    for (const row of cleanedRows) {
      const key = JSON.stringify(row);
      if (seen.has(key)) duplicatesRemoved += 1;
      else {
        seen.add(key);
        outputRows.push(row);
      }
    }
  }

  return {
    headers: cleanHeaders,
    rows: outputRows,
    report: {
      inputRows: rows.length,
      outputRows: outputRows.length,
      duplicatesRemoved,
      cellsFixed,
      emptyCells,
      anomalies,
      categoryMerges: [...mergeCounts.values()],
    },
  };
}

/* ------------------------------------------------------------------ */
/* summarizeTable                                                      */
/* ------------------------------------------------------------------ */

export function summarizeTable(headers: string[], rows: CellValue[][]): TableSummary {
  const shaped = normalizeShape(headers, rows);
  const displayHeaders = shaped.headers.map((header, i) => normalizeText(header) || `列${i + 1}`);
  // 汇总时同样解释单元格：金额串/日期串可直接统计，不要求先清洗。
  const grid: InterpretedCell[][] = shaped.rows.map((row) =>
    row.map((raw, col) => interpretCell(raw, displayHeaders[col], true)),
  );
  const columns = analyzeColumns(displayHeaders, grid);

  const numericStats: NumericStat[] = [];
  for (const column of columns) {
    if (!column.isNumeric) continue;
    const values = grid
      .map((row) => row[column.index].value)
      .filter((value): value is number => typeof value === "number");
    if (!values.length) continue;
    const sum = values.reduce((acc, value) => acc + value, 0);
    numericStats.push({
      column: column.header,
      count: values.length,
      sum: round6(sum),
      avg: round6(sum / values.length),
      min: Math.min(...values),
      max: Math.max(...values),
    });
  }

  // 分类列：优先选有重复值、不同值不超过 20 的文本列；表头像类别的优先，其次靠前。
  interface CategoryCandidate {
    column: ColumnInfo;
    items: { name: string; count: number }[];
    distinct: number;
    textCount: number;
  }
  const categoryCandidates: CategoryCandidate[] = [];
  for (const column of columns) {
    if (column.isNumeric || column.isDate || column.textCount === 0) continue;
    const counts = new Map<string, { name: string; count: number; firstSeen: number }>();
    grid.forEach((row, rowIndex) => {
      const cell = row[column.index];
      if (cell.kind !== "text" || typeof cell.value !== "string") return;
      const key = cell.value.toLowerCase();
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { name: cell.value, count: 1, firstSeen: rowIndex });
    });
    const items = [...counts.values()]
      .sort((a, b) => b.count - a.count || a.firstSeen - b.firstSeen)
      .slice(0, 5)
      .map(({ name, count }) => ({ name, count }));
    categoryCandidates.push({
      column,
      items,
      distinct: counts.size,
      textCount: column.textCount,
    });
  }
  const repeating = categoryCandidates.filter(
    (c) => c.distinct >= 2 && c.distinct <= 20 && c.distinct < c.textCount,
  );
  const multiValue = categoryCandidates.filter((c) => c.distinct >= 2);
  const categoryPool = repeating.length ? repeating : multiValue.length ? multiValue : categoryCandidates;
  const chosenCategory = [...categoryPool].sort((a, b) => {
    const hintDiff =
      Number(CATEGORY_HEADER.test(b.column.header)) - Number(CATEGORY_HEADER.test(a.column.header));
    return hintDiff || a.column.index - b.column.index;
  })[0];
  const topCategory = chosenCategory
    ? { column: chosenCategory.column.header, items: chosenCategory.items }
    : null;

  // 趋势：第一个日期列 + 数值列（优先金额类表头），按日汇总。
  const dateColumn = columns.find((column) => column.isDate && column.dateCount > 0);
  const numericColumns = columns.filter((column) => column.isNumeric && column.numericCount > 0);
  const trendNumericColumn =
    numericColumns.find((column) => AMOUNT_HEADER.test(column.header)) ?? numericColumns[0];
  let trend: TableSummary["trend"] = null;
  if (dateColumn && trendNumericColumn) {
    const byDate = new Map<string, number>();
    for (const row of grid) {
      const dateCell = row[dateColumn.index];
      const valueCell = row[trendNumericColumn.index];
      if (dateCell.kind !== "date" || typeof dateCell.value !== "string") continue;
      if (typeof valueCell.value !== "number") continue;
      byDate.set(dateCell.value, (byDate.get(dateCell.value) ?? 0) + valueCell.value);
    }
    if (byDate.size) {
      trend = {
        column: trendNumericColumn.header,
        points: [...byDate.entries()]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([label, value]) => ({ label, value: round6(value) })),
      };
    }
  }

  // 中文解读：全部由确定性计算生成，每条标注数字来源列名。
  const insights: string[] = [];
  const primaryStat =
    numericStats.find((stat) => stat.column === trendNumericColumn?.header) ??
    numericStats.find((stat) => AMOUNT_HEADER.test(stat.column)) ??
    numericStats[0];

  if (primaryStat) {
    insights.push(
      `共 ${rows.length} 行数据；「${primaryStat.column}」合计 ${formatNumber(primaryStat.sum)}` +
        `（基于 ${primaryStat.count} 个数值），平均 ${formatNumber(primaryStat.avg)}。`,
    );
  } else {
    insights.push(`共 ${rows.length} 行、${displayHeaders.length} 列数据，未识别到可统计的数值列。`);
  }

  if (chosenCategory && chosenCategory.items.length) {
    const top = chosenCategory.items[0];
    insights.push(
      `「${chosenCategory.column.header}」中「${top.name}」出现最多，共 ${top.count} 次，` +
        `占该列非空值 ${chosenCategory.textCount} 个的 ${formatPercent(top.count, chosenCategory.textCount)}。`,
    );
  }

  if (trend && dateColumn) {
    const peak = trend.points.reduce((best, point) => (point.value > best.value ? point : best));
    if (trend.points.length >= 2) {
      const first = trend.points[0];
      const last = trend.points[trend.points.length - 1];
      const change =
        first.value !== 0
          ? `，从 ${first.label} 的 ${formatNumber(first.value)} 到 ${last.label} 的 ` +
            `${formatNumber(last.value)}，变化 ${formatPercent(last.value - first.value, Math.abs(first.value))}` +
            `${last.value >= first.value ? "（上升）" : "（下降）"}`
          : `，从 ${first.label} 的 ${formatNumber(first.value)} 到 ${last.label} 的 ${formatNumber(last.value)}`;
      insights.push(
        `「${trend.column}」按「${dateColumn.header}」按日汇总共 ${trend.points.length} 天，` +
          `最高为 ${peak.label} 的 ${formatNumber(peak.value)}${change}。`,
      );
    } else {
      insights.push(
        `「${trend.column}」按「${dateColumn.header}」按日汇总只有 ${peak.label} 一天，` +
          `合计 ${formatNumber(peak.value)}。`,
      );
    }
  }

  if (primaryStat) {
    const share =
      primaryStat.sum > 0 && primaryStat.max > 0
        ? `，最大值占「${primaryStat.column}」合计的 ${formatPercent(primaryStat.max, primaryStat.sum)}`
        : "";
    insights.push(
      `「${primaryStat.column}」最大值为 ${formatNumber(primaryStat.max)}、最小值为 ` +
        `${formatNumber(primaryStat.min)}${share}。`,
    );
  }

  const secondaryStat = numericStats.find((stat) => stat !== primaryStat);
  if (secondaryStat) {
    insights.push(
      `「${secondaryStat.column}」合计 ${formatNumber(secondaryStat.sum)}` +
        `（基于 ${secondaryStat.count} 个数值），平均 ${formatNumber(secondaryStat.avg)}。`,
    );
  }

  if (chosenCategory) {
    insights.push(
      `「${chosenCategory.column.header}」共有 ${chosenCategory.distinct} 个不同取值，` +
        `非空值 ${chosenCategory.textCount} 个。`,
    );
  }

  const emptiest = [...columns].sort((a, b) => b.emptyCount - a.emptyCount)[0];
  if (emptiest && emptiest.emptyCount > 0 && rows.length > 0) {
    insights.push(
      `「${emptiest.header}」有 ${emptiest.emptyCount} 个空值，占 ${rows.length} 行的 ` +
        `${formatPercent(emptiest.emptyCount, rows.length)}。`,
    );
  } else if (rows.length > 0 && displayHeaders.length > 0) {
    insights.push(
      `全部 ${rows.length} 行 × ${displayHeaders.length} 列单元格均非空，数据完整度 100%。`,
    );
  }

  // 保证 3~5 条：不足时用结构信息补齐，超出时截断。
  if (insights.length < 3) {
    if (!topCategory) insights.push("未识别到可做 Top 统计的分类列。");
    if (!trend) insights.push("未同时识别到日期列与数值列，无法生成按日趋势。");
    if (displayHeaders.length) {
      insights.push(`列名为：${displayHeaders.map((h) => `「${h}」`).join("、")}。`);
    }
  }

  return {
    numericStats,
    topCategory,
    trend,
    insights: [...new Set(insights)].slice(0, 5),
  };
}

/* ------------------------------------------------------------------ */
/* CSV 解析 / 生成                                                     */
/* ------------------------------------------------------------------ */

/**
 * 解析 CSV 文本：支持 BOM、引号包裹（含逗号/换行/双引号转义）、CRLF/LF/CR。
 * 空行跳过；短行补 null；长行自动补表头「列N」。字段值保持字符串，清洗交给 cleanTable。
 */
export function parseCsvText(text: string): { headers: string[]; rows: CellValue[][] } {
  const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  let fieldStarted = false;
  let fieldQuoted = false;
  let recordQuoted = false;

  const endField = () => {
    record.push(field);
    field = "";
    fieldStarted = false;
    if (fieldQuoted) recordQuoted = true;
    fieldQuoted = false;
  };
  const endRecord = () => {
    endField();
    // 跳过空行（单个未加引号的空字段）；引号包裹的空字段是真实数据，保留。
    if (!(record.length === 1 && record[0] === "" && !recordQuoted)) {
      records.push(record);
    }
    record = [];
    recordQuoted = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "" && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      fieldQuoted = true;
    } else if (ch === ",") {
      endField();
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && source[i + 1] === "\n") i += 1;
      endRecord();
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (fieldStarted || record.length > 0) endRecord();

  if (!records.length) return { headers: [], rows: [] };
  const [headers, ...dataRows] = records;
  const shaped = normalizeShape(headers, dataRows);
  return { headers: shaped.headers, rows: shaped.rows };
}

/**
 * 生成 CSV 文本：带 BOM（Excel 打开中文不乱码）、CRLF 换行、标准转义。
 * null 输出为空字段；单列空字段写成 "" 以免被解析为空行丢失。
 */
export function toCsvText(headers: string[], rows: CellValue[][]): string {
  const shaped = normalizeShape(headers, rows);
  if (!shaped.headers.length) return "\uFEFF";
  const escapeField = (value: CellValue): string => {
    if (value === null) return shaped.headers.length === 1 ? '""' : "";
    const text = String(value);
    if (text === "" && shaped.headers.length === 1) return '""';
    if (/[",\r\n]/.test(text) || text !== text.trim()) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  const lines = [
    shaped.headers.map((header) => escapeField(header)).join(","),
    ...shaped.rows.map((row) => row.map(escapeField).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
