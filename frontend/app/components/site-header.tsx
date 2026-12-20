"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "./auth-card";
import { NotificationBell } from "./notification-bell";
import { ProfileMenu } from "./profile-menu";

// Shared top bar. All links up to Sprint 4 are already here so nobody needs to edit this
// file during the sprint. Ask the project manager to add links for later sprints.
// Price alerts (Feature 18) are the bell on the right; Market data sync (Feature 7, admins)
// is in the profile menu.
const links = [
  { href: "/dashboard", label: "Dashboard" }, // Features 4, 8, 12 (see app/dashboard.tsx)
  { href: "/companies", label: "Companies" }, // Feature 3 · Tahmid
  { href: "/compare", label: "Compare" }, // Feature 13 · Jubair
  { href: "/watchlist", label: "Watchlist" }, // Feature 12 · Jubair
  { href: "/news", label: "News" }, // Feature 14 · Tahmid
  { href: "/funds", label: "Funds" }, // Feature 19 · Tahmid
  { href: "/portfolio", label: "Portfolio", also: ["/trades", "/ledger"] }, // Features 8, 10, 11, 15 (Trades & Ledger are in its tabs)
  { href: "/competitions", label: "Competitions" },
  { href: "/leaderboard", label: "Leaderboard" }, // Feature 16 · Toha
  { href: "/wallet", label: "Wallet" }, // Feature 2 · Toha
  { href: "/profile", label: "Profile" }, // Feature 1 · Toha
] as { href: string; label: string; also?: string[] }[];

// A tab is current on its own page and the pages under it (e.g. /companies/GP).
function isCurrent(pathname: string, link: (typeof links)[number]) {
  const under = (base: string) =>
    pathname === base || pathname.startsWith(`${base}/`);
  return under(link.href) || (link.also ?? []).some(under);
}

// The links, with the current tab highlighted (none while the address is unknown).
function NavLinks({ pathname }: { pathname: string | null }) {
  return links.map((link) => {
    const current = pathname !== null && isCurrent(pathname, link);
    return (
      <Link
        key={link.href}
        href={link.href}
        aria-current={current ? "page" : undefined}
        className={`whitespace-nowrap rounded-md px-3 py-1.5 transition ${
          current
            ? "bg-surface-muted font-medium text-foreground shadow-[inset_0_-2px_0_var(--primary)]"
            : "text-muted hover:bg-surface-muted hover:text-foreground"
        }`}
      >
        {link.label}
      </Link>
    );
  });
}

// Reads the address. On pages like /companies/[symbol] it is only known at request
// time, so this sits inside <Suspense> (Next.js would otherwise fail the build).
function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export function SiteHeader({ userName }: { userName?: string }) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6 xl:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Link
          href="/dashboard"
          aria-label="DSE Simulator home"
          className="flex w-fit items-center gap-2"
        >
          <Logo />
          <span className="hidden font-semibold tracking-tight sm:inline">
            DSE Simulator
          </span>
        </Link>
        <div className="flex items-center justify-end gap-2 xl:col-start-3 xl:row-start-1">
          {/* The bell reads the address too, so it also waits inside <Suspense>. */}
          <Suspense fallback={<span aria-hidden className="h-9 w-9" />}>
            <NotificationBell />
          </Suspense>
          <ProfileMenu userName={userName} />
        </div>
        <nav
          aria-label="Main navigation"
          className="col-span-2 flex min-w-0 flex-wrap gap-1 text-sm xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-center"
        >
          <Suspense fallback={<NavLinks pathname={null} />}>
            <CurrentNavLinks />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}
