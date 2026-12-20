import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';
import { IsString, Matches, MaxLength } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
import { WalletModel } from '../models/wallet.model';
import { UserModel } from '../models/user.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';
export class WalletAmountBody {
  @IsString() @Matches(/^(?=.*[1-9])\d{1,12}(\.\d{1,2})?$/) amount: string;
  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/)
  idempotencyKey: string;
}
@Controller('wallet')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard)
export class WalletController {
  constructor(
    private readonly walletModel: WalletModel,
    private readonly userModel: UserModel,
  ) {}
  @Get('access')
  @Header('Cache-Control', 'private, no-store')
  access(@Req() req: any) {
    return this.userModel.walletAccess(req.accessToken, req.user);
  }
  @Get()
  @UseGuards(WalletMfaGuard)
  @Header('Cache-Control', 'private, no-store')
  getWallet(@Req() req: any) {
    return this.walletModel.getWallet(req.user.id);
  }
  @Get('history')
  @UseGuards(WalletMfaGuard)
  @Header('Cache-Control', 'private, no-store')
  getCashHistory(@Req() req: any) {
    return this.walletModel.getCashHistory(req.user.id);
  }
  @Post('deposit')
  @UseGuards(WalletMfaGuard)
  @Header('Cache-Control', 'private, no-store')
  deposit(@Req() req: any, @Body() body: WalletAmountBody) {
    return this.walletModel.deposit(
      req.user.id,
      body.amount,
      body.idempotencyKey,
    );
  }
  @Post('withdraw')
  @UseGuards(WalletMfaGuard)
  @Header('Cache-Control', 'private, no-store')
  withdraw(@Req() req: any, @Body() body: WalletAmountBody) {
    return this.walletModel.withdraw(
      req.user.id,
      body.amount,
      body.idempotencyKey,
    );
  }
}
