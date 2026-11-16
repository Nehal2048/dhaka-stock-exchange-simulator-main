// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// UML: Announcement (Company *-- Announcement : announces) · Table: announcements
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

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
    throw new NotImplementedException(
      'Announcements are not built yet (Feature 14)',
    );
  }

  // Latest announcements across all companies, optionally matching a search (news page).
  async findRecent(limit = 50, search?: string): Promise<Announcement[]> {
    throw new NotImplementedException(
      'Announcements are not built yet (Feature 14)',
    );
  }
}
