"use client";

// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// API calls: lib/news-api.ts (newsApi.getAnnouncements) · UML Company *-- Announcement.
// This company's announcements, shown on its page (already placed in company-details.tsx).
// Build the feature inside this component so the company page file doesn't need editing.
import { ComingSoon } from "./coming-soon";

export function CompanyAnnouncements({ symbol }: { symbol: string }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">Announcements</h2>
      <ComingSoon
        feature={`${symbol} announcements`}
        owner="Tahmid"
        sprint={2}
      />
    </section>
  );
}
