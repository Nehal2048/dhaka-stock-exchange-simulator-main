import { DomainError } from '../../domain-error';
import { supabase } from '../../config';
import type { AuthenticatedPrincipal } from './account.types';

export function checkAuthProvider(error: { status?: number; name?: string } | null) {
  if (error && (error.status === 0 || error.status === 429 ||
      (error.status ?? 0) >= 500 || error.name === 'AuthRetryableFetchError')) {
    throw new DomainError('unavailable', 'Authentication is temporarily unavailable');
  }
}

export class IdentityOperations {
  async resolve(accessToken: string, requireAccess = true): Promise<AuthenticatedPrincipal | null> {
    const client = supabase();
    const { data, error } = await client.auth.getUser(accessToken);
    checkAuthProvider(error);
    if (error || !data.user) return null;
    const { data: verified, error: claimsError } = await client.auth.getClaims(accessToken);
    checkAuthProvider(claimsError);
    if (claimsError || !verified || verified.claims.sub !== data.user.id) return null;

    const principal = { id: data.user.id, role: 'user', aal: String(verified.claims.aal ?? 'aal1') };
    // Cleanup and password recovery use verified identity without granting application access.
    if (!requireAccess) return principal;

    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('role,suspended,suspended_until')
      .eq('id', principal.id)
      .maybeSingle();
    if (profileError || !profile || typeof profile.suspended !== 'boolean' ||
        !['user', 'admin'].includes(profile.role) ||
        (profile.suspended_until !== null && !Number.isFinite(Date.parse(profile.suspended_until)))) {
      throw new DomainError('unavailable', 'Account access is temporarily unavailable');
    }
    if (profile.suspended || Date.parse(profile.suspended_until ?? '') > Date.now()) {
      throw new DomainError('forbidden', 'Account access is restricted');
    }
    return { ...principal, role: profile.role as string };
  }
}
