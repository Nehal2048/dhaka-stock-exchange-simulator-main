export type LogoutNotice = "pending" | "revoked" | "local" | null;
let notice: LogoutNotice = null;
let generation = 0;
const listeners = new Set<() => void>();
const key = "dse.logout.notice";
function publish(value: LogoutNotice) {
  notice = value;
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* Status is still available in memory. */
  }
  listeners.forEach((notify) => notify());
}
export const getLogoutNotice = () => notice;
export function subscribeLogoutNotice(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
export function restoreLogoutNotice() {
  if (notice) return;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved === "pending" || saved === "revoked" || saved === "local")
      publish(saved === "pending" ? "local" : saved);
  } catch {
    /* No persistent status when storage is unavailable. */
  }
}
export function beginLogout() {
  const current = ++generation;
  publish("pending");
  return current;
}
export function finishLogout(current: number, revoked: boolean) {
  if (current === generation) publish(revoked ? "revoked" : "local");
}
export function clearLogoutNotice() {
  generation++;
  publish(null);
}
