// Feature 17: Admin Dashboard and User Management · Owner: Toha · Sprint 4
// API calls: lib/admin-api.ts · Admins only (linked from the profile menu for admins).
// Shows: overview numbers, the user list (search, change role, suspend), and the virtual
// starting capital for new accounts. Market data sync (Feature 7) stays at /admin/sync.
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Admin dashboard · DSE Simulator" };

export default function AdminDashboardPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Admin dashboard
        </h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          Manage users and simulator settings. Admins only.
        </p>
        <ComingSoon
          feature="Admin dashboard and user management"
          owner="Toha"
          sprint={4}
        />
      </main>
    </div>
  );
}
