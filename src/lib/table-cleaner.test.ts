import { describe, expect, it } from "vitest";
import {
  cleanTable,
  parseCsvText,
  summarizeTable,
  toCsvText,
} from "./table-cleaner";

describe("cleanTable 格式规范化与去重", () => {
  it("金额转数字、日期统一、多空格压缩、空值转 null、类别合并、整行去重", () => {
    const result = cleanTable(
      [" 日期 ", "类别", "金额", "备注"],
      [
        ["2026/1/2", "Apple", "¥1,234.50", "  hello   world "],
        ["2026.1.2", "apple", "¥1,234.50", "hello world"],
        ["2026-01-03", "ＡＰＰＬＥ", "2,000", ""],
        ["2026-01-04", "Banana", 3000, null],
      ],
      { dedupe: true, normalize: true },
    );

    expect(result.headers).toEqual(["日期", "类别", "金额", "备注"]);
    // 第 2 行清洗后与第 1 行完全相同，被去重删除。
    expect(result.rows).toEqual([
      ["2026-01-02", "Apple", 1234.5, "hello world"],
      ["2026-01-03", "Apple", 2000, null],
      ["2026-01-04", "Banana", 3000, null],
    ]);
    expect(result.report.inputRows).toBe(4);
    expect(result.report.outputRows).toBe(3);
    expect(result.report.duplicatesRemoved).toBe(1);
    expect(result.report.emptyCells).toBe(2);
    expect(result.report.categoryMerges).toEqual([
      { from: "apple", to: "Apple", count: 1 },
      { from: "APPLE", to: "Apple", count: 1 },
    ]);
    // 修正单元格按原表口径：行1 日期/金额/备注，行2 日期/类别/金额，
    // 行3 类别/金额（空转 null 不计入），行4 无修正。
    expect(result.report.cellsFixed).toBe(8);
    expect(result.report.anomalies).toEqual([]);
  });

  it("全角金额、负数金额与「元」后缀", () => {
    const result = cleanTable(
      ["金额"],
      [["￥１，２３４．５０"], ["-¥1,000"], ["100元"], ["0.5"]],
      { dedupe: false, normalize: true },
    );
    expect(result.rows).toEqual([[1234.5], [-1000], [100], [0.5]]);
  });

  it("编号列的前导零不被转成数字", () => {
    const result = cleanTable(
      ["订单编号", "数量"],
      [
        ["00123", "5"],
        ["00124", "6"],
      ],
      { dedupe: true, normalize: true },
    );
    expect(result.rows).toEqual([
      ["00123", 5],
      ["00124", 6],
    ]);
    const summary = summarizeTable(result.headers, result.rows);
    expect(summary.numericStats.map((s) => s.column)).toEqual(["数量"]);

    // 编码列大小写有别义，不做类别合并；「营业时间」不是日期列，不报异常。
    const codes = cleanTable(["商品编码"], [["AB12"], ["ab12"]], {
      dedupe: false,
      normalize: true,
    });
    expect(codes.rows).toEqual([["AB12"], ["ab12"]]);
    expect(codes.report.categoryMerges).toEqual([]);
    const hours = cleanTable(["营业时间"], [["9:00-18:00"], ["10:00-22:00"]], {
      dedupe: false,
      normalize: true,
    });
    expect(hours.report.anomalies).toEqual([]);
  });

  it("dedupe=false 保留重复行；normalize=false 不改格式但仍去重", () => {
    const rows: (string | number)[][] = [
      [" A ", "¥100"],
      ["A", 100],
      [" A ", "¥100"],
    ];
    const kept = cleanTable(["名称", "金额"], rows, { dedupe: false, normalize: true });
    expect(kept.rows).toEqual([
      ["A", 100],
      ["A", 100],
      ["A", 100],
    ]);
    expect(kept.report.duplicatesRemoved).toBe(0);

    const raw = cleanTable(["名称", "金额"], rows, { dedupe: true, normalize: false });
    expect(raw.rows).toEqual([
      [" A ", "¥100"],
      ["A", 100],
    ]);
    expect(raw.report.duplicatesRemoved).toBe(1);
    expect(raw.report.cellsFixed).toBe(0);
    expect(raw.report.categoryMerges).toEqual([]);
  });

  it("同义类别合并按出现次数累计", () => {
    const result = cleanTable(
      ["类别"],
      [["Apple"], ["apple"], ["APPLE"], ["apple"], ["Banana"]],
      { dedupe: false, normalize: true },
    );
    expect(result.rows).toEqual([["Apple"], ["Apple"], ["Apple"], ["Apple"], ["Banana"]]);
    expect(result.report.categoryMerges).toEqual([
      { from: "apple", to: "Apple", count: 2 },
      { from: "APPLE", to: "Apple", count: 1 },
    ]);
  });
});

