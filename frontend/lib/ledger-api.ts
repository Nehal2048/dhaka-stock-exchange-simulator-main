// Feature 9: Transaction History and Ledger · Owner: Toha · Sprint 2
// Backend: backend/src/controllers/ledger.controller.ts
// UML: WalletTransaction (cash movements) + Order (share movements), combined.
import { ApiError } from "./api";
import { profileRequest } from "./profile-api";

export interface LedgerEntry {
  date: string;
  kind: "cash" | "shares";
  type: string;
  symbol: string | null;
  quantity: string | null;
  amount: string | null;
  fee: string | null;
  balanceAfter: string | null;
  reference: string;
  note: string | null;
}

export interface LedgerFilter {
  kind?: "cash" | "shares";
  symbol?: string;
  from?: string; // YYYY-MM-DD
  to?: string;
}

async function ledgerRequest<T>(path: string): Promise<T> {
  try {
    return await profileRequest<T>(path);
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.message.startsWith("WALLET_MFA_REQUIRED") &&
      typeof window !== "undefined"
    )
      window.dispatchEvent(new Event("dse:wallet-step-up-required"));
    throw error;
  }
}

export const ledgerApi = {
  getLedger: (filter: LedgerFilter = {}) => {
    const params = new URLSearchParams(
      Object.entries(filter).filter(([, v]) => v) as [string, string][],
    ).toString();
    return ledgerRequest<LedgerEntry[]>(`/ledger${params ? `?${params}` : ""}`);
  },
};
