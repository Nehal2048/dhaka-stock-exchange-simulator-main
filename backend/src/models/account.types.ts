export interface AuthenticatedPrincipal {
  id: string;
  role: string;
  aal: string;
}
export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  firstName: string;
  lastName: string;
  location: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  lastSignInAt: string | null;
  aal: string;
  updatedAt: string | null;
}
export function sessionTokens(
  session: { access_token: string; refresh_token: string } | null,
) {
  return {
    accessToken: session?.access_token ?? null,
    refreshToken: session?.refresh_token ?? null,
  };
}
