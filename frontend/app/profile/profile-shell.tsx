"use client";
import Link from "next/link";
import { PrivateAvatar } from "./private-avatar";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { type User } from "@/lib/api";
import { useAccountProfile } from "./use-account-profile";
import { SiteHeader } from "../components/site-header";
import "./profile.css";
import { accountInter, accountEditorial } from "./account-fonts";
import { OverviewCashHistory } from "../wallet/wallet-history-chart";
export const card =
  "account-card rounded-2xl border border-border bg-surface p-5 sm:p-6";
export const input =
  "account-input w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-foreground";
export const button =
  "account-button rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50";
const links = [
  ["/profile", "Overview"],
  ["/wallet", "Virtual wallet"],
  ["/profile/edit", "Edit profile"],
  ["/profile/security", "Security & MFA"],
];
export function ProfileShell({
  title,
  children,
}: {
  title: string;
  children: (user: User, reload: () => Promise<void>) => ReactNode;
}) {
  const pathname = usePathname();
  const { user, error, load } = useAccountProfile();
  const navigation = links.map(([href, label]) => (
    <Link
      key={href}
      href={href}
      aria-current={
        (href === "/wallet" ? pathname.startsWith(href) : pathname === href)
          ? "page"
          : undefined
      }
    >
      {label}
    </Link>
  ));
  return (
    <div
      className={`flex min-h-screen flex-col bg-background dse-account ${accountInter.variable} ${accountEditorial.variable}`}
    >
      <SiteHeader userName={user?.name} />
      <aside className="account-sidebar">
        <Link href="/profile" className="desk-brand">
          D{" "}
          <span>
            DSE DESK<small>THE TRADING SIMULATOR</small>
          </span>
        </Link>
        <p className="sidebar-caption">YOUR WORKSPACE</p>
        <nav aria-label="Workspace">{navigation}</nav>
        <div className="sidebar-note">
          <strong>Built on clarity.</strong>
          <p>Every balance has a ledger entry. Every decision has a trace.</p>
        </div>
        <Link href="/">Back to companies</Link>
      </aside>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-7 sm:px-8 sm:py-10">
        <div className="account-heading">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-link">
            Your simulator account
          </p>
          <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">
            {title}
          </h1>
        </div>
        <nav
          aria-label="Account"
          className="account-navigation flex flex-wrap gap-1 border-b border-border pb-3 text-sm"
        >
          {navigation}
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
    <ProfileShell title="Your account, in perspective.">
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
            <section className={card}>
              <h2 className="font-semibold">Trading highlights</h2>
              <p className="mt-3 text-muted">No closed trades yet.</p>
              <p className="mt-1 text-sm text-muted">
                Recent and best realized trades will appear after settled trade
                data is integrated.
              </p>
            </section>
          </>
        );
      }}
    </ProfileShell>
  );
}
