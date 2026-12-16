const bucket = "enhe-downloads-1303691623";
const sulphur = "cmx35gnp6000lpg01im88c4sh";
const sulphurFolder = "Sulphur-3正式开源/Sulphur-3 正式开源/";

// The old COS paths identify existing links only. Never sign these retired objects.
// Source revisions are pinned to the exact filenames and sizes listed by the publisher.
const assets = [
  {
    toolId: "cmxju1z4l00f0nv018ywsxfpg", asset: "qwen-image", label: "Qwen-Image-2.1 ZIP",
    source: null,
    key: "Skills/Qwen-Image-2.1开源越狱无审查模型，本地部署实测！/Qwen-Image-2.1 正式发布！7B 参数媲美顶级闭源图片模型？本地部署实测！.zip",
  },
  {
    toolId: sulphur, asset: "sulphur-model", label: "Sulphur-3",
    source: "https://huggingface.co/SulphurAI/Sulphur-3/resolve/988224b9913740d60ee54b5a53c7a892467edc76/quantized/s3_w4a8.safetensors",
    key: sulphurFolder + "s3_w4a8.safetensors",
  },
  {
    toolId: sulphur, asset: "sulphur-encoder", label: "Qwen3VL 32B",
    source: "https://huggingface.co/JoaoZaokk/10Eros-Max-beta6-W4A8-ConvRot/resolve/89fb23c2b280f036bd827710228ab302e0b3b31d/text_encoders/qwen3vl_32b_minimax_h3_w4a8_int8down.safetensors",
    key: sulphurFolder + "qwen3vl_32b_minimax_h3_w4a8_int8down.safetensors",
  },
];

export function protectedModelFile(toolId: string, asset: string | null = null) {
  return assets.find(item => item.toolId === toolId && (asset === null || item.asset === asset)) ?? null;
}

function savedQuarkShare(content: string) {
  return content.trim().match(/^(?:夸克网盘下载[：:]\s*)?(https:\/\/pan\.quark\.cn\/s\/[\w-]+(?:\?pwd=[\w-]+)?)$/u)?.[1];
}

export function protectedModelSource(item: typeof assets[number], file: { fileUrl?: string | null; filePath: string }) {
  return item.source ?? savedQuarkShare(file.fileUrl || file.filePath);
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
    const share = item.asset === "qwen-image" && savedQuarkShare(content);
    if (share) {
      result = result.replace(share, downloadUrl(item));
      continue;
    }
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
