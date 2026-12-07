// Feature 19: Mutual Funds and ETFs Information Directory · Owner: Tahmid · Sprint 4
// API calls: lib/funds-api.ts · Shows: every mutual fund and ETF with its manager, NAV, market price,
// discount/premium to NAV and expense ratio, searchable and filterable by type. A page per
// fund (/funds/[symbol]) with its NAV history is yours to add (copy the company page pattern).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Funds · DSE Simulator" };

export default function FundsPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Funds</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Mutual funds and ETFs listed on the Dhaka Stock Exchange.
        </p>
        <ComingSoon
          feature="Mutual funds and ETFs directory"
          owner="Tahmid"
          sprint={4}
        />
      </main>
    </div>
  );
}
