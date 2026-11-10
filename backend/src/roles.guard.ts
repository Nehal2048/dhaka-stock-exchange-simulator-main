import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SetMetadata } from '@nestjs/common';

export const Roles = (...roles: string[]) =>
  SetMetadata('profile.roles', roles);

// AuthGuard must run first. Role comes exclusively from profiles, never metadata.
@Injectable()
export class RolesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const roles = new Reflector().getAllAndOverride<string[]>('profile.roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    const { user } = context.switchToHttp().getRequest();
    if (
      !user ||
      (roles && !roles.includes(user.role)) ||
      (roles?.includes('admin') && user.role === 'admin' && user.aal !== 'aal2')
    ) {
      throw new ForbiddenException(
        'This operation requires the assigned role and administrator MFA',
      );
    }
    return true;
  }
}
