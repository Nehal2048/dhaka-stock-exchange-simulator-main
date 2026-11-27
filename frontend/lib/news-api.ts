// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// Backend: backend/src/controllers/news.controller.ts (UML NewsArticle, Announcement)
import { request } from "./api";

export interface NewsArticle {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  summary: string | null;
  imageUrl: string | null;
}

export interface Announcement {
  id: string;
  symbol: string;
  title: string;
  body: string;
  publishedOn: string;
  sourceUrl: string | null;
}

export const newsApi = {
  search: (q = "Dhaka Stock Exchange", limit = 20) =>
    request<NewsArticle[]>(`/news?q=${encodeURIComponent(q)}&limit=${limit}`),
  getAnnouncements: (symbol: string) =>
    request<Announcement[]>(
      `/announcements?symbol=${encodeURIComponent(symbol)}`,
    ),
  getRecentAnnouncements: (q?: string, limit = 50) =>
    request<Announcement[]>(
      `/announcements?limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
    ),
};
