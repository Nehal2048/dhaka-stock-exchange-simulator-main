// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: Announcement (Company *-- Announcement : announces) · Table: announcements
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { supabase } from '../config';

export interface Announcement {
  id: string;
  symbol: string;
  title: string;
  body: string;
  publishedOn: string;
  sourceUrl: string | null;
}

@Injectable()
export class AnnouncementModel {
  // One company's announcements, newest first (company page).
  async findBySymbol(symbol: string): Promise<Announcement[]> {
    const { data, error } = await supabase()
      .from('announcements')
      .select('*')
      .eq('symbol', symbol)
      .order('published_on', { ascending: false }); // FIXED: using database column name

    if (error) {
      console.error('Supabase query error:', error.message);
      throw new InternalServerErrorException('Failed to fetch company announcements');
    }

    // Map database snake_case to frontend camelCase
    return data.map((item: any) => ({
      id: String(item.id),
      symbol: item.symbol,
      title: item.title,
      body: item.body,
      publishedOn: item.published_on,
      sourceUrl: item.source_url,
    }));
  }

  // Latest announcements across all companies, optionally matching a search (news page).
  async findRecent(limit = 50, search?: string): Promise<Announcement[]> {
    let query = supabase()
      .from('announcements')
      .select('*')
      .order('published_on', { ascending: false }) // FIXED: using database column name
      .limit(limit);

    if (search) {
      query = query.or(`symbol.ilike.%${search}%,title.ilike.%${search}%,body.ilike.%${search}%`);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query error:', error.message);
      throw new InternalServerErrorException('Failed to fetch recent announcements');
    }

    // Map database snake_case to frontend camelCase
    return data.map((item: any) => ({
      id: String(item.id),
      symbol: item.symbol,
      title: item.title,
      body: item.body,
      publishedOn: item.published_on,
      sourceUrl: item.source_url,
    }));
  }
}
