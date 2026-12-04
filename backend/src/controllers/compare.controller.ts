// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair
import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { ComparisonModel } from '../models/comparison.model';

@Controller('compare')
@UseGuards(AuthGuard)
export class CompareController {
  constructor(private readonly comparisonModel: ComparisonModel) {}

  // GET /api/compare?symbols=GP,BATBC&days=365
  @Get()
  compare(
    @Query('symbols') symbols?: string,
    @Query('days') days: string = '365',
  ) {
    if (!symbols) {
      throw new BadRequestException(
        'Query parameter "symbols" is required (e.g. ?symbols=GP,BATBC).',
      );
    }

    const list = symbols.split(',');
    return this.comparisonModel.compare(list, Number(days) || 365);
  }
}