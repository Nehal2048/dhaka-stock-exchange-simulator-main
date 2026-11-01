// Feature 1: User Authentication and Profile Management (profile part)
// Owner: Toha · Sprint 1 · API calls: lib/profile-api.ts
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Profile · DSE Simulator" };

export default function ProfilePage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Profile</h1>
        <ComingSoon feature="View and update your profile" owner="Toha" />
      </main>
    </div>
  );
}
