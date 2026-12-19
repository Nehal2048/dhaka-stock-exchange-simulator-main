// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { WalletDataHttpFilter } from '../wallet-data-http.filter';
import { PortfolioImportModel } from '../models/portfolio-import.model';
import { STATEMENT_TYPES } from '../models/statement-reader';
import { WalletMfaGuard } from '../wallet-mfa.guard';

export class ReviewedHolding {
  @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9&()-]{0,14}$/) symbol: string;
  @Type(() => Number) @IsInt() @Min(1) quantity: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.01)
  averageCost: number;
}

export class ReviewBody {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) cashBalance:
    number | null;
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReviewedHolding)
  holdings: ReviewedHolding[];
}

// It sets the wallet balance, so it needs the same MFA check as the wallet.
@Controller('portfolio/import')
@UseGuards(AuthGuard, WalletMfaGuard)
export class PortfolioImportController {
  constructor(private readonly portfolioImportModel: PortfolioImportModel) {}

  // GET /api/portfolio/import -> can this account import, and the current import if any
  @Get()
  @Header('Cache-Control', 'private, no-store')
  status(@Req() req: any) {
    return this.portfolioImportModel.getStatus(req.user.id);
  }

  // POST /api/portfolio/import (multipart form, field "file": a PDF or a photo
  // (PNG, JPG, WEBP, GIF) of the statement, up to 5 MB) -> what was read, for review
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  upload(@Req() req: any, @UploadedFile() file: any) {
    if (
      !file ||
      !(STATEMENT_TYPES as readonly string[]).includes(file.mimetype)
    )
      throw new BadRequestException(
        'Upload the statement as a PDF or a photo (PNG, JPG, WEBP or GIF).',
      );
    return this.portfolioImportModel.upload(
      req.user.id,
      String(file.originalname),
      String(file.mimetype),
      file.buffer as Buffer,
    );
  }

  // POST /api/portfolio/import/manual -> an empty review table, to type the holdings in
  @Post('manual')
  manual(@Req() req: any) {
    return this.portfolioImportModel.startManual(req.user.id);
  }

  // GET /api/portfolio/import/3 -> what was read, for review
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  findOne(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.portfolioImportModel.findOne(req.user.id, id);
  }

  // PUT /api/portfolio/import/3 { cashBalance, holdings } -> the user's corrections
  @Put(':id')
  update(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ReviewBody,
  ) {
    return this.portfolioImportModel.update(req.user.id, id, {
      cashBalance: body.cashBalance ?? null,
      holdings: body.holdings,
    });
  }

  // POST /api/portfolio/import/3/confirm -> holdings created, wallet set
  @Post(':id/confirm')
  @UseFilters(WalletDataHttpFilter)
  confirm(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.portfolioImportModel.confirm(req.user.id, id);
  }

  // DELETE /api/portfolio/import/3 -> cancel this import
  @Delete(':id')
  @HttpCode(204)
  cancel(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.portfolioImportModel.cancel(req.user.id, id);
  }
}
