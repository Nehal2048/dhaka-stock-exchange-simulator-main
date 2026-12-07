"use client";

// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
// API calls: lib/portfolio-import-api.ts · UML PortfolioImport *-- ImportedHolding.
// Shows: upload a broker statement (PDF), review and correct the holdings and cash that were
// read from it, then confirm to set up the account with them.
import { ComingSoon } from "../../components/coming-soon";
import { ProfileShell } from "../../profile/profile-shell";

export function ImportView() {
  return (
    <ProfileShell
      title="Import portfolio"
      description="Start your simulator account from your real broker statement."
    >
      {() => (
        <ComingSoon
          feature="Portfolio import from a PDF statement"
          owner="Nehal"
          sprint={4}
        />
      )}
    </ProfileShell>
  );
}
