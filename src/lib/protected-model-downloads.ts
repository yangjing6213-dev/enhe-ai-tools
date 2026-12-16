const bucket = "enhe-downloads-1303691623";
const sulphur = "cmx35gnp6000lpg01im88c4sh";
const sulphurFolder = "Sulphur-3正式开源/Sulphur-3 正式开源/";

// A listing's first entry is its primary file. Never sign an object path supplied by a client.
const assets = [
  {
    toolId: "cmxju1z4l00f0nv018ywsxfpg", asset: "qwen-image", label: "Qwen-Image-2.1 ZIP",
    key: "Skills/Qwen-Image-2.1开源越狱无审查模型，本地部署实测！/Qwen-Image-2.1 正式发布！7B 参数媲美顶级闭源图片模型？本地部署实测！.zip",
  },
  {
    toolId: sulphur, asset: "sulphur-model", label: "Sulphur-3",
    key: sulphurFolder + "s3_w4a8.safetensors",
  },
  {
    toolId: sulphur, asset: "sulphur-encoder", label: "Qwen3VL 32B",
    key: sulphurFolder + "qwen3vl_32b_minimax_h3_w4a8_int8down.safetensors",
  },
];

export function protectedModelFile(toolId: string, asset: string | null = null) {
  const match = assets.find(item => item.toolId === toolId && (asset === null || item.asset === asset));
  return match ? { filePath: `cos://${bucket}/${match.key}`, fileUrl: null, forceAttachment: true } : null;
}

function downloadUrl(item: typeof assets[number]) {
  return `https://www.enhe-tech.com.cn/api/tools/${item.toolId}/download?asset=${item.asset}`;
}

// Keep the original content intact, including unrelated downloads in the same post.
export function replaceProtectedModelLinks(text: string) {
  if (!text.includes(bucket) && !text.includes("download.enhe-tech.com.cn")) return text;
  return text.replace(/https?:\/\/[^\s<>"'\])，。；：！？、）】》]+/gi, raw => {
    try {
      const url = new URL(raw);
      if (url.hostname !== "download.enhe-tech.com.cn" && url.hostname !== `${bucket}.cos.ap-shanghai.myqcloud.com`) return raw;
      const key = decodeURIComponent(url.pathname.slice(1));
      const item = assets.find(entry => entry.key === key);
      return item ? downloadUrl(item) : raw;
    } catch {
      return raw;
    }
  });
}

export function getProtectedModelDeliveryContent(toolId: string, content: string, locale = "zh") {
  let result = replaceProtectedModelLinks(content);
  for (const item of assets) {
    if (item.toolId !== toolId || result.includes(downloadUrl(item))) continue;
    result += `\n${locale === "en" ? "ENHE download" : "ENHE 下载"} (${item.label})\n${downloadUrl(item)}`;
  }
  return result;
}

export function isExternalModelRequest(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const referrer = request.headers.get("referer");
  if (!referrer) return false;
  try {
    const origin = new URL(referrer).origin;
    return origin !== "https://www.enhe-tech.com.cn" && origin !== "https://enhe-tech.com.cn" &&
      origin !== new URL(request.url).origin;
  } catch {
    return true;
  }
}
