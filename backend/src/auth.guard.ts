import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserModel } from './models/user.model';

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
    const user = token ? await this.userModel.resolveIdentity(token) : null;
    if (!user) throw new UnauthorizedException('Please log in');
    request.user = user;
    request.accessToken = token;
    return true;
  }
}
