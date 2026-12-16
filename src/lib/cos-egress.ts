export function shanghaiDay(timeMs: number) {
  return new Date(timeMs + 8 * 3600_000).toISOString().slice(0, 10);
}

export function collectDailyAlerts(points: { Timestamps: number[]; Values: number[] }) {
  if (!points.Timestamps.length || points.Timestamps.length !== points.Values.length) {
    throw new Error("Missing COS metrics");
  }
  const daily = new Map<string, number>();
  const samples = new Map<number, number>();
  points.Timestamps.forEach((t, i) => {
    if (!Number.isSafeInteger(t) || !Number.isFinite(points.Values[i]) || points.Values[i] < 0) {
      throw new Error("Invalid COS metric");
    }
    samples.set(t, points.Values[i]);
  });
  for (const [time, bytes] of samples) {
    const day = shanghaiDay(time * 1000);
    daily.set(day, (daily.get(day) ?? 0) + bytes);
  }
  return Array.from(daily).flatMap(([day, bytes]) => {
    const gb = bytes / 1024 ** 3;
    return [40, 100].filter(threshold => gb >= threshold).map(threshold => ({ day, gb, threshold }));
  });
}
