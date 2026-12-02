// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// UML: MarketSync (one run) and SyncSchedule · Tables: market_syncs, market_sync_settings
// A sync upserts daily_quotes (key: symbol + session_date) and daily_market_summaries, so
// every page that reads prices (Features 4, 5, 8, 10, 12, 13, 18) shows the new data with
// no change on their side. After a successful sync it calls PriceAlertModel.checkAll()
// (Feature 18 · Tahmid).
// PLACEHOLDER: replace each "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One sync run (its row in the log).
export interface MarketSync {
  id: number;
  trigger: string; // 'manual', 'schedule' or 'upload' (CSV fallback)
  status: string; // 'running', 'success' or 'failed'
  startedBy: string | null; // admin's name for manual runs
  startedAt: string;
  finishedAt: string | null;
  sessionDate: string | null; // trading day that was synced
  quotesUpdated: number;
  error: string | null;
}

// Automatic sync: Sunday to Thursday at runAt (Dhaka time), after the market closes.
export interface SyncSchedule {
  enabled: boolean;
  runAt: string; // 'HH:MM'
}

export interface SyncStatus {
  lastSuccessAt: string | null;
  running: boolean;
  schedule: SyncSchedule;
  runs: MarketSync[]; // newest first
}

@Injectable()
export class MarketSyncModel {
  // Last successful sync, whether one is running, the schedule and the recent runs.
  async getStatus(): Promise<SyncStatus> {
    throw new NotImplementedException(
      'Market data sync is not built yet (Feature 7)',
    );
  }

  // UML run(): start a sync now. Only one sync can run at a time.
  async run(trigger: string, startedBy: string | null): Promise<MarketSync> {
    throw new NotImplementedException(
      'Market data sync is not built yet (Feature 7)',
    );
  }

  // UML SyncSchedule.update(enabled, runAt)
  async setSchedule(
    schedule: SyncSchedule,
    updatedBy: string,
  ): Promise<SyncSchedule> {
    throw new NotImplementedException(
      'Market data sync is not built yet (Feature 7)',
    );
  }
}
