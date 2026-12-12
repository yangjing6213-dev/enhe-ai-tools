// The audited offer described consultation but listed account renewals and prepaid codes.
export function isAccountServiceCheckoutPaused(tool: { type: string; slug: string }) {
  return tool.type === "online" && tool.slug === "chatgpt-plus-100";
}
