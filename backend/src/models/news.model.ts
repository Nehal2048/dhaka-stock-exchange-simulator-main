// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: NewsArticle (NewsArticle *--* Company : mentions)
// Articles come live from an external news API (the project's second external API),
// so nothing is stored. Put the provider's key in backend/.env as NEWS_API_KEY.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

export interface NewsArticle {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  summary: string | null;
  imageUrl: string | null;
}

@Injectable()
export class NewsModel {
  // UML search(query): articles matching the query (e.g. "Dhaka Stock Exchange" or a
  // company name), newest first. Read the key with process.env.NEWS_API_KEY.
  async search(query: string, limit = 20): Promise<NewsArticle[]> {
    throw new NotImplementedException('News is not built yet (Feature 14)');
  }
}
