import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserModel } from './models/user.model';
import { rethrowAtHttpBoundary } from './domain-http.filter';

// AuthGuard runs first. This applies only to wallet data/actions, not global login.
@Injectable()
export class WalletMfaGuard implements CanActivate {
  constructor(private readonly userModel: UserModel) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const access = await this.userModel.walletAccess(
      request.accessToken,
      request.user,
    ).catch(rethrowAtHttpBoundary);
    if (!access.allowed)
      throw new ForbiddenException(
        'WALLET_MFA_REQUIRED: Verify your authenticator before accessing your wallet.',
      );
    return true;
  }
}
