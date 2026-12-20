// This cookie mirrors an existing backend access token for navigation only.
export const guestSessionCookie = "dse.guest-session";
export const privateResponseHeaders = { "Cache-Control": "private, no-store" };

export async function verifyGuestSession(accessToken: string): Promise<number> {
  if (!accessToken || accessToken.length > 3500 || !/^[A-Za-z0-9._-]+$/.test(accessToken)) return 401;
  const api = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
  try {
    const response = await fetch(api.replace(/\/$/, "") + "/auth/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    return response.status;
  } catch {
    return 503;
  }
}
