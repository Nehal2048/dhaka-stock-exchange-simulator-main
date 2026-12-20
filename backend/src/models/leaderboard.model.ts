import { Injectable } from '@nestjs/common';
import { DomainError } from '../domain-error';
import { supabase } from '../config';
import { PortfolioModel } from './portfolio.model';
import { round } from './quote.model';

export const LEADERBOARD_SORTS = ['returnPct', 'totalPnl', 'portfolioValue'] as const;
export type LeaderboardSort = (typeof LEADERBOARD_SORTS)[number];

export interface LeaderboardEntry {
  rank: number;
  name: string;
  returnPct: number | null;
  totalPnl: number | null;
  portfolioValue: number;
  isMe: boolean;
}

export interface Leaderboard {
  sortedBy: LeaderboardSort;
  status: 'ready' | 'unavailable';
  dataQuality: 'complete' | 'realizedPnlTruncated';
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  meStatus: 'ranked' | 'ineligible' | 'unranked';
  updatedAt: string;
}

type Candidate = { id: string; name: string };
type Valuation = {
  candidate: Candidate;
  metrics: Omit<LeaderboardEntry, 'rank' | 'name' | 'isMe'>;
};

const candidatePageSize = 200;
const portfolioConcurrency = 6;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

@Injectable()
export class LeaderboardModel {
  constructor(private readonly portfolio: PortfolioModel) {}

  async getLeaderboard(viewerId: string, sort: LeaderboardSort, limit: number): Promise<Leaderboard> {
    try {
      const candidates = await this.candidates();
      const valuations: Valuation[] = [];
      // Settle each bounded batch before starting the next, including on failure.
      for (let start = 0; start < candidates.length; start += portfolioConcurrency) {
        const batch = await Promise.allSettled(
          candidates.slice(start, start + portfolioConcurrency).map(candidate => this.value(candidate)),
        );
        for (const result of batch) {
          if (result.status === 'rejected') throw result.reason;
          valuations.push(result.value);
        }
      }
      const truncated = valuations.some(row => row.metrics.returnPct === null);
      const eligible = candidates.some(candidate => candidate.id === viewerId);

      if (truncated && sort !== 'portfolioValue') {
        return { sortedBy: sort, updatedAt: new Date().toISOString(), status: 'unavailable', dataQuality: 'realizedPnlTruncated',
          entries: [], me: null, meStatus: eligible ? 'unranked' : 'ineligible' };
      }

      valuations.sort((a, b) =>
        b.metrics[sort]! - a.metrics[sort]! || (a.candidate.id < b.candidate.id ? -1 : 1));
      const entries: LeaderboardEntry[] = [];
      let me: LeaderboardEntry | null = null;
      let previous: number | null = null;
      let rank = 0;
      for (const [index, row] of valuations.entries()) {
        if (row.metrics[sort] !== previous) rank = index + 1;
        previous = row.metrics[sort];
        const isMe = row.candidate.id === viewerId;
        const entry = { rank, name: row.candidate.name, ...row.metrics, isMe };
        if (index < limit) entries.push(entry);
        if (isMe) me = entry;
      }
      return { sortedBy: sort, updatedAt: new Date().toISOString(), status: 'ready', dataQuality: truncated ? 'realizedPnlTruncated' : 'complete',
        entries, me, meStatus: me ? 'ranked' : 'ineligible' };
    } catch {
      throw new DomainError('unavailable', 'Leaderboard is temporarily unavailable');
    }
  }

  private async candidates(): Promise<Candidate[]> {
    const client = supabase();
    const candidates: Candidate[] = [];
    const asOf = new Date().toISOString();
    let after: string | null = null;
    while (true) {
      const { data, error }: { data: unknown; error: unknown } = await client.rpc('f16_leaderboard_candidates', {
        p_after: after, p_as_of: asOf, p_limit: candidatePageSize,
      });
      if (error || !Array.isArray(data) || data.length > candidatePageSize) {
        throw new Error('Invalid candidate page');
      }
      // A configured PostgREST cap may be smaller than the requested page.
      if (data.length === 0) return candidates;
      for (const row of data as Candidate[]) {
        if (!row || typeof row.id !== 'string' || !uuid.test(row.id) ||
            (after !== null && row.id <= after) || typeof row.name !== 'string' || !row.name.trim()) {
          throw new Error('Invalid candidate');
        }
        candidates.push({ id: row.id, name: row.name });
        after = row.id;
      }
    }
  }

  private async value(candidate: Candidate): Promise<Valuation> {
    const source = await this.portfolio.getPortfolio(candidate.id, { verifySource: true });
    const { returnPct, totalEquity, realizedPnl, unrealizedPnl, realizedPnlComplete } = source;
    const totalPnl = round(realizedPnl + unrealizedPnl);
    if (typeof realizedPnlComplete !== 'boolean' ||
        ![returnPct, totalEquity, realizedPnl, unrealizedPnl, totalPnl].every(Number.isFinite)) {
      throw new Error('Invalid portfolio valuation');
    }
    return { candidate, metrics: { portfolioValue: totalEquity,
      returnPct: realizedPnlComplete ? returnPct : null, totalPnl: realizedPnlComplete ? totalPnl : null } };
  }
}
