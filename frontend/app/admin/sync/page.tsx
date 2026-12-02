// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// Admins only (linked from the profile menu for admins). The page itself is sync-view.tsx.
import type { Metadata } from "next";
import { SyncView } from "./sync-view";

export const metadata: Metadata = { title: "Market data sync · DSE Simulator" };

export default function AdminSyncPage() {
  return <SyncView />;
}
