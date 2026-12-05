// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// API calls: lib/news-api.ts · Shows: searchable news articles (external API) and the
// latest company announcements. A company's own announcements appear on its page
// (app/components/company-announcements.tsx).
"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SiteHeader } from "../components/site-header";
import { newsApi } from "../../lib/news-api";

function NewsContent() {
  const searchParams = useSearchParams();
  const query = searchParams.get("q") || "";

  const [newsArticles, setNewsArticles] = useState<any[]>([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState<any[]>([]);
  const [fetchError, setFetchError] = useState(false);
  const [loading, setLoading] = useState(true);
  
  const [visibleNewsCount, setVisibleNewsCount] = useState(5); 
  // State to track which announcement card is currently expanded
  const [expandedFilingId, setExpandedFilingId] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [newsData, announcementData] = await Promise.all([
          newsApi.search(query || "Dhaka Stock Exchange", 50), 
          newsApi.getRecentAnnouncements(query, 20)
        ]);
        setNewsArticles(newsData);
        setRecentAnnouncements(announcementData);
        setFetchError(false);
      } catch (error) {
        console.error(error);
        setFetchError(true);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [query]);

  // Toggles the expansion state when a card is clicked
  const toggleFiling = (id: string) => {
    setExpandedFilingId(prev => (prev === id ? null : id));
  };

  return (
    <div className="flex flex-1 flex-col bg-background min-h-screen">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">News & Announcements</h1>
          <p className="text-muted mt-2">Latest market updates and official company filings.</p>
        </header>

        <form className="bg-surface p-4 rounded-lg border border-border mb-8 flex gap-4" action="/news" method="GET">
          <input 
            type="text" 
            name="q"
            placeholder="Search for companies, sectors, or topics..." 
            defaultValue={query}
            className="flex-1 bg-background border border-border-strong rounded p-2 text-foreground"
          />
          <button type="submit" className="bg-primary text-primary-foreground hover:bg-primary-hover px-6 py-2 rounded font-medium transition-colors">
            Search
          </button>
        </form>

        {loading ? (
          <div className="text-center p-10 text-muted">Loading market data...</div>
        ) : fetchError ? (
          <div className="bg-danger-bg border border-danger-border text-danger p-4 rounded-lg">
            Failed to load data. Ensure your backend server is running and database is connected.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Left Column: General News */}
            <div className="lg:col-span-2">
              <h2 className="text-xl font-semibold mb-4 text-foreground border-b border-border pb-2">Market News</h2>
              {newsArticles.length > 0 ? (
                <div className="space-y-6">
                  {newsArticles.slice(0, visibleNewsCount).map((article: any, index: number) => (
                    <article key={article.id || index} className="bg-surface border border-border rounded-lg overflow-hidden flex flex-col sm:flex-row">
                      {article.imageUrl && (
                        <div className="sm:w-48 h-48 sm:h-auto bg-surface-muted shrink-0">
                          <img src={article.imageUrl} alt={article.title} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="p-4 flex flex-col flex-1">
                        <div className="text-xs text-muted mb-2 flex justify-between">
                          <span className="font-medium">{article.source}</span>
                          <span>{new Date(article.publishedAt).toLocaleDateString()}</span>
                        </div>
                        <h3 className="font-semibold text-lg mb-2">
                          <a href={article.url} target="_blank" rel="noopener noreferrer" className="text-foreground hover:text-link transition-colors">
                            {article.title}
                          </a>
                        </h3>
                        {article.summary && (
                          <p className="text-sm text-muted line-clamp-3">{article.summary}</p>
                        )}
                      </div>
                    </article>
                  ))}
                  
                  {newsArticles.length > visibleNewsCount && (
                    <div className="pt-4 text-center">
                      <button 
                        onClick={() => setVisibleNewsCount(prev => prev + 5)}
                        className="bg-surface-muted hover:bg-surface text-foreground border border-border px-6 py-2 rounded-md font-medium transition-colors"
                      >
                        View More News
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-muted p-8 text-center border border-border rounded-lg bg-surface">No market news found.</p>
              )}
            </div>

            {/* Right Column: Company Announcements */}
            <div>
              <h2 className="text-xl font-semibold mb-4 text-foreground border-b border-border pb-2">Recent Filings</h2>
              {recentAnnouncements.length > 0 ? (
                <div className="space-y-4">
                  {recentAnnouncements.map((announcement: any) => (
                    <div 
                      key={announcement.id} 
                      onClick={() => toggleFiling(announcement.id)}
                      className="bg-surface border border-border rounded-lg p-4 hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <div className="flex justify-between items-center mb-2">
                        <span className="bg-primary/10 text-primary border border-primary/20 text-xs font-bold px-2 py-1 rounded">
                          {announcement.symbol}
                        </span>
                        <span className="text-xs text-muted">
                          {new Date(announcement.publishedOn).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="font-medium text-foreground text-sm mb-2">{announcement.title}</h3>
                      
                      {/* Dynamically removes the line-clamp if the ID matches the expanded state */}
                      <p className={`text-xs text-muted ${expandedFilingId === announcement.id ? '' : 'line-clamp-2'}`}>
                        {announcement.body}
                      </p>
                      
                      {/* The DSE link ONLY renders when the card is expanded */}
                      {expandedFilingId === announcement.id && (
                        <div className="mt-3 pt-3 border-t border-border flex justify-between items-center">
                          <span className="text-xs text-muted italic">Showing full announcement</span>
                          <a 
                            href={`https://www.dse.com.bd/company/${announcement.symbol}`} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-xs text-link hover:underline"
                            onClick={(e) => e.stopPropagation()} // Prevents the click from collapsing the card
                          >
                            View on DSE
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted p-8 text-center border border-border rounded-lg bg-surface">No recent announcements found.</p>
              )}
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

export default function NewsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen text-muted">Loading News & Announcements...</div>}>
      <NewsContent />
    </Suspense>
  );
}