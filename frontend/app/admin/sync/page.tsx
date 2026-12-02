// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// API calls: lib/admin-sync-api.ts · Admins only (linked from the profile menu for admins).
// Shows: last successful sync, a "Sync now" button, the automatic schedule, and the log of
// recent runs with their errors.
import type { Metadata } from "next";
import { ComingSoon } from "../../components/coming-soon";
import { SiteHeader } from "../../components/site-header";

export const metadata: Metadata = { title: "Market data sync · DSE Simulator" };

export default function AdminSyncPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Market data sync
        </h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Bring in the latest prices and indices from the Dhaka Stock Exchange.
          Admins only.
        </p>
        <ComingSoon feature="DSE market data sync" owner="Nehal" sprint={3} />
      </main>
    </div>
  );
}
