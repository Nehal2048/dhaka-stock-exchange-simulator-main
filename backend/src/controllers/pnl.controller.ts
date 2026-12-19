// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
import { Controller, Get, Header, Query, Req, UseFilters, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WalletDataHttpFilter } from '../wallet-data-http.filter';
import { PnlModel } from '../models/pnl.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';

// Same MFA check as the wallet and the portfolio, because it shows money figures.
@Controller('portfolio/pnl')
@UseGuards(AuthGuard, WalletMfaGuard)
export class PnlController {
  constructor(private readonly pnlModel: PnlModel) {}

  // GET /api/portfolio/pnl?days=90 -> totals, P/L per company and the P/L history
  // &symbols=GP,BATBC -> the history covers only those companies (totals stay whole)
  @Get()
  @UseFilters(WalletDataHttpFilter)
  @Header('Cache-Control', 'private, no-store')
  getReport(
    @Req() req: any,
    @Query('days') days = '90',
    @Query('symbols') symbols = '',
  ) {
    return this.pnlModel.getReport(
      req.user.id,
      Number(days) || 90,
      symbols
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    );
  }
}
