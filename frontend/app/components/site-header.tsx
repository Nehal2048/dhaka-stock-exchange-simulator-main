"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Logo } from "./auth-card";
import { ThemeToggle } from "./theme-toggle";

// Shared top bar. All Sprint 1 and Sprint 2 links are already here so nobody needs to edit
// this file during the sprint. Ask the project manager to add links for later sprints.
const links = [
  { href: "/", label: "Dashboard" }, // Features 4, 8, 12 (see app/dashboard.tsx)
  { href: "/companies", label: "Companies" }, // Feature 3 · Tahmid
  { href: "/watchlist", label: "Watchlist" }, // Feature 12 · Jubair
  { href: "/news", label: "News" }, // Feature 14 · Tahmid
  { href: "/portfolio", label: "Portfolio" }, // Feature 8 · Nehal (Trades & Ledger are in its tabs)
  { href: "/wallet", label: "Wallet" }, // Feature 2 · Toha
  { href: "/profile", label: "Profile" }, // Feature 1 · Toha
];

export function SiteHeader({ userName }: { userName?: string }) {
  const router = useRouter();

  function logout() {
    api.logout();
    router.replace("/login");
  }

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6 xl:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Link
          href="/"
          aria-label="DSE Simulator home"
          className="flex w-fit items-center gap-2"
        >
          <Logo />
          <span className="hidden font-semibold tracking-tight sm:inline">
            DSE Simulator
          </span>
        </Link>
        <div className="flex items-center justify-end gap-3 text-sm xl:col-start-3 xl:row-start-1">
          <ThemeToggle />
          {userName && (
            <span
              className="hidden max-w-28 truncate text-muted md:inline"
              title={userName}
            >
              {userName}
            </span>
          )}
          <button
            onClick={logout}
            className="shrink-0 whitespace-nowrap rounded-lg border border-border-strong px-3 py-1.5 font-medium transition hover:bg-surface-muted"
          >
            Log out
          </button>
        </div>
        <nav
          aria-label="Main navigation"
          className="col-span-2 flex min-w-0 flex-wrap gap-x-4 gap-y-2 text-sm xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-center"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="whitespace-nowrap rounded-sm text-muted hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
