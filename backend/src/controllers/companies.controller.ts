import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { CompanyModel } from '../models/company.model';

@Controller('companies')
@UseGuards(AuthGuard)
export class CompaniesController {
  constructor(private readonly companyModel: CompanyModel) {}

  @Get()
  findAll() {
    return this.companyModel.findAll();
  }
}
