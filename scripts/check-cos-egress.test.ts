import { afterEach, expect, it, vi } from "vitest";
import { join } from "node:path";
import { rename, writeFile } from "node:fs/promises";
import { prisma } from "../src/lib/db";

vi.mock("node:fs/promises", () => ({ mkdir: vi.fn(), rename: vi.fn(), writeFile: vi.fn(), unlink: vi.fn() }));
vi.mock("../src/lib/db", () => ({
  prisma: {
    user: { findFirst: vi.fn(async () => ({ id: "owner" })) },
    notification: { createMany: vi.fn() },
    $disconnect: vi.fn(),
  },
}));

const originalExitCode = process.exitCode;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  process.exitCode = originalExitCode;
});

it("sends alerts and atomically stores today's snapshot even if the monthly request fails", async () => {
  const now = Date.parse("2026-12-16T00:06:00+08:00");
  vi.spyOn(Date, "now").mockReturnValue(now);
  vi.stubEnv("ENHE_COS_ALERT_OWNER_ID", "owner");
  vi.stubEnv("TENCENT_COS_SECRET_ID", "test");
  vi.stubEnv("TENCENT_COS_SECRET_KEY", "test");
  vi.stubGlobal("process", { ...process, argv: ["node", "monitor", "--notify"] });
  const requests: { Period: number; StartTime: string; EndTime: string }[] = [];
  vi.stubGlobal("fetch", async (_: string, options: RequestInit) => {
    const request = JSON.parse(String(options.body));
    requests.push(request);
    if (request.Period === 3600) throw new Error("monitor unavailable");
    return Response.json({
      Response: { DataPoints: [{ ...request.Instances[0], Timestamps: [now / 1000 - 360], Values: [41 * 1024 ** 3] }] },
    });
  });
  await import("./check-cos-egress");
  await vi.waitFor(() => expect(prisma.$disconnect).toHaveBeenCalled());
  expect(prisma.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
    data: [expect.objectContaining({ id: "cos-egress-2026-12-16-40" })],
  }));
  expect(requests.map(r => r.Period)).toEqual([300, 3600]);
  expect(Date.parse(requests[1].StartTime)).toBe(Date.parse("2026-12-01T00:00:00+08:00"));
  expect(Date.parse(requests[1].EndTime)).toBe(Date.parse("2026-12-16T00:00:00+08:00"));
  const [tmp, contents] = vi.mocked(writeFile).mock.calls[0];
  const target = join(process.cwd(), "runtime", "cos-egress.json");
  expect(tmp).not.toBe(target);
  expect(rename).toHaveBeenCalledWith(tmp, target);
  expect(JSON.parse(String(contents))).toMatchObject({ todayBytes: 41 * 1024 ** 3, monthBytes: null });
});
