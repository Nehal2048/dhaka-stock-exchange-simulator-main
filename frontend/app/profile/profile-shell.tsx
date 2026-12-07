"use client";
import Link from "next/link";
import { PrivateAvatar } from "./private-avatar";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { type User } from "@/lib/api";
import { useAccountProfile } from "./use-account-profile";
import { SiteHeader } from "../components/site-header";
import "./profile.css";
import { OverviewCashHistory } from "../wallet/wallet-history-chart";
import { TradingHighlights } from "../trades/trading-highlights";

// Same building blocks as the rest of the app (company page, directory, auth forms).
export const card = "rounded-xl border border-border bg-surface p-5 sm:p-6";
export const input =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";
export const button =
  "inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60";

const links = [
  ["/profile", "Overview"],
  ["/wallet", "Virtual wallet"],
  ["/portfolio", "Portfolio"], // Feature 8 · Nehal
  ["/portfolio/pnl", "P/L analysis"], // Feature 10 · Nehal
  ["/portfolio/summary", "Account summary"], // Feature 11 · Jubair
  ["/portfolio/import", "Import"], // Feature 15 · Nehal
  ["/trades", "Trades"],
  ["/ledger", "Ledger"], // Feature 9 · Toha
  ["/profile/edit", "Edit profile"],
  ["/profile/security", "Security & MFA"],
];

export function ProfileShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: (user: User, reload: () => Promise<void>) => ReactNode;
}) {
  const pathname = usePathname();
  const { user, error, load } = useAccountProfile();
  return (
    // `dse-account` scopes the layout rules in profile.css (wallet chart, avatar).
    <div className="dse-account flex flex-1 flex-col bg-background">
      <SiteHeader userName={user?.name} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && (
            <p className="mt-1 text-sm text-muted">{description}</p>
          )}
        </div>
        <nav
          aria-label="Account"
          className="inline-flex flex-wrap rounded-lg border border-border-strong p-0.5"
        >
          {links.map(([href, label]) => {
            const current =
              href === "/wallet"
                ? pathname.startsWith(href)
                : pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={`rounded-md px-3 py-1 text-sm transition ${
                  current
                    ? "bg-surface-muted font-medium text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {error ? (
          <div role="alert" className={card}>
            <p className="text-danger">{error}</p>
            <button onClick={load} className={`${button} mt-3`}>
              Try again
            </button>
          </div>
        ) : user ? (
          children(user, load)
        ) : (
          <p role="status">Loading your account…</p>
        )}
      </main>
    </div>
  );
}
export function ProfileOverview() {
  return (
    <ProfileShell
      title="Profile"
      description="Your account details, cash history and security status."
    >
      {(user) => {
        const fields = [
          !!user.firstName.trim(),
          !!user.lastName.trim(),
          !!user.phone?.trim(),
          !!user.location.trim(),
          user.emailVerified,
        ];
        const completion = fields.filter(Boolean).length * 20;
        return (
          <>
            <section className={`${card} flex flex-wrap items-center gap-5`}>
              {user.avatarUrl ? (
                <PrivateAvatar
                  src={user.avatarUrl}
                  alt="Your profile avatar"
                  width={80}
                  height={80}
                  className="h-20 w-20 rounded-full object-cover"
                />
              ) : (
                <div
                  aria-label="No avatar"
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-2xl text-primary-foreground"
                >
                  {(user.name || user.email).slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="flex-1">
                <h2 className="text-xl font-semibold">
                  {user.name || "Complete your profile"}
                </h2>
                <p className="break-all text-muted">{user.email}</p>
                <p className="mt-1 text-sm">
                  {user.emailVerified
                    ? "Email verified"
                    : "Email awaiting verification"}{" "}
                  · {user.role}
                </p>
              </div>
              <Link href="/profile/edit" className={button}>
                Edit profile
              </Link>
            </section>
            <div className="grid gap-5 md:grid-cols-2">
              <section className={card}>
                <h2 className="mb-4 font-semibold">Account details</h2>
                <dl className="space-y-4">
                  <div>
                    <dt className="text-sm text-muted">Phone</dt>
                    <dd>{user.phone || "Not added"}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">Location</dt>
                    <dd>{user.location || "Not added"}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">
                      Last sign-in recorded by Supabase
                    </dt>
                    <dd>
                      {user.lastSignInAt
                        ? new Date(user.lastSignInAt).toLocaleString()
                        : "Unavailable"}
                    </dd>
                  </div>
                </dl>
              </section>
              <section className={card}>
                <h2 className="font-semibold">
                  Profile completion · {completion}%
                </h2>
                <progress
                  className="my-4 h-3 w-full accent-primary"
                  value={completion}
                  max={100}
                >
                  {completion}%
                </progress>
                <p className="text-sm text-muted">
                  Based on first name, last name, phone, location and verified
                  email. Each contributes 20%.
                </p>
                <Link
                  href="/profile/security"
                  className="mt-5 inline-block text-link"
                >
                  Manage password and authenticator →
                </Link>
              </section>
            </div>
            <OverviewCashHistory />
            <TradingHighlights />
          </>
        );
      }}
    </ProfileShell>
  );
}
