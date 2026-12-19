// Feature 1: User Authentication and Profile Management (Toha)
import { Body, Controller, Get, Header, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { AuthGuard, SessionCleanup } from '../auth.guard';
import { UserModel } from '../models/user.model';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';

// Request bodies. ValidationPipe (in main.ts) rejects requests that break these rules.
export class SignupBody {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
  @IsEmail() email: string;
  @Matches(/^(\+?88)?01[3-9]\d{8}$/, {
    message: 'Enter a valid Bangladeshi mobile number, e.g. 01712345678',
  })
  phone: string;
  @MinLength(8) password: string;
}

class LoginBody {
  @IsEmail() email: string;
  @IsString() @IsNotEmpty() password: string;
}

class ForgotPasswordBody {
  @IsEmail() email: string;
}

class ResetPasswordBody {
  @IsString() @IsNotEmpty() accessToken: string;
  @MinLength(8) password: string;
  @IsString() @IsNotEmpty() refreshToken: string;
}

class RefreshBody {
  @IsString() @IsNotEmpty() refreshToken: string;
}

@Controller('auth')
@UseFilters(DomainHttpFilter)
export class AuthController {
  constructor(private readonly userModel: UserModel) {}

  @Post('signup')
  @Header('Cache-Control', 'private, no-store')
  signup(@Body() body: SignupBody) {
    return this.userModel.signUp(
      body.name,
      body.email,
      body.phone,
      body.password,
    );
  }

  @Post('login')
  @Header('Cache-Control', 'private, no-store')
  login(@Body() body: LoginBody) {
    return this.userModel.logIn(body.email, body.password);
  }

  @Post('forgot-password')
  async forgotPassword(@Body() body: ForgotPasswordBody) {
    await this.userModel.sendPasswordReset(body.email);
    return {
      message: 'If that email has an account, a reset link has been sent.',
    };
  }

  @Post('reset-password')
  async resetPassword(@Body() body: ResetPasswordBody) {
    await this.userModel.resetPassword(
      body.accessToken,
      body.password,
      body.refreshToken,
    );
    return { message: 'Password updated. You can now log in.' };
  }

  @Get('me')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(AuthGuard)
  async me(@Req() request: any) {
    const user = await this.userModel.findByToken(request.accessToken);
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  }

  @Post('refresh')
  @Header('Cache-Control', 'private, no-store')
  refresh(@Body() body: RefreshBody) {
    return this.userModel.refresh(body.refreshToken);
  }

  @Post('logout')
  @SessionCleanup()
  @UseGuards(AuthGuard)
  async logout(@Req() request: any) {
    await this.userModel.logout(request.accessToken);
    return {
      message:
        'Session revoked. Existing access tokens expire at their configured expiry.',
    };
  }
}
