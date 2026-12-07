"use client";

// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair · Sprint 4
// API calls: lib/account-summary-api.ts · UML Portfolio + Wallet.
// Shows: total equity, ledger / available / reserved balance, purchase power, marginable
// equity, debt and debt ratio, and how equity splits between shares and cash.
import { ComingSoon } from "../../components/coming-soon";
import { ProfileShell } from "../../profile/profile-shell";

export function SummaryView() {
  return (
    <ProfileShell
      title="Account summary"
      description="Your equity, balances and purchase power in one place."
    >
      {() => (
        <ComingSoon
          feature="Portfolio equity and account summary"
          owner="Jubair"
          sprint={4}
        />
      )}
    </ProfileShell>
  );
}