describe("cleanTable 异常检测", () => {
  it("数值列非数值文本、日期列无法解析、异常大额，行号含表头", () => {
    const result = cleanTable(
      ["日期", "金额"],
      [
        ["2026-01-01", 100],
        ["2026-01-02", 110],
        ["不是日期", 90],
        ["2026-01-04", "待定"],
        ["2026-01-05", 105],
        ["2026-01-06", 100000],
      ],
      { dedupe: true, normalize: true },
    );

    expect(result.report.anomalies).toHaveLength(3);
    expect(result.report.anomalies[0]).toMatchObject({
      row: 4,
      column: "日期",
      value: "不是日期",
    });
    expect(result.report.anomalies[0].reason).toContain("无法解析为日期");
    expect(result.report.anomalies[1]).toMatchObject({ row: 5, column: "金额", value: "待定" });
    expect(result.report.anomalies[1].reason).toContain("非数值文本");
    // 金额中位数 105，100000 超过 10 倍阈值 1050。
    expect(result.report.anomalies[2]).toMatchObject({ row: 7, column: "金额", value: "100000" });
    expect(result.report.anomalies[2].reason).toContain("中位数 105");
    // 异常值保留原样，不擅自删除或改写。
    expect(result.rows[2][0]).toBe("不是日期");
    expect(result.rows[3][1]).toBe("待定");
  });

  it("不存在的日历日期（2 月 30 日）判为异常", () => {
    const result = cleanTable(["日期"], [["2026-01-01"], ["2026/2/30"]], {
      dedupe: true,
      normalize: true,
    });
    expect(result.rows).toEqual([["2026-01-01"], ["2026/2/30"]]);
    expect(result.report.anomalies).toHaveLength(1);
    expect(result.report.anomalies[0]).toMatchObject({ row: 3, column: "日期", value: "2026/2/30" });
  });

  it("样本不足 5 个时不判异常大额", () => {
    const result = cleanTable(["金额"], [[100], [100], [100000]], {
      dedupe: false,
      normalize: true,
    });
    expect(result.report.anomalies).toEqual([]);
  });
});

describe("summarizeTable 经营摘要", () => {
  const headers = ["日期", "类别", "金额", "数量"];
  const rows: (string | number | null)[][] = [
    ["2026-01-01", "Apple", 100, 2],
    ["2026-01-01", "Banana", 50, 1],
    ["2026-01-02", "Apple", 200, 3],
    ["2026-01-03", "Banana", 30, 1],
  ];

  it("数值统计、分类 Top、按日趋势数字可追溯", () => {
    const summary = summarizeTable(headers, rows);
    expect(summary.numericStats).toEqual([
      { column: "金额", count: 4, sum: 380, avg: 95, min: 30, max: 200 },
      { column: "数量", count: 4, sum: 7, avg: 1.75, min: 1, max: 3 },
    ]);
    expect(summary.topCategory).toEqual({
      column: "类别",
      items: [
        { name: "Apple", count: 2 },
        { name: "Banana", count: 2 },
      ],
    });
    expect(summary.trend).toEqual({
      column: "金额",
      points: [
        { label: "2026-01-01", value: 150 },
        { label: "2026-01-02", value: 200 },
        { label: "2026-01-03", value: 30 },
      ],
    });
  });

  it("insights 为 3~5 条中文解读且标注来源列名", () => {
    const summary = summarizeTable(headers, rows);
    expect(summary.insights.length).toBeGreaterThanOrEqual(3);
    expect(summary.insights.length).toBeLessThanOrEqual(5);
    expect(summary.insights[0]).toContain("「金额」合计 380");
    expect(summary.insights[0]).toContain("平均 95");
    expect(summary.insights[1]).toContain("「类别」中「Apple」出现最多，共 2 次");
    expect(summary.insights[1]).toContain("50.0%");
    expect(summary.insights[2]).toContain("最高为 2026-01-02 的 200");
    for (const insight of summary.insights) {
      expect(insight).toContain("「");
    }
  });

  it("未清洗的金额串/日期串也能直接汇总", () => {
    const summary = summarizeTable(
      ["日期", "金额"],
      [
        ["2026/1/2", "¥100"],
        ["2026.1.2", "¥50"],
      ],
    );
    expect(summary.numericStats).toEqual([
      { column: "金额", count: 2, sum: 150, avg: 75, min: 50, max: 100 },
    ]);
    expect(summary.trend).toEqual({
      column: "金额",
      points: [{ label: "2026-01-02", value: 150 }],
    });
  });

  it("空表不崩溃，insights 仍有 3 条", () => {
    const summary = summarizeTable([], []);
    expect(summary.numericStats).toEqual([]);
    expect(summary.topCategory).toBeNull();
    expect(summary.trend).toBeNull();
    expect(summary.insights.length).toBeGreaterThanOrEqual(3);
    expect(summary.insights.length).toBeLessThanOrEqual(5);
  });
});

