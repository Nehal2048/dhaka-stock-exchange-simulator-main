import { AdminCompetitionController, CompetitionController } from './controllers/competition.controller';
import { CompetitionModel } from './models/competition.model';
import { Module } from '@nestjs/common';
import { AccountSummaryController } from './controllers/account-summary.controller';
import { AdminController } from './controllers/admin.controller';
import { AdminSyncController } from './controllers/admin-sync.controller';
import { AlertsController } from './controllers/alerts.controller';
import { AuthController } from './controllers/auth.controller';
import { CommentsController } from './controllers/comments.controller';
import { CompaniesController } from './controllers/companies.controller';
import { CompanyDetailsController } from './controllers/company-details.controller';
import { CompareController } from './controllers/compare.controller';
import { FundsController } from './controllers/funds.controller';
import { LeaderboardController } from './controllers/leaderboard.controller';
import { LedgerController } from './controllers/ledger.controller';
import { MarketController } from './controllers/market.controller';
import { NewsController } from './controllers/news.controller';
import { PnlController } from './controllers/pnl.controller';
import { PortfolioImportController } from './controllers/portfolio-import.controller';
import { PortfolioController } from './controllers/portfolio.controller';
import { ProfileController } from './controllers/profile.controller';
import { TradeController } from './controllers/trade.controller';
import { WalletController } from './controllers/wallet.controller';
import { WatchlistController } from './controllers/watchlist.controller';
import { AccountSummaryModel } from './models/account-summary.model';
import { AdminModel } from './models/admin.model';
import { AnnouncementModel } from './models/announcement.model';
import { CommentModel } from './models/comment.model';
import { CompanyModel } from './models/company.model';
import { ComparisonModel } from './models/comparison.model';
import { FundModel } from './models/fund.model';
import { HoldingModel } from './models/holding.model';
import { LeaderboardModel } from './models/leaderboard.model';
import { MarketSummaryModel } from './models/market-summary.model';
import { MarketSyncModel } from './models/market-sync.model';
import { NewsModel } from './models/news.model';
import { PnlModel } from './models/pnl.model';
import { PortfolioModel } from './models/portfolio.model';
import { PortfolioImportModel } from './models/portfolio-import.model';
import { PriceAlertModel } from './models/price-alert.model';
import { QuoteModel } from './models/quote.model';
import { TradeModel } from './models/trade.model';
import { UserModel } from './models/user.model';
import { WalletModel } from './models/wallet.model';
import { LedgerModel } from './models/ledger.model';
import { WatchlistModel } from './models/watchlist.model';

// Every feature up to Sprint 4 is already registered here, so nobody needs to edit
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
    PortfolioController, // Feature 8 · Nehal
    LedgerController, // Feature 9 · Toha
    WatchlistController, // Feature 12 · Jubair
    NewsController, // Feature 14 · Tahmid
    // Sprint 3
    AdminSyncController, // Feature 7 · Nehal
    PnlController, // Feature 10 · Nehal
    CompareController, // Feature 13 · Jubair
    AlertsController, // Feature 18 · Tahmid
    CommentsController, // Feature 20 · Tahmid
    // Sprint 4 (keep the /portfolio/... controllers after PortfolioController)
    AccountSummaryController, // Feature 11 · Jubair
    PortfolioImportController, // Feature 15 · Nehal
    LeaderboardController, // Feature 16 · Toha
    AdminCompetitionController,
    CompetitionController,
    AdminController, // Feature 17 · Toha
    FundsController, // Feature 19 · Tahmid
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
    // Sprint 3
    MarketSyncModel,
    PnlModel,
    ComparisonModel,
    PriceAlertModel,
    CommentModel,
    // Sprint 4
    AccountSummaryModel,
    PortfolioImportModel,
    LeaderboardModel,
    CompetitionModel,
    AdminModel,
    FundModel,
  ],
})
export class AppModule {}
