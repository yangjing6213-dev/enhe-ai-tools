// ENHE production only. At most two GetMonitorData reads every 10 minutes using server credentials.
// Daily failure: exit nonzero. Monthly failure: keep alerts and the daily reading, retry next run.
import { createHash, createHmac } from "node:crypto";
import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "../src/lib/db";
import { collectDailyAlerts, cosEgressSnapshot, shanghaiDay, type CosTrafficPoints } from "../src/lib/cos-egress";

const bucket = "enhe-downloads-1303691623";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const hmac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();

async function readTraffic(start: string, end: string, period: 300 | 3600): Promise<CosTrafficPoints> {
  const { TENCENT_COS_SECRET_ID: id, TENCENT_COS_SECRET_KEY: key } = process.env;
  if (!id || !key) throw new Error("Missing credentials");
  const now = Date.now();
  const payload = JSON.stringify({
    Namespace: "QCE/COS", MetricName: "InternetTraffic", Period: period,
    Instances: [{ Dimensions: [{ Name: "bucket", Value: bucket }] }],
    StartTime: start + "T00:00:00+08:00", EndTime: end,
  });
  const host = "monitor.tencentcloudapi.com";
  const timestamp = Math.floor(now / 1000).toString();
  const date = new Date(now).toISOString().slice(0, 10);
  const scope = date + "/monitor/tc3_request";
  const type = "application/json; charset=utf-8";
  const canonical = ["POST", "/", "", "content-type:" + type + "\nhost:" + host + "\n", "content-type;host", digest(payload)].join("\n");
  const signingKey = hmac(hmac(hmac("TC3" + key, date), "monitor"), "tc3_request");
  const signature = hmac(signingKey, ["TC3-HMAC-SHA256", timestamp, scope, digest(canonical)].join("\n")).toString("hex");
  const response = await fetch("https://" + host, {
    method: "POST", body: payload, redirect: "error", signal: AbortSignal.timeout(8000),
    headers: {
      "Content-Type": type, "X-TC-Region": "ap-guangzhou", "X-TC-Timestamp": timestamp,
      "X-TC-Action": "GetMonitorData", "X-TC-Version": "2018-07-24",
      Authorization: "TC3-HMAC-SHA256 Credential=" + id + "/" + scope + ", SignedHeaders=content-type;host, Signature=" + signature,
    },
  });
  const data = (await response.json()).Response;
  if (!response.ok || data?.Error || data?.DataPoints?.length !== 1 ||
      !data.DataPoints[0].Dimensions?.some((d: { Name: string; Value: string }) => d.Name === "bucket" && d.Value === bucket)) {
    throw new Error("Unexpected COS response");
  }
  return data.DataPoints[0];
}

async function main() {
  const now = Date.now();
  // Include yesterday during the first two hours to capture late points around midnight.
  const daily = await readTraffic(shanghaiDay(now - 2 * 3600_000), new Date(now).toISOString(), 300);
  const alerts = collectDailyAlerts(daily);
  if (process.argv.includes("--notify")) {
    const id = process.env.ENHE_COS_ALERT_OWNER_ID;
    if (!id || !await prisma.user.findFirst({ where: { id, role: "admin", status: "active" }, select: { id: true } })) {
      throw new Error("No active owner");
    }
    if (alerts.length) {
      await prisma.notification.createMany({
        skipDuplicates: true,
        data: alerts.map(({ day, threshold, gb }) => ({
          id: "cos-egress-" + day + "-" + threshold,
          userId: id, type: "cos_egress",
          title: `下载桶当日外网下行已达到 ${threshold} GB`,
          content: `${day}（北京时间）腾讯云监控累计 ${gb.toFixed(2)} GB。请在费用中心核对账单。下载服务保持开放。`,
        })),
      });
    }
  }
  const day = shanghaiDay(now);
  const first = day.slice(0, 7) + "-01";
  const history = first === day ? null : await readTraffic(first, day + "T00:00:00+08:00", 3600).catch(() => null);
  const snapshot = cosEgressSnapshot(now, daily, history);
  const directory = join(process.cwd(), "runtime");
  const target = join(directory, "cos-egress.json");
  const temporary = target + "." + process.pid + "." + now + ".tmp";
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, JSON.stringify(snapshot), { flag: "wx", mode: 0o600 });
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
  if (snapshot.monthBytes === null) console.warn("Incomplete COS metrics for current month.");
  console.log("COS egress checked", snapshot.updatedAt, "thresholds:", alerts.map(x => x.threshold));
}

main().catch(() => {
  console.error("ENHE COS monitor unavailable. Check monitor permissions, metrics, runtime directory and owner configuration.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
