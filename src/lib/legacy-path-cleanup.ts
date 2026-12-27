const sectionSuffixPattern =
  /^(\/en)?\/(ai-news|software|account-services|skill-learning|ai-models|ai-skills|ai-workflows|ai-topics|tutorials|forum|pricing|membership|online-tools|product-demos|comfyui-workflows|build-your-own-x)-\d+\/?$/;
const uploadSuffixPattern = /^(\/api\/uploads\/.+\.(?:svg|png|jpe?g|webp|gif|mp4))-\d+$/i;
// Random single-segment junk (e.g. /Kzq7, /PmMPD4QWd9b5yh6Q==): mixed case + digit, no hyphen.
const randomJunkPattern = /^\/([A-Za-z0-9+/]{4,}={0,2})$/;

export type LegacyPathResolution =
  | { type: "redirect"; destination: string }
  | { type: "gone" }
  | null;

/** Resolve GSC-reported legacy 404 patterns before routing. */
export function resolveLegacyPath(pathname: string): LegacyPathResolution {
  const upload = uploadSuffixPattern.exec(pathname);
  if (upload) return { type: "redirect", destination: upload[1] };

  const section = sectionSuffixPattern.exec(pathname);
  if (section) return { type: "redirect", destination: `${section[1] ?? ""}/${section[2]}` };

  const junk = randomJunkPattern.exec(pathname);
  if (junk) {
    const segment = junk[1];
    const hasUpper = /[A-Z]/.test(segment);
    const hasLower = /[a-z]/.test(segment);
    const hasDigit = /\d/.test(segment);
    if (hasUpper && hasLower && hasDigit) return { type: "gone" };
  }
  return null;
}

/** Strip trailing numeric duplicate suffixes (-0, -2, -6...) from a slug. */
export function stripNumericSlugSuffix(slug: string): string {
  let stripped = slug;
  while (/-\d+$/.test(stripped)) {
    const next = stripped.replace(/-\d+$/, "");
    if (!next) break;
    stripped = next;
  }
  return stripped;
}