describe("CSV 解析与生成", () => {
  it("parseCsvText 支持 BOM、引号逗号、引号换行与双引号转义", () => {
    const parsed = parseCsvText(
      "\uFEFF日期,备注,金额\r\n" +
        '2026-01-01,"你好,世界",100\r\n' +
        '2026-01-02,"第一行\n第二行","他说""好"""\r\n',
    );
    expect(parsed.headers).toEqual(["日期", "备注", "金额"]);
    expect(parsed.rows).toEqual([
      ["2026-01-01", "你好,世界", "100"],
      ["2026-01-02", "第一行\n第二行", '他说"好"'],
    ]);
  });

  it("parseCsvText 处理空文本、仅表头、空行、短行与长行", () => {
    expect(parseCsvText("")).toEqual({ headers: [], rows: [] });
    expect(parseCsvText("\uFEFF")).toEqual({ headers: [], rows: [] });
    expect(parseCsvText("a,b\n")).toEqual({ headers: ["a", "b"], rows: [] });
    expect(parseCsvText("a,b\n\n1,2\n\n")).toEqual({
      headers: ["a", "b"],
      rows: [["1", "2"]],
    });
    expect(parseCsvText("a,b,c\n1,2\n")).toEqual({
      headers: ["a", "b", "c"],
      rows: [["1", "2", null]],
    });
    expect(parseCsvText("a\n1,2\n")).toEqual({
      headers: ["a", "列2"],
      rows: [["1", "2"]],
    });
  });

  it("toCsvText 带 BOM 并正确转义，CSV 往返不丢数据", () => {
    const headers = ["名称", "备注", "金额"];
    const rows: (string | number | null)[][] = [
      ["Apple", "你好,世界", 1234.5],
      ["Banana", '他说"好"\n第二行', null],
    ];
    const csv = toCsvText(headers, rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\r\n");
    expect(csv).toContain('"你好,世界"');
    expect(csv).toContain('"他说""好""\n第二行"');

    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(headers);
    expect(parsed.rows).toEqual([
      ["Apple", "你好,世界", "1234.5"],
      ["Banana", '他说"好"\n第二行', ""],
    ]);
    // 往返后再清洗，金额恢复为数字、空字段恢复为 null。
    const cleaned = cleanTable(parsed.headers, parsed.rows, { dedupe: true, normalize: true });
    expect(cleaned.rows).toEqual([
      ["Apple", "你好,世界", 1234.5],
      ["Banana", '他说"好" 第二行', null],
    ]);
  });

  it("单列空值往返不丢失", () => {
    const csv = toCsvText(["备注"], [[null], ["x"]]);
    expect(parseCsvText(csv)).toEqual({ headers: ["备注"], rows: [[""], ["x"]] });
  });
});
