"use client";

// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// API calls: lib/alerts-api.ts (alertsApi.create) · UML User *-- PriceAlert --* Company.
// "Alert me when this company goes above / below a price" on its page (already placed in
// company-details.tsx). Build the feature inside this component so the company page file
// doesn't need editing.
import { ComingSoon } from "./coming-soon";

export function CompanyPriceAlert({ symbol }: { symbol: string }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">Price alert</h2>
      <ComingSoon
        feature={`Alert me about ${symbol}`}
        owner="Tahmid"
        sprint={3}
      />
    </section>
  );
}
