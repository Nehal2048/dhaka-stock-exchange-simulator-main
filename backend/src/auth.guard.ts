import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { UserModel } from './models/user.model';
import { rethrowAtHttpBoundary } from './domain-http.filter';

export const SessionCleanup = () => SetMetadata('auth.sessionCleanup', true);

// Put @UseGuards(AuthGuard) on a route to require login.
// The request must send the header `Authorization: Bearer <accessToken>`.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly userModel: UserModel) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const token = /^Bearer ([^\s]+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    const handler = context.getHandler?.();
    const cleanup = handler && Reflect.getMetadata('auth.sessionCleanup', handler) === true;
    const user = token
      ? await this.userModel.resolveIdentity(token, !cleanup).catch(rethrowAtHttpBoundary)
      : null;
    if (!user) throw new UnauthorizedException('Please log in');
    request.user = user;
    request.accessToken = token;
    return true;
  }
}
