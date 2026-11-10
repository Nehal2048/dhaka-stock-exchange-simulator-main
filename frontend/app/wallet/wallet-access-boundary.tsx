"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useWalletAccess } from "./use-wallet-access";
export function WalletAccessBoundary({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  const security = useWalletAccess();
  if (security.access?.allowed) return <>{children}</>;
  if (security.checking)
    return (
      <section
        className="account-card rounded-2xl border border-border bg-surface p-6"
        role="status"
      >
        Checking wallet access...
      </section>
    );
  const needsSetup = security.access?.enrollmentRequired;
  return (
    <section
      className="account-card wallet-mfa-card rounded-2xl border border-border bg-surface p-6 sm:p-9"
      aria-label="Wallet security verification"
    >
      <div className="wallet-mfa-emblem" aria-hidden="true">
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z" />
          <path d="m8 12 3 3 5-6" />
        </svg>
      </div>
      <p className="chart-kicker mt-5">A PRIVATE MOMENT</p>
      <h2 className="wallet-mfa-title">
        {needsSetup ? "Secure your wallet." : "Verify your authenticator."}
      </h2>
      <p className="mt-3 text-sm text-muted">
        {needsSetup
          ? "Your account policy requires an authenticator before wallet access. Set it up on Security & MFA."
          : "Enter the current six-digit code from Microsoft Authenticator to unlock your wallet for this session."}
      </p>
      {security.error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {security.error}
        </p>
      )}
      {compact && security.access?.requiresMfa ? (
        <Link
          href="/wallet"
          className="mt-5 inline-block rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
        >
          Verify to view wallet history
        </Link>
      ) : needsSetup ? (
        <Link
          href="/profile/security"
          className="mt-5 inline-block rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
        >
          Open Security & MFA
        </Link>
      ) : security.access?.requiresMfa ? (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void security.verify();
          }}
        >
          {security.access.factors.length > 1 && (
            <div>
              <label htmlFor="wallet-mfa-factor" className="text-sm">
                Authenticator
              </label>
              <select
                id="wallet-mfa-factor"
                className="account-input mt-2 w-full rounded-lg border border-border-strong bg-surface px-3 py-3"
                value={security.factor}
                onChange={(e) => security.setFactor(e.target.value)}
                disabled={security.pending}
              >
                {security.access.factors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.friendlyName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="wallet-mfa-code" className="text-sm font-medium">
              Authenticator code
            </label>
            <input
              id="wallet-mfa-code"
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              minLength={6}
              required
              className="account-input wallet-mfa-code mt-2 w-full rounded-lg border border-border-strong bg-surface px-4 py-3"
              value={security.code}
              onChange={(e) =>
                security.setCode(e.target.value.replace(/[^0-9]/g, ""))
              }
              disabled={security.pending}
              aria-describedby="wallet-mfa-help"
            />
            <p id="wallet-mfa-help" className="mt-2 text-xs text-muted">
              Your balance and transactions stay hidden until verification
              succeeds.
            </p>
          </div>
          <button
            type="submit"
            disabled={security.pending}
            className="account-button w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {security.pending ? "Verifying..." : "Verify and open wallet"}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => void security.check()}
          className="mt-5 rounded-lg border border-border-strong px-4 py-2 text-sm"
        >
          Retry security check
        </button>
      )}
      <Link href="/profile" className="mt-5 inline-block text-sm text-link">
        Back to account
      </Link>
    </section>
  );
}
