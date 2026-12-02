"use client";

// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// API calls: lib/portfolio-api.ts (portfolioApi.getPnl) · UML Portfolio + PnlPoint.
// Shows: realized and unrealized P/L, P/L %, total securities cost and market value,
// P/L per company (including companies sold completely) and a P/L-over-time chart.
import { ComingSoon } from "../../components/coming-soon";
import { ProfileShell } from "../../profile/profile-shell";

export function PnlView() {
  return (
    <ProfileShell
      title="P/L analysis"
      description="Your realized and unrealized profit and loss, per company and over time."
    >
      {() => (
        <ComingSoon
          feature="Portfolio profit and loss analysis"
          owner="Nehal"
          sprint={3}
        />
      )}
    </ProfileShell>
  );
}
