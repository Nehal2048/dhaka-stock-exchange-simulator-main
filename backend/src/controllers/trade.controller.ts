// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
  UseFilters,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, Max, Min } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { WalletDataHttpFilter } from '../wallet-data-http.filter';
import { TradeModel } from '../models/trade.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';

export class TradeOrderBody {
  // DSE trading codes, sometimes with - & ( ), e.g. AL-HAJTEX, AMCL(PRAN)
  @IsString() @Matches(/^[A-Za-z0-9][A-Za-z0-9&()-]{0,14}$/) symbol: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10_000_000) quantity: number;
  // One key per order (the client makes a new one for each order, reuses it on retry).
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$/)
  idempotencyKey: string;
}

// Trading moves wallet cash, so it needs the same MFA check as the wallet.
@Controller('trades')
@UseGuards(AuthGuard, WalletMfaGuard)
export class TradeController {
  constructor(private readonly tradeModel: TradeModel) {}

  // GET /api/trades?symbol=GP
  @Get()
  @Header('Cache-Control', 'private, no-store')
  findTrades(@Req() req: any, @Query('symbol') symbol?: string) {
    return this.tradeModel.findTrades(req.user.id, symbol);
  }

  @Get('holdings')
  @Header('Cache-Control', 'private, no-store')
  findHoldings(@Req() req: any) {
    return this.tradeModel.findHoldings(req.user.id);
  }

  // Price, commission, available cash and current holding for the trade panel.
  @Get('quote/:symbol')
  @UseFilters(WalletDataHttpFilter)
  @Header('Cache-Control', 'private, no-store')
  getQuote(@Req() req: any, @Param('symbol') symbol: string) {
    return this.tradeModel.getQuote(req.user.id, symbol);
  }

  @Post('buy')
  @Header('Cache-Control', 'private, no-store')
  buy(@Req() req: any, @Body() body: TradeOrderBody) {
    return this.tradeModel.buy(
      req.user.id,
      body.symbol,
      body.quantity,
      body.idempotencyKey,
    );
  }

  @Post('sell')
  @Header('Cache-Control', 'private, no-store')
  sell(@Req() req: any, @Body() body: TradeOrderBody) {
    return this.tradeModel.sell(
      req.user.id,
      body.symbol,
      body.quantity,
      body.idempotencyKey,
    );
  }
}
