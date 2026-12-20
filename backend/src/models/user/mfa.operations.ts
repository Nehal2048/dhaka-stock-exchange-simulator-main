import { DomainError } from '../../domain-error';
import type { supabase } from '../../config';
import { sessionTokens, type AuthenticatedPrincipal } from './account.types';
import { mandatoryMfa } from './account-security-policy';
export class MfaOperations {
  constructor(
    private readonly identity: (
      access: string,
    ) => Promise<AuthenticatedPrincipal | null>,
    private readonly sessionForUser: (
      access: string,
      refresh: string,
    ) => Promise<ReturnType<typeof supabase>>,
  ) {}

  async removeAuthenticator(
    accessToken: string,
    refreshToken: string,
    factorId?: string,
  ) {
    if (
      typeof factorId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        factorId,
      )
    )
      throw new DomainError('invalidInput', 'Select a valid authenticator');
    const owner = await this.identity(accessToken);
    if (!owner) throw new DomainError('unauthenticated', 'Log in again');
    const client = await this.sessionForUser(accessToken, refreshToken);
    const { data: identity, error: identityError } =
      await client.auth.getUser(accessToken);
    if (identityError || identity.user?.id !== owner.id)
      throw new DomainError('unauthenticated', 'Log in again');
    const { data: factors, error: factorError } =
      await client.auth.mfa.listFactors();
    if (factorError || !factors)
      throw new DomainError('unavailable',
        'Unable to load authenticators. Try again.',
      );
    // listFactors is user-scoped; never accept a user ID or use the admin factor API.
    const ownedTotp =
      factors.all?.filter((item) => item.factor_type === 'totp') ??
      factors.totp;
    const factor = ownedTotp.find((item) => item.id === factorId);
    if (!factor)
      throw new DomainError('invalidInput',
        'Authenticator not found. Reload authenticators before retrying.',
      );
    if (factor.status === 'verified') {
      // No atomic compare-and-unenroll API exists. Block all verified-factor removal
      // for mandatory-MFA accounts rather than race a last-factor count check.
      const mandatory = mandatoryMfa(owner.role, process.env.MFA_REQUIRED);
      if (mandatory)
        throw new DomainError('forbidden',
          'MFA is required for this account. Self-service removal of verified authenticators is disabled.',
        );
      const { data: assurance, error: assuranceError } =
        await client.auth.mfa.getAuthenticatorAssuranceLevel(accessToken);
      const now = Date.now() / 1000;
      const recentTotp = assurance?.currentAuthenticationMethods?.some(
        (method) =>
          typeof method === 'object' &&
          method !== null &&
          method.method === 'totp' &&
          Number.isFinite(method.timestamp) &&
          now - method.timestamp >= 0 &&
          now - method.timestamp < 600,
      );
      if (
        assuranceError ||
        owner.aal !== 'aal2' ||
        assurance?.currentLevel !== 'aal2' ||
        !recentTotp
      )
        throw new DomainError('forbidden',
          'Verify a fresh authenticator code below before removing this factor. Verification is required within the last ten minutes.',
        );
    } else if (factor.status !== 'unverified') {
      throw new DomainError('forbidden',
        'Authenticator status could not be verified. Reload authenticators.',
      );
    }
    try {
      const { error } = await client.auth.mfa.unenroll({ factorId });
      if (error) {
        if (error.status === 401)
          throw new DomainError('unauthenticated',
            'Log in again and reload authenticators.',
          );
        if (error.status === 403)
          throw new DomainError('forbidden',
            'Verify a fresh authenticator code before retrying removal.',
          );
        throw new DomainError('unavailable',
          'Unable to confirm removal. Reload authenticators before retrying.',
        );
      }
    } catch (error) {
      if (
        error instanceof DomainError &&
        (error.code === 'unauthenticated' || error.code === 'forbidden' ||
          error.code === 'unavailable')
      )
        throw error;
      throw new DomainError('unavailable',
        'Unable to confirm removal. Reload authenticators before retrying.',
      );
    }
    // Unenrollment may change AAL. Never leave the browser using stale assurance.
    try {
      const { data, error } = await client.auth.refreshSession();
      if (error || !data.session || data.user?.id !== owner.id)
        throw new Error('Session refresh unavailable');
      const { data: remaining, error: remainingError } =
        await client.auth.mfa.listFactors();
      const { data: assurance, error: assuranceError } =
        await client.auth.mfa.getAuthenticatorAssuranceLevel(
          data.session.access_token,
        );
      if (
        remainingError ||
        assuranceError ||
        !remaining ||
        !assurance ||
        (remaining.all ?? remaining.totp).some((item) => item.id === factorId)
      )
        throw new Error('Status refresh unavailable');
      return {
        removed: true,
        reauthenticationRequired: false,
        session: sessionTokens(data.session),
        status: {
          factors:
            remaining.all?.filter((item) => item.factor_type === 'totp') ??
            remaining.totp,
          assurance,
        },
        message:
          'Authenticator removed. Session and enrollment status refreshed.',
      };
    } catch {
      // The mutation succeeded: report that fact even when its follow-up fails.
      return {
        removed: true,
        reauthenticationRequired: true,
        session: null,
        status: null,
        message:
          'Authenticator removed. Sign in again to refresh your session safely.',
      };
    }
  }

  async security(
    accessToken: string,
    refreshToken: string,
    action: string,
    factorId?: string,
    code?: string,
  ) {
    if (action === 'unenroll')
      return this.removeAuthenticator(accessToken, refreshToken, factorId);
    const client = await this.sessionForUser(accessToken, refreshToken);
    if (action === 'status') {
      const { data, error } = await client.auth.mfa.listFactors();
      if (error) throw new DomainError('invalidInput', error.message);
      const { data: assurance } =
        await client.auth.mfa.getAuthenticatorAssuranceLevel();
      return {
        factors:
          data.all?.filter((item) => item.factor_type === 'totp') ?? data.totp,
        assurance,
      };
    }
    if (action === 'enroll') {
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'DSE Simulator',
      });
      if (error) throw new DomainError('invalidInput', error.message);
      return data;
    }
    if (action !== 'verify' || !factorId || !code)
      throw new DomainError('invalidInput',
        'Select a factor and enter its six-digit code',
      );
    const { data, error } = await client.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (error)
      throw new DomainError('invalidInput', 'Authenticator verification failed');
    return sessionTokens(data);
  }
}
