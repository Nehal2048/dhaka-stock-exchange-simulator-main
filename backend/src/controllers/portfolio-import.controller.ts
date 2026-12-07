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
import { PortfolioImportModel } from '../models/portfolio-import.model';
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

  // POST /api/portfolio/import (multipart form, field "file": a PDF up to 5 MB)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  upload(@Req() req: any, @UploadedFile() file: any) {
    if (!file || file.mimetype !== 'application/pdf')
      throw new BadRequestException('Upload your statement as a PDF file');
    return this.portfolioImportModel.upload(
      req.user.id,
      String(file.originalname),
      file.buffer as Buffer,
    );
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
