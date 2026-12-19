import type { Metadata } from "next";
import { SiteHeader } from "../components/site-header";
import { CompetitionView } from "./competition-view";

export const metadata: Metadata = { title: "Competitions · DSE Simulator" };

export default function CompetitionsPage() {
  return <div className="flex min-h-full flex-1 flex-col bg-background">
    <SiteHeader />
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Trading competitions</h1>
      <CompetitionView />
    </main>
  </div>;
}
