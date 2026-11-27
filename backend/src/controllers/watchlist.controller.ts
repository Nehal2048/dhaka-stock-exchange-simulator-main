// Feature 12: Personal Watchlist · Owner: Jubair · Sprint 2
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WatchlistModel } from '../models/watchlist.model';

@Controller('watchlist')
@UseGuards(AuthGuard)
export class WatchlistController {
  constructor(private readonly watchlistModel: WatchlistModel) {}

  // GET /api/watchlist -> saved companies with latest prices
  @Get()
  findAll(@Req() req: any) {
    return this.watchlistModel.findByUser(req.user.id);
  }

  // GET /api/watchlist/GP -> { saved: true | false } (star button on a company page)
  @Get(':symbol')
  async contains(@Req() req: any, @Param('symbol') symbol: string) {
    return { saved: await this.watchlistModel.contains(req.user.id, symbol) };
  }

  // PUT /api/watchlist/GP -> add (safe to repeat)
  @Put(':symbol')
  @HttpCode(204)
  add(@Req() req: any, @Param('symbol') symbol: string) {
    return this.watchlistModel.add(req.user.id, symbol);
  }

  // DELETE /api/watchlist/GP -> remove
  @Delete(':symbol')
  @HttpCode(204)
  remove(@Req() req: any, @Param('symbol') symbol: string) {
    return this.watchlistModel.remove(req.user.id, symbol);
  }
}
