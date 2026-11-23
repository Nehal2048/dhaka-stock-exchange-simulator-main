// Feature 9 · Toha. Authenticated transport only; no privileged database access.
import { ApiError } from "./api";
import { profileRequest } from "./profile-api";
import { captureSession, sessionIsCurrent } from "./session-lifecycle";
export type Period = "1D" | "1W" | "1M" | "1Y" | "all" | "custom";
export interface LedgerEntry {
  id: string;
  sourceId: string;
  sourceRank: number;
  date: string;
  kind: "cash" | "shares";
  type: string;
  category: string;
  symbol: string | null;
  quantity: string | null;
  amount: string | null;
  fee: string | null;
  price: string | null;
  total: string | null;
  realizedPnl: string | null;
  balanceAfter: string | null;
  reference: string;
  note: string | null;
  settlement: {
    status:
      "verified" | "missing" | "ambiguous" | "unavailable" | "inconsistent";
    tradeId: string | null;
    cashTransactionId: string | null;
    cashReferenceId: string | null;
    relatedRecordId: string | null;
    method: string;
  };
}
export interface LedgerFilter {
  period?: Period;
  kind?: "all" | "cash" | "shares";
  type?: string;
  symbol?: string;
  reference?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
}
export interface LedgerResponse {
  entries: LedgerEntry[];
  effective: {
    period: Period;
    anchor: string;
    from: string | null;
    until: string;
  };
  pagination: {
    limit: number;
    pageCursor: string;
    nextCursor: string | null;
    hasMore: boolean;
    totalCount: null;
  };
  consistency: string;
}
export interface LedgerRecord {
  entry: LedgerEntry;
  relatedEntry: LedgerEntry | null;
}
async function ledgerRequest<T>(path: string): Promise<T> {
  const ticket = captureSession();
  try {
    const result = await profileRequest<T>(path);
    if (!sessionIsCurrent(ticket))
      throw new ApiError("Session changed. Reload your ledger.", 401);
    return result;
  } catch (error) {
    if (
      sessionIsCurrent(ticket) &&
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
  getLedger(filter: LedgerFilter = {}): Promise<LedgerResponse> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter))
      if (value !== undefined && value !== "") params.set(key, String(value));
    return ledgerRequest<LedgerResponse>(
      "/ledger" + (params.size ? "?" + params : ""),
    );
  },
  getRecord(id: string): Promise<LedgerRecord> {
    return ledgerRequest<LedgerRecord>("/ledger/" + encodeURIComponent(id));
  },
};
