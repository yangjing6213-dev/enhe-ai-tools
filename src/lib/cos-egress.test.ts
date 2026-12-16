import { describe, expect, it } from "vitest";
import { collectDailyAlerts } from "./cos-egress";

describe("download egress monitoring", () => {
  const t = Date.parse("2026-12-16T00:00:00+08:00") / 1000;
  const gb = 1024 ** 3;
  it("resets at Shanghai midnight, accounts for delayed measurements, and ignores repeated samples", () => {
    const points = { Timestamps: [t-300, t, t+300, t+300], Values: [41*gb, 20*gb, 19*gb, 19*gb] };
    expect(collectDailyAlerts(points)).toEqual([{ day: "2026-12-15", gb: 41, threshold: 40 }]);
  });
  it("covers both levels at exact thresholds with stable identifiers", () => {
    const sample = (value: number) => collectDailyAlerts({ Timestamps: [t], Values: [value*gb] });
    expect(sample(40)).toEqual([{ day: "2026-12-16", gb: 40, threshold: 40 }]);
    expect(sample(100).map(x => x.threshold)).toEqual([40, 100]);
  });
  it("rejects missing or malformed metrics rather than reporting a zero", () => {
    expect(() => collectDailyAlerts({ Timestamps: [], Values: [] })).toThrow();
    expect(() => collectDailyAlerts({ Timestamps: [t], Values: [] })).toThrow();
  });
});
