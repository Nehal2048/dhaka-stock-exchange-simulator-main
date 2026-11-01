// Feature 2: Virtual Wallet and Account Management
// Owner: Toha · Sprint 1 · API calls: lib/wallet-api.ts
import type { Metadata } from "next";
import { ComingSoon } from "../components/coming-soon";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Wallet · DSE Simulator" };

export default function WalletPage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Wallet</h1>
        <ComingSoon feature="Virtual wallet and cash history" owner="Toha" />
      </main>
    </div>
  );
}
