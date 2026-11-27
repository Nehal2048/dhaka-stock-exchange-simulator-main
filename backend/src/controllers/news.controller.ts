// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// Announcements use their own route (/api/announcements) so this feature never edits
// Jubair's /api/companies/:symbol controller.
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { AnnouncementModel } from '../models/announcement.model';
import { NewsModel } from '../models/news.model';

@Controller()
@UseGuards(AuthGuard)
export class NewsController {
  constructor(
    private readonly newsModel: NewsModel,
    private readonly announcementModel: AnnouncementModel,
  ) {}

  // GET /api/news?q=Grameenphone
  @Get('news')
  searchNews(
    @Query('q') q = 'Dhaka Stock Exchange',
    @Query('limit') limit = '20',
  ) {
    return this.newsModel.search(q, Number(limit) || 20);
  }

  // GET /api/announcements?symbol=GP   (one company)
  // GET /api/announcements?q=dividend  (latest across all companies)
  @Get('announcements')
  getAnnouncements(
    @Query('symbol') symbol?: string,
    @Query('q') q?: string,
    @Query('limit') limit = '50',
  ) {
    return symbol
      ? this.announcementModel.findBySymbol(symbol)
      : this.announcementModel.findRecent(Number(limit) || 50, q);
  }
}
