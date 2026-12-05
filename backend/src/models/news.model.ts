// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: NewsArticle (NewsArticle *--* Company : mentions) · Table: news_articles
// Articles come from an external news API (the project's second external API). Put the
// provider's key in backend/.env as NEWS_API_KEY. The market data sync (Feature 7 · Nehal)
// stores the latest articles in news_articles; search() reads those first and only asks
// the API directly when no stored article matches.
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

export interface NewsArticle {
  id: string;
  title: string;
  summary: string | null;
  source: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
}

@Injectable()
export class NewsModel {
  
  // Notice we are ignoring any limit passed by the controller and forcing it to 50
  async search(query: string, requestedLimit?: any): Promise<NewsArticle[]> {
    const limit = 50; 
    
    let dbQuery = supabase()
      .from('news_articles')
      .select('*')
      .order('published_at', { ascending: false })
      .limit(limit);

    if (query && query !== "Dhaka Stock Exchange") {
      dbQuery = dbQuery.or(`title.ilike.%${query}%,summary.ilike.%${query}%,source.ilike.%${query}%`);
    } else {
      // Default filter for news
      const bdFilter = 'title.ilike.%dhaka%,title.ilike.%bangladesh%,title.ilike.%dse%,title.ilike.%bsec%,title.ilike.%taka%,summary.ilike.%dhaka%,summary.ilike.%bangladesh%,summary.ilike.%dse%,summary.ilike.%bsec%,summary.ilike.%taka%';
      dbQuery = dbQuery.or(bdFilter);
    }

    const { data, error } = await dbQuery;

    if (error) {
      console.error('Supabase query error:', error.message);
      throw new InternalServerErrorException('Failed to fetch news from database');
    }

    return data.map((item: any) => ({
      id: String(item.id),
      title: item.title,
      summary: item.summary,
      source: item.source,
      url: item.url,
      imageUrl: item.image_url,
      publishedAt: item.published_at,
    }));
  }

  async fetchFromApi(query: string, limit = 50): Promise<any[]> {
    return [];
  }
}