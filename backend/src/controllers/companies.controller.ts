// Feature 3: Listed Companies Directory · Owner: Tahmid
// Owns GET /api/companies. Routes under /api/companies/:symbol belong to Jubair (company-details.controller.ts).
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
