// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// API calls: lib/news-api.ts (newsApi.getAnnouncements) · UML Company *-- Announcement.
// This company's announcements, shown on its page (already placed in company-details.tsx).
// Build the feature inside this component so the company page file doesn't need editing.

"use client";

import { useEffect, useState } from "react";
import { newsApi, Announcement } from "../../lib/news-api";

export function CompanyAnnouncements({ symbol }: { symbol: string }) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function fetchAnnouncements() {
      try {
        const data = await newsApi.getAnnouncements(symbol);
        setAnnouncements(data);
      } catch (err) {
        console.error(err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    fetchAnnouncements();
  }, [symbol]);

  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold text-foreground">Announcements</h2>
      {loading ? (
        <p className="text-muted text-sm">Loading announcements...</p>
      ) : error ? (
        <p className="text-danger text-sm">Failed to load announcements.</p>
      ) : announcements.length > 0 ? (
        <ul className="space-y-4">
          {announcements.map((a) => (
            <li key={a.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
              <div className="text-xs text-muted mb-1">
                {new Date(a.publishedOn).toLocaleDateString()}
              </div>
              <h3 className="font-medium text-foreground mb-1">{a.title}</h3>
              <p className="text-sm text-muted">{a.body}</p>
              {/* Overrides the database sourceUrl to guarantee a direct route to the official DSE profile */}
              <a 
                href={`https://www.dse.com.bd/company/${symbol}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-sm text-link hover:underline mt-2 inline-block"
              >
                View on official DSE website
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">No announcements found for {symbol}.</p>
      )}
    </section>
  );
}
