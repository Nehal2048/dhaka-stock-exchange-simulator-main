import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { FRONTEND_URL, supabase } from '../../config';
import { sessionTokens, type AuthenticatedPrincipal } from './account.types';
import { displayName, phoneNumber } from './profile-validation';
export class AuthOperations {
  constructor(
    private readonly identity: (
      access: string,
    ) => Promise<AuthenticatedPrincipal | null>,
    private readonly sessionForUser: (
      access: string,
      refresh: string,
    ) => Promise<ReturnType<typeof supabase>>,
  ) {}

  async signUp(name: string, email: string, phone: string, password: string) {
    name = displayName(name);
    const validatedPhone = phoneNumber(phone);
    if (!validatedPhone)
      throw new BadRequestException('Phone is required for signup');
    phone = validatedPhone;
    const { data, error } = await supabase().auth.signUp({
      email,
      password,
      options: {
        data: { name, phone },
        emailRedirectTo: `${FRONTEND_URL}/login`,
      },
    });
    if (error) throw new BadRequestException(error.message);
    return sessionTokens(data.session);
  }

  async logIn(email: string, password: string) {
    const { data, error } = await supabase().auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw new UnauthorizedException('Incorrect email or password');
    return sessionTokens(data.session);
  }

  async sendPasswordReset(email: string) {
    const { error } = await supabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${FRONTEND_URL}/reset-password`,
    });
    if (error)
      throw new ServiceUnavailableException(
        'Unable to request recovery. Try again later.',
      );
  }

  async session(accessToken: string, refreshToken: string) {
    const verified = await this.identity(accessToken);
    if (!verified) throw new UnauthorizedException('Log in again');
    const client = supabase();
    const { data, error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error || data.user?.id !== verified.id)
      throw new UnauthorizedException('Log in again');
    return client;
  }

  async refresh(refreshToken: string) {
    const { data, error } = await supabase().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error || !data.session) throw new UnauthorizedException('Log in again');
    return sessionTokens(data.session);
  }

  async logout(accessToken: string) {
    const { error } = await supabase().auth.admin.signOut(accessToken, 'local');
    if (error) throw new BadRequestException('Session revocation failed');
  }

  async resetPassword(
    accessToken: string,
    password: string,
    refreshToken: string,
  ) {
    const client = await this.sessionForUser(accessToken, refreshToken);
    await this.requireMfa(client);
    const { error } = await client.auth.updateUser({ password });
    if (error) throw new BadRequestException(error.message);
  }

  private async requireMfa(client: ReturnType<typeof supabase>) {
    const { data, error } =
      await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (
      error ||
      !data ||
      (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2')
    )
      throw new ForbiddenException(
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
      throw new ForbiddenException('Log in again before changing email');
    const { error } = await client.auth.updateUser(
      { email },
      { emailRedirectTo: `${FRONTEND_URL}/login` },
    );
    if (error) throw new BadRequestException(error.message);
    return {
      message: 'Confirm the email change using the links sent by Supabase.',
    };
  }
}
