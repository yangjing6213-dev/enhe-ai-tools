export const forumImageMaxBytes = 8 * 1024 * 1024;
export const forumPostImageMaxBytes = 10 * 1024 * 1024;
export const forumVideoMaxBytes = 100 * 1024 * 1024;
export const forumAttachmentLifetimeMs = 24 * 60 * 60 * 1000;
export const forumMediaUploadWindowMs = 10 * 60 * 1000;
export const forumMediaUploadMax = 40;
export const forumMediaPendingMax = 50;
export type ForumMediaSurface = "post" | "reply";

export function getForumImageMaxCount(surface: ForumMediaSurface) {
  return surface === "post" ? 20 : 4;
}

export function getForumImageMaxBytes(surface: ForumMediaSurface) {
  return surface === "post" ? forumPostImageMaxBytes : forumImageMaxBytes;
}
