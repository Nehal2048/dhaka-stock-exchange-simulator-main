// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: NewsArticle (NewsArticle *--* Company : mentions)
// Articles come live from an external news API (the project's second external API),
// so nothing is stored. Put the provider's key in backend/.env as NEWS_API_KEY.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, InternalServerErrorException } from '@nestjs/common';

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
  // Articles matching the query, newest first.
  async search(query: string, limit = 20): Promise<NewsArticle[]> {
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