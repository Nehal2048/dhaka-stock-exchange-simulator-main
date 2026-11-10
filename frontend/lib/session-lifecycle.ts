// Client coordination only; backend authentication and MFA remain authoritative.
const revisionKey = "dse.session.revision";
let sequence = 0;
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
  return true;
}
