import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { TradeModel } from '../models/trade.model';

// Feature 6: Virtual Buy and Sell Trading
// Owner: Nehal · Sprint 1

@Controller('trades')
@UseGuards(AuthGuard)
export class TradeController {
  constructor(private readonly tradeModel: TradeModel) {}

  @Get()
  findTrades(@Req() request: any) {
    return this.tradeModel.findTrades(request.user.id);
  }

  @Get('holdings')
  findHoldings(@Req() request: any) {
    return this.tradeModel.findHoldings(request.user.id);
  }

  // TODO: add a body class with validation (see auth.controller.ts).
  @Post('buy')
  buy(@Req() request: any, @Body() body: { symbol: string; quantity: number }) {
    return this.tradeModel.buy(request.user.id, body.symbol, body.quantity);
  }

  @Post('sell')
  sell(
    @Req() request: any,
    @Body() body: { symbol: string; quantity: number },
  ) {
    return this.tradeModel.sell(request.user.id, body.symbol, body.quantity);
  }
}
