"use client";

// Home dashboard (shared layout, project manager). Each section is its own file so the
// owners fill them in without touching this one:
//   Market overview  -> components/dashboard-market-overview.tsx (Feature 4 · Jubair)
//   My holdings      -> components/dashboard-holdings.tsx        (Feature 8 · Jubair)
//   My watchlist     -> components/dashboard-watchlist.tsx       (Feature 12 · Jubair)
// The full company list lives at /companies (Feature 3 · Tahmid).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, readLinkParams, token, type User } from "@/lib/api";
import { profileRequest } from "@/lib/profile-api";
import { captureSession, sessionIsCurrent, waitForGuestSession } from "@/lib/session-lifecycle";
import { DashboardHoldings } from "./components/dashboard-holdings";
import { DashboardMarketOverview } from "./components/dashboard-market-overview";
import { DashboardWatchlist } from "./components/dashboard-watchlist";
import { SiteHeader } from "./components/site-header";

export function Dashboard() {
  const router = useRouter();
  const dashboard = useRef<HTMLDivElement>(null);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Runs again whenever the dashboard is shown (Next keeps this page's state while you
  // visit /login), so a fresh login is always picked up.
  useEffect(() => {
    // A server redirect from a previously signed-in email-link recipient keeps the fragment.
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.get("type") === "recovery") {
      location.replace("/reset-password" + location.hash);
      return;
    }
    const linkToken = hash.get("access_token");
    if (linkToken) {
      readLinkParams();
      token.set(linkToken);
      const refreshToken = hash.get("refresh_token");
      if (refreshToken) localStorage.setItem("dse.refreshToken", refreshToken);
      else localStorage.removeItem("dse.refreshToken");
    }
    let request: AbortController | undefined;
    let active = true;
    function check() {
      if (!active) return;
      request?.abort();
      if (!token.get()) {
        router.replace("/login");
        return;
      }
      const controller = new AbortController();
      request = controller;
      const session = captureSession();
      const current = () => active && !controller.signal.aborted && sessionIsCurrent(session);
      void profileRequest<User>("/auth/me", undefined, "GET", controller.signal)
        .then((me) => {
          if (!current()) return;
          setUser(me);
          setError(null);
          if (dashboard.current) dashboard.current.hidden = false;
        })
        .catch(async (err: unknown) => {
          if (!current()) return;
          setUser(null);
          if (err instanceof ApiError && err.status === 401) {
            token.clear();
            localStorage.removeItem("dse.refreshToken");
            const cleared = captureSession();
            await waitForGuestSession();
            if (active && !controller.signal.aborted && sessionIsCurrent(cleared)) router.replace("/login");
          } else {
            setError(err instanceof Error ? err.message : "Couldn't load your account");
            if (dashboard.current) dashboard.current.hidden = false;
          }
        });
    }

    function conceal() {
      request?.abort();
      if (dashboard.current) dashboard.current.hidden = true;
    }

    function onRestore(event: PageTransitionEvent) {
      if (event.persisted) check();
    }

    function onSessionChange(event: StorageEvent) {
      if (event.key === null || event.key === "dse.session.revision") {
        conceal();
        check();
      }
    }

    check();
    window.addEventListener("pagehide", conceal);
    window.addEventListener("pageshow", onRestore);
    window.addEventListener("storage", onSessionChange);
    return () => {
      active = false;
      request?.abort();
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("pageshow", onRestore);
      window.removeEventListener("storage", onSessionChange);
    };
  }, [router]);

  return (
    <div ref={dashboard} className="flex-1 bg-background">
      <SiteHeader userName={user?.name} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            Today&apos;s market, your shares and the stocks you follow.
          </p>
        </div>
        {/* The sections load only once the login is confirmed, and start fresh for each
            signed-in user (key), so none keeps a "Please log in" from before the login. */}
        {user ? (
          <div key={user.id} className="space-y-6">
            <DashboardMarketOverview />
            <div className="grid gap-6 lg:grid-cols-2">
              <DashboardHoldings />
              <DashboardWatchlist />
            </div>
          </div>
        ) : error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted">
            Loading your dashboard…
          </p>
        )}
      </main>
    </div>
  );
}
