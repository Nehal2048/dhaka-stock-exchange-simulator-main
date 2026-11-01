// Feature 1: User Authentication and Profile Management · Owner: Toha
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { IsEmail, IsNotEmpty, Matches, MinLength } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { UserModel } from '../models/user.model';

// Request bodies. ValidationPipe (in main.ts) rejects requests that break these rules.
class SignupBody {
  @IsNotEmpty() name: string;
  @IsEmail() email: string;
  @Matches(/^(\+?88)?01[3-9]\d{8}$/, {
    message: 'Enter a valid Bangladeshi mobile number, e.g. 01712345678',
  })
  phone: string;
  @MinLength(8) password: string;
}

class LoginBody {
  @IsEmail() email: string;
  @IsNotEmpty() password: string;
}

class ForgotPasswordBody {
  @IsEmail() email: string;
}

class ResetPasswordBody {
  @IsNotEmpty() accessToken: string;
  @MinLength(8) password: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly userModel: UserModel) {}

  @Post('signup')
  signup(@Body() body: SignupBody) {
    return this.userModel.signUp(
      body.name,
      body.email,
      body.phone,
      body.password,
    );
  }

  @Post('login')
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
    await this.userModel.resetPassword(body.accessToken, body.password);
    return { message: 'Password updated. You can now log in.' };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: any) {
    return request.user;
  }
}
