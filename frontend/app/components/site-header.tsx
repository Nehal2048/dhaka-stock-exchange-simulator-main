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
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2">
            <Logo />
            <span className="hidden font-semibold tracking-tight sm:inline">
              DSE Simulator
            </span>
          </Link>
          <nav className="flex gap-4 text-sm">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-muted hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <ThemeToggle />
          {userName && (
            <span className="hidden text-muted md:inline">
              {userName}
            </span>
          )}
          <button
            onClick={logout}
            className="rounded-lg border border-border-strong px-3 py-1.5 font-medium transition hover:bg-surface-muted"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
