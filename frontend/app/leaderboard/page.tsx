import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { LeaderboardView } from "./leaderboard-view";

export const metadata: Metadata = { title: "Leaderboard · DSE Simulator" };

export default function LeaderboardPage() {
  return <div className="flex flex-1 flex-col bg-background">
    <SiteHeader />
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Leaderboard</h1>
      <LeaderboardView />
    </main>
  </div>;
}
