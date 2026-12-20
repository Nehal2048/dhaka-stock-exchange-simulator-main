// Feature 8: Portfolio and Holdings Management · Owner: Nehal · Sprint 2
import { Controller, Get, Header, Req, UseFilters, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WalletDataHttpFilter } from '../wallet-data-http.filter';
import { HoldingModel } from '../models/holding.model';
import { PortfolioModel } from '../models/portfolio.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';

// Holdings and totals use wallet data, so they need the same MFA check as the wallet.
@Controller('portfolio')
@UseGuards(AuthGuard, WalletMfaGuard)
export class PortfolioController {
  constructor(
    private readonly portfolioModel: PortfolioModel,
    private readonly holdingModel: HoldingModel,
  ) {}

  // GET /api/portfolio -> totals (UML Portfolio) with the holdings inside
  @Get()
  @UseFilters(WalletDataHttpFilter)
  @Header('Cache-Control', 'private, no-store')
  getPortfolio(@Req() req: any) {
    return this.portfolioModel.getPortfolio(req.user.id);
  }
  // GET /api/portfolio/holdings -> holdings only (UML Holing)
  @Get('holdings')
  @Header('Cache-Control', 'private, no-store')
  getHoldings(@Req() req: any) {
    return this.holdingModel.findByUser(req.user.id);
  }
}
