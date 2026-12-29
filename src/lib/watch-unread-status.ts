export function watchUnreadStatus(
  setUnread: (value: boolean) => void,
  clearAccess?: () => void,
  scope?: "transactions" | "admin",
  setPendingComments?: (count: number) => void,
) {
  const endpoint = "/api/user/notifications/unread-status" + (scope ? "?scope=" + scope : "");
  let active = true;
  let pending = false;
  // Leave refresh undecided until the server confirms a role or an expired session.
  let refresh: boolean | undefined;
  let timer = 0;

  function checkIfVisible() {
    if (refresh !== false && !pending && !document.hidden && document.hasFocus()) void check();
  }

  async function check() {
    window.clearTimeout(timer);
    pending = true;
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok && response.status !== 401) return;
      const payload = response.ok ? await response.json() : {};
      if (!active) return;
      if (refresh && payload.refresh !== true) clearAccess?.();
      refresh = payload.refresh === true;
      setUnread(payload.hasUnread === true);
      setPendingComments?.(Number.isSafeInteger(payload.pendingComments) && payload.pendingComments > 0 ? payload.pendingComments : 0);
    } catch {
      // Keep the last known badge if the network is temporarily unavailable.
    } finally {
      pending = false;
      if (active && refresh !== false) timer = window.setTimeout(checkIfVisible, 60_000);
    }
  }

  void check();
  window.addEventListener("focus", checkIfVisible);
  document.addEventListener("visibilitychange", checkIfVisible);
  return () => {
    active = false;
    window.clearTimeout(timer);
    window.removeEventListener("focus", checkIfVisible);
    document.removeEventListener("visibilitychange", checkIfVisible);
  };
}
