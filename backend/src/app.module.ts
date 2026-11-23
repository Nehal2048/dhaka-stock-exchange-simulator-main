import { Module } from '@nestjs/common';
import { AuthController } from './controllers/auth.controller';
import { CompaniesController } from './controllers/companies.controller';
import { CompanyDetailsController } from './controllers/company-details.controller';
import { LedgerController } from './controllers/ledger.controller';
import { MarketController } from './controllers/market.controller';
import { NewsController } from './controllers/news.controller';
import { PortfolioController } from './controllers/portfolio.controller';
import { ProfileController } from './controllers/profile.controller';
import { TradeController } from './controllers/trade.controller';
import { WalletController } from './controllers/wallet.controller';
import { WatchlistController } from './controllers/watchlist.controller';
import { AnnouncementModel } from './models/announcement.model';
import { CompanyModel } from './models/company.model';
import { HoldingModel } from './models/holding.model';
import { MarketSummaryModel } from './models/market-summary.model';
import { NewsModel } from './models/news.model';
import { PortfolioModel } from './models/portfolio.model';
import { QuoteModel } from './models/quote.model';
import { TradeModel } from './models/trade.model';
import { UserModel } from './models/user.model';
import { WalletModel } from './models/wallet.model';
import { LedgerModel } from './models/ledger.model';
import { WatchlistModel } from './models/watchlist.model';

// Every Sprint 1 and Sprint 2 feature is already registered here, so nobody needs to edit
// this file during the sprint. Ask the project manager before changing it.
@Module({
  controllers: [
    // Sprint 1
    AuthController, // Feature 1 · Toha
    ProfileController, // Feature 1 · Toha
    WalletController, // Feature 2 · Toha
    CompaniesController, // Feature 3 · Tahmid (keep before CompanyDetailsController)
    CompanyDetailsController, // Feature 5 · Jubair
    TradeController, // Feature 6 · Nehal
    // Sprint 2
    MarketController, // Feature 4 · Jubair
    PortfolioController, // Feature 8 · Jubair
    LedgerController, // Feature 9 · Toha
    WatchlistController, // Feature 12 · Jubair
    NewsController, // Feature 14 · Tahmid
  ],
  providers: [
    LedgerModel,
    UserModel,
    WalletModel,
    CompanyModel,
    QuoteModel,
    TradeModel,
    MarketSummaryModel,
    HoldingModel,
    PortfolioModel,
    WatchlistModel,
    NewsModel,
    AnnouncementModel,
  ],
})
export class AppModule {}
