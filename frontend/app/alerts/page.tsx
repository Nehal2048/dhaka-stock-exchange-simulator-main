// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// API calls: lib/alerts-api.ts · Shows: the user's alerts (target price, above/below,
// triggered or waiting), triggered ones first, with mark-as-read and delete. The bell in the
// site header (app/components/notification-bell.tsx) links here, and each company page has
// a form to create an alert (app/components/company-price-alert.tsx).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Price alerts · DSE Simulator" };

export default function AlertsPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Price alerts</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Get notified when a company reaches your target price.
        </p>
        <ComingSoon
          feature="Price alerts and notifications"
          owner="Tahmid"
          sprint={3}
        />
      </main>
    </div>
  );
}
