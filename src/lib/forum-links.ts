// Access is checked at the product endpoint, including purchases made before VIP.
export function isProtectedModelLink(href: string) {
  return /^https:\/\/www\.enhe-tech\.com\.cn\/api\/tools\/[a-z0-9]+\/download\?asset=[a-z0-9-]+$/u.test(href);
}

// New links store an explicit choice. Only infer the intent of older VIP posts.
export function isLegacyForumDownload(href: string, label = "") {
  if (/下载|\bdownload\b/iu.test(label)) return true;
  let url: URL;
  try { url = new URL(href, "https://forum.invalid"); }
  catch { return false; }
  if (/(^|\.)(pan\.baidu\.com|pan\.quark\.(cn|com)|cloudeop\.com|aliyundrive\.com|alipan\.com|123pan\.com)$/iu.test(url.hostname)) return true;
  return /\/(?:downloads?|api\/forum\/media|releases\/download|resolve)(?:\/|$)/iu.test(url.pathname)
    || /\.(?:zip|rar|7z|tar|gz|exe|msi|dmg|apk|safetensors|gguf|ckpt|pt|onnx|bin)$/iu.test(url.pathname)
    || url.searchParams.has("download");
}

export function hasVipDownloadLink(content: string) {
  return /\]\(vip:(?:https?:\/\/|\/)[^)\s]+\)/iu.test(content);
}
