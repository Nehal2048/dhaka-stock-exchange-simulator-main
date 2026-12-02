// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsString, Matches, Max, Min } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { PriceAlertModel } from '../models/price-alert.model';

export class NewAlertBody {
  @IsString() @Matches(/^[A-Za-z0-9]{1,15}$/) symbol: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1_000_000)
  targetPrice: number;
  @IsIn(['above', 'below']) direction: string;
}

@Controller('alerts')
@UseGuards(AuthGuard)
export class AlertsController {
  constructor(private readonly priceAlertModel: PriceAlertModel) {}

  // GET /api/alerts -> the user's alerts, checked against the latest prices first
  @Get()
  @Header('Cache-Control', 'private, no-store')
  findAll(@Req() req: any) {
    return this.priceAlertModel.findByUser(req.user.id);
  }

  // GET /api/alerts/unread -> { count } for the bell in the site header
  @Get('unread')
  @Header('Cache-Control', 'private, no-store')
  async unread(@Req() req: any) {
    return { count: await this.priceAlertModel.countUnread(req.user.id) };
  }

  // POST /api/alerts { symbol, targetPrice, direction }
  @Post()
  create(@Req() req: any, @Body() body: NewAlertBody) {
    return this.priceAlertModel.create(
      req.user.id,
      body.symbol,
      body.targetPrice,
      body.direction,
    );
  }

  // PATCH /api/alerts/3/read -> UML markRead()
  @Patch(':id/read')
  @HttpCode(204)
  markRead(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.priceAlertModel.markRead(req.user.id, id);
  }

  // DELETE /api/alerts/3
  @Delete(':id')
  @HttpCode(204)
  delete(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.priceAlertModel.delete(req.user.id, id);
  }
}
