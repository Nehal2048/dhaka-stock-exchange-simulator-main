"use client";

// Feature 9: Transaction History and Ledger · Owner: Toha · Sprint 2
// API calls: lib/ledger-api.ts · UML WalletTransaction (cash) + Order (shares), combined.
// Shows: executed trades, deposits, withdrawals, commission, cash and share movements,
// filterable by type, company and date.
import { ComingSoon } from "../components/coming-soon";
import { ProfileShell } from "../profile/profile-shell";

export function LedgerView() {
  return (
    <ProfileShell
      title="Ledger"
      description="Every cash and share movement on your account."
    >
      {() => (
        <ComingSoon
          feature="Transaction history and ledger"
          owner="Toha"
          sprint={2}
        />
      )}
    </ProfileShell>
  );
}
