import { ServiceUnavailableException } from '@nestjs/common';
import { supabase } from '../../config';
import type { AuthenticatedPrincipal } from './account.types';
// Principal verification deliberately never loads profile fields or touches Storage.
export class IdentityOperations {
  async resolve(accessToken: string): Promise<AuthenticatedPrincipal | null> {
    const client = supabase();
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) return null;
    const { data: verified, error: claimsError } =
      await client.auth.getClaims(accessToken);
    if (claimsError || !verified || verified.claims.sub !== data.user.id)
      return null;
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle();
    if (profileError)
      throw new ServiceUnavailableException('Profile unavailable');
    return {
      id: data.user.id,
      role: profile?.role === 'admin' ? 'admin' : 'user',
      aal: String(verified.claims.aal ?? 'aal1'),
    };
  }
}
