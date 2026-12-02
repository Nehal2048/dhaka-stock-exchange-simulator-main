// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: NewsArticle (NewsArticle *--* Company : mentions) · Table: news_articles
// Articles come from an external news API (the project's second external API). Put the
// provider's key in backend/.env as NEWS_API_KEY. The market data sync (Feature 7 · Nehal)
// stores the latest articles in news_articles; search() reads those first and only asks
// the API directly when no stored article matches.
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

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
  // Articles matching the query, newest first: stored ones, else live from the API.
  async search(query: string, limit = 20): Promise<NewsArticle[]> {
    const stored = await this.findStored(query, limit);
    return stored.length > 0 ? stored : this.fetchFromApi(query, limit);
  }

  // Stored articles whose title or summary mentions any word of the query, newest first.
  private async findStored(
    query: string,
    limit: number,
  ): Promise<NewsArticle[]> {
    const words = [
      ...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []),
    ].slice(0, 5);
    let request = supabase()
      .from('news_articles')
      .select('title,url,source,summary,image_url,published_at')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (words.length)
      request = request.or(
        words
          .flatMap((w) => [`title.ilike.%${w}%`, `summary.ilike.%${w}%`])
          .join(','),
      );
    const { data, error } = await request;
    if (error || !data) return []; // fall back to the live API
    return data.map((a) => ({
      title: a.title,
      url: a.url,
      source: a.source,
      publishedAt: a.published_at,
      summary: a.summary,
      imageUrl: a.image_url,
    }));
  }

  // Articles matching the query, live from the news API, newest first.
  // Also used by the market data sync (Feature 7) to store the latest articles.
  async fetchFromApi(query: string, limit = 20): Promise<NewsArticle[]> {
    const apiKey = process.env.NEWS_API_KEY;
    
    if (!apiKey) {
      console.error('Missing NEWS_API_KEY in backend/.env file');
      throw new InternalServerErrorException('News API configuration is missing.');
    }

    try {
      // Using the NewsAPI 'everything' endpoint to search for the specific query
      const strictQuery = query ? `${query} AND (finance OR stock OR trading)` : '(Bangladesh OR Dhaka) AND (stock OR finance OR economy)';
      const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(strictQuery)}&pageSize=${limit}&sortBy=publishedAt&language=en&apiKey=${apiKey}`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`External API responded with status: ${response.status}`);
      }

      const data = await response.json();

      // Map the external API's data directly into NewsArticle format
      return data.articles.map((article: any) => ({
        title: article.title,
        url: article.url,
        source: article.source?.name || 'Unknown Source',
        publishedAt: article.publishedAt,
        summary: article.description || null,
        imageUrl: article.urlToImage || null,
      }));

    } catch (error) {
      console.error('Failed to fetch external news:', error);
      throw new InternalServerErrorException('Could not load market news at this time.');
    }
  }
}