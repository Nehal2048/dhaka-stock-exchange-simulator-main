import { Module } from '@nestjs/common';
import { AuthController } from './controllers/auth.controller';
import { CompaniesController } from './controllers/companies.controller';
import { CompanyModel } from './models/company.model';
import { UserModel } from './models/user.model';

@Module({
  controllers: [AuthController, CompaniesController],
  providers: [UserModel, CompanyModel],
})
export class AppModule {}
