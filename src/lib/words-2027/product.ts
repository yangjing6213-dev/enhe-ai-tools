export const wordsSlug = "newyear-card";
export const wordsPath = "/online-tools/newyear-card";
export const wordsPrice = 1;
export const wordsSpecName = "单次生成分享链接";
export const legacyBuyoutPrice = 9.9;

// Both products use the original tool ID. The immutable checkout snapshot,
// not today's active price, identifies previously sold lifetime access.
export function isLegacyWordsBuyout(order: { amount: { toString(): string }; toolPriceSpecName?: string | null }) {
  return Number(order.amount) === legacyBuyoutPrice && (!order.toolPriceSpecName || order.toolPriceSpecName.includes("买断"));
}

export function wordsOrderPath(orderId: string) {
  return `${wordsPath}?orderId=${encodeURIComponent(orderId)}`;
}

export function wordsUsageId(orderId: string) {
  return `${wordsSlug}:${orderId}`;
}
