"use client";

// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// API calls: lib/comments-api.ts · UML User -- Comment --> Company.
// This company's discussion, shown on its page (already placed in company-details.tsx).
// Build the feature inside this component so the company page file doesn't need editing.
import { ComingSoon } from "./coming-soon";

export function CompanyComments({ symbol }: { symbol: string }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-semibold">Discussion</h2>
      <ComingSoon
        feature={`${symbol} discussion`}
        owner="Tahmid"
        sprint={3}
      />
    </section>
  );
}
