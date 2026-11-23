export interface LedgerEntry {
  id: string;
  sourceId: string;
  date: string;
  kind: 'cash' | 'shares';
  sourceRank: number;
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
      'verified' | 'missing' | 'ambiguous' | 'unavailable' | 'inconsistent';
    tradeId: string | null;
    cashTransactionId: string | null;
    cashReferenceId: string | null;
    relatedRecordId: string | null;
    method: string;
  };
}
export interface LedgerQuery {
  period: '1D' | '1W' | '1M' | '1Y' | 'all' | 'custom';
  kind: 'all' | 'cash' | 'shares';
  type: string | null;
  symbol: string | null;
  reference: string | null;
  from: string | null;
  to: string | null;
  limit: number;
  cursor?: string;
}
export interface LedgerEffective {
  period: LedgerQuery['period'];
  anchor: string;
  from: string | null;
  until: string;
}
export interface LedgerKey {
  date: string;
  rank: number;
  id: string;
}
export interface LedgerPage {
  entries: LedgerEntry[];
  effective: LedgerEffective;
  hasMore: boolean;
}
