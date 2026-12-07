// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair · Sprint 4
import { Controller, Get, Header, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { AccountSummaryModel } from '../models/account-summary.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';

// Same MFA check as the wallet and the portfolio, because it shows money figures.
@Controller('portfolio/summary')
@UseGuards(AuthGuard, WalletMfaGuard)
export class AccountSummaryController {
  constructor(private readonly accountSummaryModel: AccountSummaryModel) {}

  // GET /api/portfolio/summary -> equity, balances, purchase power, ratios
  @Get()
  @Header('Cache-Control', 'private, no-store')
  get(@Req() req: any) {
    return this.accountSummaryModel.getSummary(req.user.id);
  }
}
