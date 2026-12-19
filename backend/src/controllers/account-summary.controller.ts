// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair
import { Controller, Get, Req, UseFilters, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WalletDataHttpFilter } from '../wallet-data-http.filter';
import { AccountSummaryModel } from '../models/account-summary.model';

interface AuthRequest {
  user: { id: string };
}

// Keep the exact route & MFA guard from your placeholder / pnl.controller.ts
@Controller('portfolio/summary')
@UseGuards(AuthGuard)
export class AccountSummaryController {
  constructor(private readonly accountSummaryModel: AccountSummaryModel) {}

  // GET /api/portfolio/summary
  @Get()
  @UseFilters(WalletDataHttpFilter)
  getSummary(@Req() req: AuthRequest) {
    return this.accountSummaryModel.getSummary(req.user.id);
  }
}
