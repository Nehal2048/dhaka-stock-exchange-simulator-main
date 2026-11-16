// Feature 14: Market News and Company Announcements · Owner: Tahmid · Sprint 2
// API calls: lib/news-api.ts · Shows: searchable news articles (external API) and the
// latest company announcements. A company's own announcements appear on its page
// (app/components/company-announcements.tsx).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "News · DSE Simulator" };

export default function NewsPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          News &amp; announcements
        </h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Market news and company announcements, searchable.
        </p>
        <ComingSoon
          feature="Market news and company announcements"
          owner="Tahmid"
          sprint={2}
        />
      </main>
    </div>
  );
}
