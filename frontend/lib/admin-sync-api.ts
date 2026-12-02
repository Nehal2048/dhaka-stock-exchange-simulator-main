// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// Backend: backend/src/controllers/admin-sync.controller.ts (UML MarketSync, SyncSchedule)
import { request } from "./api";

// What a sync can bring in from DSE and the news API.
export const SYNC_PARTS = [
  "market",
  "companies",
  "announcements",
  "news",
] as const;
export type SyncPart = (typeof SYNC_PARTS)[number];

export interface MarketSync {
  id: number;
  trigger: "manual" | "schedule";
  status: "running" | "success" | "failed";
  parts: SyncPart[];
  startedBy: string | null;
  startedAt: string;
  finishedAt: string | null;
  sessionDate: string | null; // latest trading day it brought in
  quotesUpdated: number;
  summariesUpdated: number;
  companiesUpdated: number;
  announcementsAdded: number;
  newsAdded: number;
  error: string | null;
  warnings: string[];
}

// Automatic sync on DSE trading days (Sunday to Thursday) at each time, Dhaka time.
export interface SyncSchedule {
  enabled: boolean;
  times: string[]; // "HH:MM", earliest first, e.g. ["10:00", ..., "15:00"]
}

export interface SyncStatus {
  lastSuccessAt: string | null;
  latestSessionDate: string | null;
  companiesTracked: number;
  running: boolean;
  schedule: SyncSchedule;
  nextRunAt: string | null; // next scheduled sync, when the schedule is on
  runs: MarketSync[];
}

export const adminSyncApi = {
  getStatus: () => request<SyncStatus>("/admin/sync"),
  // Starts a sync; it keeps running on the server after this answers.
  runNow: (parts: SyncPart[], addSymbols: string[] = []) =>
    request<MarketSync>("/admin/sync", { parts, addSymbols }),
  setSchedule: (schedule: SyncSchedule) =>
    request<SyncSchedule>("/admin/sync/schedule", schedule, "PUT"),
};
