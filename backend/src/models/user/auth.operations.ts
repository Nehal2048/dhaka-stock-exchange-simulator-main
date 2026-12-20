import { DomainError } from '../../domain-error';
import { FRONTEND_URL, supabase } from '../../config';
import { sessionTokens, type AuthenticatedPrincipal } from './account.types';
import { checkAuthProvider } from './identity.operations';
import { displayName, phoneNumber } from './profile-validation';
export class AuthOperations {
  constructor(
    private readonly identity: (
      access: string,
      requireAccess?: boolean,
    ) => Promise<AuthenticatedPrincipal | null>,
    private readonly sessionForUser: (
      access: string,
      refresh: string,
      requireAccess?: boolean,
    ) => Promise<ReturnType<typeof supabase>>,
  ) {}

  async signUp(name: string, email: string, phone: string, password: string) {
    name = displayName(name);
    const validatedPhone = phoneNumber(phone);
    if (!validatedPhone)
      throw new DomainError('invalidInput', 'Phone is required for signup');
    phone = validatedPhone;
    const { data, error } = await supabase().auth.signUp({
      email,
      password,
      options: {
        data: { name, phone },
        emailRedirectTo: `${FRONTEND_URL}/login`,
      },
    });
    checkAuthProvider(error);
    if (error) throw new DomainError('invalidInput', 'Unable to register this account');
    return data.session ? this.authorizedTokens(data.session) : sessionTokens(null);
  }

  async logIn(email: string, password: string) {
    const { data, error } = await supabase().auth.signInWithPassword({
      email,
      password,
    });
    checkAuthProvider(error);
    if (error || !data.session) throw new DomainError('unauthenticated', 'Incorrect email or password');
    return this.authorizedTokens(data.session);
  }

  async sendPasswordReset(email: string) {
    const { error } = await supabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${FRONTEND_URL}/reset-password`,
    });
    if (error)
      throw new DomainError('unavailable',
        'Unable to request recovery. Try again later.',
      );
  }

  async session(accessToken: string, refreshToken: string, requireAccess = true) {
    const verified = await this.identity(accessToken, requireAccess);
    if (!verified) throw new DomainError('unauthenticated', 'Log in again');
    const client = supabase();
    const { data, error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    checkAuthProvider(error);
    if (error || data.user?.id !== verified.id)
      throw new DomainError('unauthenticated', 'Log in again');
    return client;
  }

  async refresh(refreshToken: string) {
    const { data, error } = await supabase().auth.refreshSession({
      refresh_token: refreshToken,
    });
    checkAuthProvider(error);
    if (error || !data.session) throw new DomainError('unauthenticated', 'Log in again');
    return this.authorizedTokens(data.session);
  }

  private async authorizedTokens(session: { access_token: string; refresh_token: string }) {
    if (!(await this.identity(session.access_token))) throw new DomainError('unauthenticated', 'Log in again');
    return sessionTokens(session);
  }

  async logout(accessToken: string) {
    const { error } = await supabase().auth.admin.signOut(accessToken, 'local');
    if (error) throw new DomainError('invalidInput', 'Session revocation failed');
  }

  async resetPassword(
    accessToken: string,
    password: string,
    refreshToken: string,
  ) {
    const client = await this.sessionForUser(accessToken, refreshToken, false);
    await this.requireMfa(client);
    const { error } = await client.auth.updateUser({ password });
    if (error) throw new DomainError('invalidInput', error.message);
  }

  private async requireMfa(client: ReturnType<typeof supabase>) {
    const { data, error } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (
      error ||
      !data ||
      (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2')
    )
      throw new DomainError('forbidden',
        'Verify your authenticator on the security page first',
      );
  }

  async changeEmail(accessToken: string, refreshToken: string, email: string) {
    const client = await this.sessionForUser(accessToken, refreshToken);
    await this.requireMfa(client);
    const {
      data: { user },
    } = await client.auth.getUser();
    const signInTime = Date.parse(user?.last_sign_in_at ?? '');
    const age = Date.now() - signInTime;
    if (!Number.isFinite(signInTime) || age < 0 || age >= 600000)
      throw new DomainError('forbidden', 'Log in again before changing email');
    const { error } = await client.auth.updateUser(
      { email },
      { emailRedirectTo: `${FRONTEND_URL}/login` },
    );
    if (error) throw new DomainError('invalidInput', error.message);
    return {
      message: 'Confirm the email change using the links sent by Supabase.',
    };
  }
}
