// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// Backend: backend/src/controllers/admin-sync.controller.ts (UML MarketSync, SyncSchedule)
import { request } from "./api";

export interface MarketSync {
  id: number;
  trigger: "manual" | "schedule" | "upload";
  status: "running" | "success" | "failed";
  startedBy: string | null;
  startedAt: string;
  finishedAt: string | null;
  sessionDate: string | null;
  quotesUpdated: number;
  error: string | null;
}

export interface SyncSchedule {
  enabled: boolean;
  runAt: string; // "HH:MM", Dhaka time
}

export interface SyncStatus {
  lastSuccessAt: string | null;
  running: boolean;
  schedule: SyncSchedule;
  runs: MarketSync[];
}

export const adminSyncApi = {
  getStatus: () => request<SyncStatus>("/admin/sync"),
  runNow: () => request<MarketSync>("/admin/sync", undefined, "POST"),
  setSchedule: (schedule: SyncSchedule) =>
    request<SyncSchedule>("/admin/sync/schedule", schedule, "PUT"),
};
