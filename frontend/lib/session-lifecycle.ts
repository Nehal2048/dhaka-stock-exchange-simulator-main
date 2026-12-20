// Client coordination only; backend authentication and MFA remain authoritative.
const revisionKey = "dse.session.revision";
let sequence = 0;
let guestSessionQueue: Promise<void> = Promise.resolve();

export function queueGuestSession(accessToken: string | null) {
  if (typeof window === "undefined") return Promise.resolve();
  async function update() {
    if (localStorage.getItem("dse.accessToken") !== accessToken) return;
    await fetch("/api/guest-session", {
      method: accessToken ? "PUT" : "DELETE",
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
  }
  guestSessionQueue = guestSessionQueue.then(async () => {
    if (window.navigator.locks) await window.navigator.locks.request("dse-guest-session", update);
    else await update();
  }).catch(() => {
    // Existing client session checks still work when the navigation mirror is unavailable.
  });
  return guestSessionQueue;
}

export function waitForGuestSession() {
  return guestSessionQueue;
}
export type SessionTicket = {
  revision: string | null;
  authenticated: boolean;
};
export function captureSession(): SessionTicket {
  return {
    revision: localStorage.getItem(revisionKey),
    authenticated: !!localStorage.getItem("dse.accessToken"),
  };
}
export function invalidateSession() {
  localStorage.setItem(
    revisionKey,
    `${Date.now()}:${++sequence}:${Math.random()}`,
  );
}
export function beginSessionChange(): SessionTicket {
  invalidateSession();
  return captureSession();
}
export function sessionIsCurrent(ticket: SessionTicket): boolean {
  return (
    localStorage.getItem(revisionKey) === ticket.revision &&
    (!ticket.authenticated || !!localStorage.getItem("dse.accessToken"))
  );
}
export function acceptSession(
  ticket: SessionTicket,
  data: {
    accessToken: string;
    refreshToken: string | null;
  },
  advanceRevision = true,
): boolean {
  if (!sessionIsCurrent(ticket)) return false;
  if (!data.accessToken || (data.refreshToken !== null && !data.refreshToken))
    throw new Error("Invalid session response");
  if (advanceRevision) invalidateSession();
  localStorage.setItem("dse.accessToken", data.accessToken);
  if (data.refreshToken)
    localStorage.setItem("dse.refreshToken", data.refreshToken);
  else localStorage.removeItem("dse.refreshToken");
  void queueGuestSession(data.accessToken);
  return true;
}
