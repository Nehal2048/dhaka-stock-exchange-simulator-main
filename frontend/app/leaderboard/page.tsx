// Feature 16: Leaderboard · Owner: Toha · Sprint 4
// API calls: lib/leaderboard-api.ts · Shows: users ranked by return %, total P/L or portfolio value,
// with your own row highlighted (and shown even when you are outside the top list).
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Leaderboard · DSE Simulator" };

export default function LeaderboardPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Leaderboard</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          How every trader in the simulator is doing.
        </p>
        <ComingSoon feature="Leaderboard" owner="Toha" sprint={4} />
      </main>
    </div>
  );
}
