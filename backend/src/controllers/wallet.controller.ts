import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WalletModel } from '../models/wallet.model';

// Feature 2: Virtual Wallet and Account Management
// Owner: Toha · Sprint 1

@Controller('wallet')
@UseGuards(AuthGuard)
export class WalletController {
  constructor(private readonly walletModel: WalletModel) {}

  @Get()
  getWallet(@Req() request: any) {
    return this.walletModel.getWallet(request.user.id);
  }

  @Get('history')
  getCashHistory(@Req() request: any) {
    return this.walletModel.getCashHistory(request.user.id);
  }

  // TODO: add a body class with validation (see auth.controller.ts), e.g. @IsPositive() amount
  @Post('deposit')
  deposit(@Req() request: any, @Body() body: { amount: number }) {
    return this.walletModel.deposit(request.user.id, body.amount);
  }

  @Post('withdraw')
  withdraw(@Req() request: any, @Body() body: { amount: number }) {
    return this.walletModel.withdraw(request.user.id, body.amount);
  }
}
