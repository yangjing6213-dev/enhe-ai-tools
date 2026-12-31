import { normalizeImageSrc } from "@/lib/media";

const toolImageKeyPattern = /^(?:tool-(?:cover|product)|product-demo-cover)-[^/]+\/.+\.(?:avif|gif|jpe?g|png|webp)$/i;

export function isToolImageSource(value?: string | null) {
  const source = value?.trim();
  if (!source) return false;

  if (source.startsWith("cos://")) {
    const slashIndex = source.indexOf("/", "cos://".length);
    return slashIndex >= 0 && isToolImageKey(source.slice(slashIndex + 1));
  }

  try {
    const url = new URL(source);
    const isCosHost = /\.cos\.[^.]+\.(?:myqcloud\.com|tencentcos\.cn)$/i.test(url.hostname);
    return isCosHost && isToolImageKey(decodeURIComponent(url.pathname).replace(/^\/+/, ""));
  } catch {
    return false;
  }
}

// Built-in covers for first-party online tools whose DB coverImage may be empty.
const builtinToolCovers: Record<string, string> = {
  "newyear-card": "/api/product-covers/newyear-card?v=letter-1",
  "table-cleaner": "/api/product-covers/table-cleaner",
};

export function resolveBuiltinToolCover(slug?: string | null) {
  if (!slug) return null;
  return builtinToolCovers[slug] ?? null;
}

export function resolveToolImageSrc(value?: string | null) {
  const source = value?.trim();
  if (!source) return null;
  if (isToolImageSource(source)) {
    return `/api/tool-images?src=${encodeURIComponent(source)}`;
  }
  return normalizeImageSrc(source);
}

export function resolvePublicToolImageSrc(
  toolId: string,
  value?: string | null,
  revision?: Date | string,
) {
  const source = value?.trim();
  if (!source) return null;
  if (isToolImageSource(source)) {
    const revisionDate = revision instanceof Date ? revision : revision ? new Date(revision) : null;
    const revisionValue = revisionDate && !Number.isNaN(revisionDate.getTime())
      ? `&v=${revisionDate.getTime().toString(36)}`
      : "";
    return `/api/tool-images?id=${encodeURIComponent(toolId)}${revisionValue}`;
  }
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(source)) return null;

  const normalized = normalizeImageSrc(source);
  if (
    !normalized ||
    normalized.startsWith("//") ||
    normalized.includes("\\")
  ) {
    return null;
  }

  const localOrigin = "https://public-media.invalid";
  const localUrl = new URL(normalized, localOrigin);
  if (
    localUrl.origin !== localOrigin ||
    (!localUrl.pathname.startsWith("/images/") &&
      !localUrl.pathname.startsWith("/api/uploads/"))
  ) {
    return null;
  }

  return `${localUrl.pathname}${localUrl.search}`;
}

function isToolImageKey(key: string) {
  return (
    toolImageKeyPattern.test(key) &&
    key.split("/").every((part) => part && part !== "." && part !== "..")
  );
}
