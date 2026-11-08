import { Module } from '@nestjs/common';
import { AuthController } from './controllers/auth.controller';
import { CompaniesController } from './controllers/companies.controller';
import { CompanyDetailsController } from './controllers/company-details.controller';
import { ProfileController } from './controllers/profile.controller';
import { TradeController } from './controllers/trade.controller';
import { WalletController } from './controllers/wallet.controller';
import { CompanyModel } from './models/company.model';
import { QuoteModel } from './models/quote.model';
import { TradeModel } from './models/trade.model';
import { UserModel } from './models/user.model';
import { WalletModel } from './models/wallet.model';
import { CompanyDetailsService } from './services/company-details.service';
import { QuotesRepository } from './models/quotes.repository';
// Every Sprint 1 feature is already registered here, so nobody needs to edit this file
// during the sprint. Ask the project manager before changing it.
@Module({
  controllers: [
    AuthController, // Feature 1 · Toha
    ProfileController, // Feature 1 · Toha
    WalletController, // Feature 2 · Toha
    CompaniesController, // Feature 3 · Tahmid (keep before CompanyDetailsController)
    CompanyDetailsController, // Feature 5 · Jubair
    TradeController, // Feature 6 · Nehal
  ],
  providers: [UserModel, CompanyDetailsService,QuotesRepository, WalletModel, CompanyModel, QuoteModel, TradeModel],
})
export class AppModule {}
