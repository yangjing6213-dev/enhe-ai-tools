export function shanghaiDay(timeMs: number) {
  return new Date(timeMs + 8 * 3600_000).toISOString().slice(0, 10);
}

export type CosTrafficPoints = { Timestamps: number[]; Values: number[] };
export type CosEgressSnapshot = {
  updatedAt: string;
  day: string;
  todayBytes: number | null;
  monthBytes: number | null;
};

function uniqueSamples(points: CosTrafficPoints) {
  if (!points.Timestamps.length || points.Timestamps.length !== points.Values.length) {
    throw new Error("Missing COS metrics");
  }
  const samples = new Map<number, number>();
  points.Timestamps.forEach((t, i) => {
    if (!Number.isSafeInteger(t) || !Number.isFinite(points.Values[i]) || points.Values[i] < 0) {
      throw new Error("Invalid COS metric");
    }
    samples.set(t, points.Values[i]);
  });
  return samples;
}

export function collectDailyAlerts(points: CosTrafficPoints) {
  const daily = new Map<string, number>();
  for (const [time, bytes] of uniqueSamples(points)) {
    const day = shanghaiDay(time * 1000);
    daily.set(day, (daily.get(day) ?? 0) + bytes);
  }
  return Array.from(daily).flatMap(([day, bytes]) => {
    const gb = bytes / 1024 ** 3;
    return [40, 100].filter(threshold => gb >= threshold).map(threshold => ({ day, gb, threshold }));
  });
}

function rangeBytes(points: CosTrafficPoints | null, start: number, end: number, period: number) {
  if (start === end) return 0;
  if (!points) return null;
  const samples = uniqueSamples(points);
  let total = 0;
  for (let t = start; t < end; t += period) {
    const bytes = samples.get(t);
    if (bytes === undefined) return null;
    total += bytes;
  }
  return total;
}

export function cosEgressSnapshot(now: number, daily: CosTrafficPoints, history: CosTrafficPoints | null): CosEgressSnapshot {
  const day = shanghaiDay(now);
  const midnight = Date.parse(day + "T00:00:00+08:00") / 1000;
  const first = Date.parse(day.slice(0, 7) + "-01T00:00:00+08:00") / 1000;
  // The monitor can lag. Require contiguous samples through the latest reported point.
  const latest = Math.max(...daily.Timestamps.filter(t => t >= midnight && t <= now / 1000));
  const todayBytes = now / 1000 - latest <= 7200 ? rangeBytes(daily, midnight, latest + 1, 300) : null;
  let monthBytes = null;
  if (todayBytes !== null) {
    try {
      const prior = rangeBytes(history, first, midnight, 3600);
      if (prior !== null) monthBytes = prior + todayBytes;
    } catch {
      // An invalid monthly response must not obscure a valid daily reading.
    }
  }
  return { updatedAt: new Date(now).toISOString(), day, todayBytes, monthBytes };
}
