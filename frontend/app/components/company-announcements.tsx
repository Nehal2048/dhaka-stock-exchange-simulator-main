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
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">Announcements</h2>
        {!loading && !error && announcements.length > 0 && (
          <span className="text-xs text-muted">
            {announcements.length} · newest first
          </span>
        )}
      </div>
      {loading ? (
        <p className="text-muted text-sm">Loading announcements...</p>
      ) : error ? (
        <p className="text-danger text-sm">Failed to load announcements.</p>
      ) : announcements.length > 0 ? (
        // Fixed height with its own scrollbar, so a long list doesn't stretch the page.
        <ul
          tabIndex={0}
          aria-label={`${symbol} announcements`}
          className="max-h-[28rem] space-y-4 overflow-y-auto overscroll-contain rounded-lg pr-3 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {announcements.map((a) => (
            <li key={a.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
              <div className="text-xs text-muted mb-1">
                {new Date(a.publishedOn).toLocaleDateString()}
              </div>
              <h3 className="font-medium text-foreground mb-1">{a.title}</h3>
              <p className="text-sm text-muted break-words">
                <LinkedText text={a.body} />
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">No announcements found for {symbol}.</p>
      )}
    </section>
  );
}

// Web addresses written in an announcement (http://…, https://… or www.…).
const URL_PATTERN = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;

// Shows the text with any web address in it as a clickable link (opens in a new tab).
function LinkedText({ text }: { text: string }) {
  return text.split(URL_PATTERN).map((part, i) => {
    if (i % 2 === 0) return part; // plain text between links
    // Sentence punctuation right after an address isn't part of it.
    const url = part.replace(/[.,;:!?)\]]+$/, "");
    const rest = part.slice(url.length);
    const href = url.toLowerCase().startsWith("www.") ? `https://${url}` : url;
    return (
      <span key={i}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-link underline-offset-2 hover:underline"
        >
          {url}
        </a>
        {rest}
      </span>
    );
  });
}
