import { Injectable } from '@nestjs/common';
import { IdentityOperations } from './user/identity.operations';
import { AuthOperations } from './user/auth.operations';
import { MfaOperations } from './user/mfa.operations';
import { ProfileOperations } from './user/profile.operations';
import { AvatarOperations } from './user/avatar.operations';
import { WalletAccessOperations } from './user/wallet-access.operations';
import type { User } from './user/account.types';
export type { User, AuthenticatedPrincipal } from './user/account.types';
import type { ProfileChanges } from './user/profile-validation';
@Injectable()
export class UserModel {
  private readonly identityOperations = new IdentityOperations();
  private readonly authOperations: AuthOperations = new AuthOperations(
    (token, requireAccess) => this.resolveIdentity(token, requireAccess),
    (a, r, requireAccess) => this.session(a, r, requireAccess),
  );
  private readonly mfaOperations: MfaOperations = new MfaOperations(
    (token) => this.resolveIdentity(token),
    (a, r) => this.session(a, r),
  );
  private readonly profileOperations = new ProfileOperations();
  private readonly avatarOperations = new AvatarOperations((a, r) =>
    this.session(a, r),
  );
  private readonly walletAccessOperations = new WalletAccessOperations();
  resolveIdentity(accessToken: string, requireAccess = true) {
    return this.identityOperations.resolve(accessToken, requireAccess);
  }
  async findByToken(accessToken: string): Promise<User | null> {
    return this.profileOperations.readProfile(
      accessToken,
      this.avatarOperations,
    );
  }
  async signUp(name: string, email: string, phone: string, password: string) {
    return this.authOperations.signUp(name, email, phone, password);
  }
  async logIn(email: string, password: string) {
    return this.authOperations.logIn(email, password);
  }
  async sendPasswordReset(email: string) {
    return this.authOperations.sendPasswordReset(email);
  }
  async session(accessToken: string, refreshToken: string, requireAccess = true) {
    return this.authOperations.session(accessToken, refreshToken, requireAccess);
  }
  async refresh(refreshToken: string) {
    return this.authOperations.refresh(refreshToken);
  }
  async logout(accessToken: string) {
    return this.authOperations.logout(accessToken);
  }
  async resetPassword(
    accessToken: string,
    password: string,
    refreshToken: string,
  ) {
    return this.authOperations.resetPassword(
      accessToken,
      password,
      refreshToken,
    );
  }
  async changeEmail(accessToken: string, refreshToken: string, email: string) {
    return this.authOperations.changeEmail(accessToken, refreshToken, email);
  }
  async removeAuthenticator(
    accessToken: string,
    refreshToken: string,
    factorId?: string,
  ) {
    return this.mfaOperations.removeAuthenticator(
      accessToken,
      refreshToken,
      factorId,
    );
  }
  async security(
    accessToken: string,
    refreshToken: string,
    action: string,
    factorId?: string,
    code?: string,
  ) {
    return this.mfaOperations.security(
      accessToken,
      refreshToken,
      action,
      factorId,
      code,
    );
  }

  walletAccess(accessToken: string, owner: Pick<User, 'id' | 'role'>) {
    return this.walletAccessOperations.inspect(accessToken, owner);
  }

  // Owner access only until a server-owned trading-profile visibility authority
  // exists. Never infer public access from role, metadata or a client flag.
  async avatarForViewer(viewerId: string, profileId: string) {
    return this.avatarOperations.avatarForViewer(viewerId, profileId);
  }

  async updateProfile(userId: string, changes: ProfileChanges) {
    return this.profileOperations.updateProfile(userId, changes);
  }

  validAvatarPath(userId: string, path: string) {
    return this.avatarOperations.validAvatarPath(userId, path);
  }

  private async avatarBucketIsPrivate(): Promise<boolean> {
    return this.avatarOperations.avatarBucketIsPrivate();
  }

  async avatar(
    accessToken: string,
    refreshToken: string,
    image: string,
    mime: string,
  ) {
    return this.avatarOperations.avatar(accessToken, refreshToken, image, mime);
  }

  async deleteAvatar(accessToken: string, refreshToken: string) {
    return this.avatarOperations.deleteAvatar(accessToken, refreshToken);
  }
}
