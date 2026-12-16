import { describe, expect, it } from "vitest";
import { collectDailyAlerts, cosEgressSnapshot } from "./cos-egress";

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

describe("download egress snapshot", () => {
  const midnight = Date.parse("2026-12-02T00:00:00+08:00") / 1000;
  const now = (midnight + 610) * 1000;
  const hours = Array.from({ length: 24 }, (_, i) => midnight - (24 - i) * 3600);
  const daily = { Timestamps: [midnight - 300, midnight, midnight + 300], Values: [90, 2, 3] };
  const monthly = { Timestamps: hours, Values: hours.map(() => 1) };

  it("combines yesterday's hourly samples with today's five-minute data without double counting", () => {
    expect(cosEgressSnapshot(now, daily, {
      Timestamps: [midnight - 25 * 3600, ...hours, hours[0], midnight],
      Values: [55, ...monthly.Values, 1, 120],
    })).toEqual({
      day: "2026-12-02", updatedAt: new Date(now).toISOString(), todayBytes: 5, monthBytes: 29,
    });
  });
  it("does not count a missing or malformed month as zero, or let it hide today's measurements", () => {
    const incomplete = { Timestamps: hours.slice(1), Values: monthly.Values.slice(1) };
    for (const history of [null, incomplete, { Timestamps: hours, Values: [] }]) {
      expect(cosEgressSnapshot(now, daily, history)).toMatchObject({ todayBytes: 5, monthBytes: null });
    }
  });
  it("accepts explicit zeroes and starts a new month at Shanghai midnight", () => {
    const first = midnight - 86400;
    const zeros = { Timestamps: [first - 300, first, first + 300], Values: [18, 0, 0] };
    expect(cosEgressSnapshot(now - 86400_000, zeros, null)).toMatchObject({
      day: "2026-12-01", todayBytes: 0, monthBytes: 0,
    });
  });
  it("marks absent, gapped and stale daily samples unavailable instead of claiming a total", () => {
    for (const data of [
      { Timestamps: [midnight - 300], Values: [100] },
      { Timestamps: [midnight, midnight + 600], Values: [2, 3] },
    ]) {
      expect(cosEgressSnapshot(now, data, monthly)).toMatchObject({ todayBytes: null, monthBytes: null });
    }
    expect(cosEgressSnapshot(now + 3 * 3600_000, daily, monthly)).toMatchObject({ todayBytes: null, monthBytes: null });
  });
});
