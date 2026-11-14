import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { supabase } from '../../config';
import { mandatoryMfa } from './account-security-policy';

export class WalletAccessOperations {
  async inspect(accessToken: string, owner: { id: string; role: string }) {
    if (!accessToken || !owner?.id)
      throw new UnauthorizedException('Please log in');
    const client = supabase();
    // Both calls bind authorization to the presented user JWT. No session is
    // created or refreshed here and no admin-factor or service-role bypass is used.
    const { data: identity, error: identityError } =
      await client.auth.getUser(accessToken);
    if (identityError || !identity.user || identity.user.id !== owner.id)
      throw new UnauthorizedException('Please log in again');
    const { data: verified, error: claimsError } =
      await client.auth.getClaims(accessToken);
    if (claimsError || !verified || verified.claims.sub !== owner.id)
      throw new UnauthorizedException('Please log in again');
    const { data: assurance, error: assuranceError } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel(accessToken);
    if (assuranceError || !assurance)
      throw new ServiceUnavailableException(
        'Wallet security could not be checked. Try again.',
      );
    const level = verified.claims.aal;
    if (
      !['aal1', 'aal2'].includes(String(level)) ||
      assurance.currentLevel !== level
    )
      throw new UnauthorizedException('Please log in again');
    const enrolled = identity.user.factors;
    if (enrolled !== undefined && !Array.isArray(enrolled))
      throw new ServiceUnavailableException(
        'Wallet security could not be checked. Try again.',
      );
    const factors = (enrolled ?? [])
      .filter((f) => f.factor_type === 'totp' && f.status === 'verified')
      .map((f) => ({
        id: f.id,
        friendlyName: f.friendly_name || 'Microsoft Authenticator',
      }));
    const required =
      factors.length > 0 ||
      assurance.nextLevel === 'aal2' ||
      mandatoryMfa(owner.role, process.env.MFA_REQUIRED);
    const allowed = !required || level === 'aal2';
    return {
      allowed,
      requiresMfa: !allowed,
      enrollmentRequired: !allowed && factors.length === 0,
      assurance: { currentLevel: level, nextLevel: required ? 'aal2' : level },
      factors,
    };
  }
}
