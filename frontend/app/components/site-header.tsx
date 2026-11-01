"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Logo } from "./auth-card";

// Shared top bar. All Sprint 1 links are already here so nobody needs to edit this file
// during the sprint. Ask the project manager to add links for later sprints.
const links = [
  { href: "/", label: "Companies" }, // Feature 3 · Tahmid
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
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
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
                className="text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {userName && (
            <span className="hidden text-zinc-600 md:inline dark:text-zinc-400">
              {userName}
            </span>
          )}
          <button
            onClick={logout}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
