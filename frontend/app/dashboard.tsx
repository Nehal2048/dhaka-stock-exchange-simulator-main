"use client";

// Home dashboard (shared layout, project manager). Each section is its own file so the
// owners fill them in without touching this one:
//   Market overview  -> components/dashboard-market-overview.tsx (Feature 4 · Jubair)
//   My holdings      -> components/dashboard-holdings.tsx        (Feature 8 · Jubair)
//   My watchlist     -> components/dashboard-watchlist.tsx       (Feature 12 · Jubair)
// The full company list lives at /companies (Feature 3 · Tahmid).
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, token, type User } from "@/lib/api";
import { DashboardHoldings } from "./components/dashboard-holdings";
import { DashboardMarketOverview } from "./components/dashboard-market-overview";
import { DashboardWatchlist } from "./components/dashboard-watchlist";
import { SiteHeader } from "./components/site-header";

export function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    api
      .me()
      .then(setUser)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace("/login");
        }
      });
  }, [router]);

  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader userName={user?.name} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            Today&apos;s market, your shares and the stocks you follow.
          </p>
        </div>
        <DashboardMarketOverview />
        <div className="grid gap-6 lg:grid-cols-2">
          <DashboardHoldings />
          <DashboardWatchlist />
        </div>
      </main>
    </div>
  );
}
