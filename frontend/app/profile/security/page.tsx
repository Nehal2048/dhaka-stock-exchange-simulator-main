"use client";
import Link from "next/link";
import { ProfileShell, button, card, input } from "../profile-shell";
import { useAccountSecurity } from "./use-account-security";
export default function SecurityPage() {
  const {
    status,
    factor,
    setFactor,
    secret,
    code,
    setCode,
    email,
    setEmail,
    message,
    error,
    pending,
    removing,
    needsSignIn,
    loadAuthenticators,
    enroll,
    verify,
    requestEmailChange,
    canStartRemoval,
    removeAuthenticator,
  } = useAccountSecurity();
  return (
    <ProfileShell
      title="Security & MFA"
      description="Manage your authenticator app, password and email."
    >
      {(user, reload) => (
        <>
          <p role="status" className="text-success">
            {message}
          </p>
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <section className={`${card} space-y-4`}>
            <h2 className="text-lg font-semibold">Authenticator app</h2>
            <p className="text-sm text-muted">
              Use Microsoft Authenticator or another TOTP app. Administrative
              operations require an administrator role and an AAL2 session.
            </p>
            <p>
              Current session:{" "}
              {needsSignIn
                ? "Sign-in required"
                : (status?.assurance?.currentLevel ?? user.aal)}
            </p>
            <p className="text-sm text-muted">
              Load your authenticators to inspect live enrollment status.
              Removing a verified authenticator requires AAL2 and a code
              verified within the last ten minutes. Mandatory-MFA accounts
              cannot remove verified authenticators here.
            </p>
            <button
              disabled={pending || needsSignIn}
              className={button}
              onClick={loadAuthenticators}
            >
              Load authenticators
            </button>
            {status && (
              <>
                <p className="text-sm">
                  {status.factors.length
                    ? `${status.factors.length} authenticator(s)`
                    : "No authenticator enrolled"}
                </p>
                <label className="block text-sm">
                  Authenticator
                  <select
                    className={`${input} mt-2`}
                    value={factor}
                    onChange={(e) => setFactor(e.target.value)}
                  >
                    <option value="">Select authenticator</option>
                    {status.factors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.friendly_name || "Authenticator"} · {f.status}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <button
              disabled={
                pending || needsSignIn || !status || status.factors.length > 0
              }
              className="rounded-lg border border-border-strong px-4 py-2 disabled:opacity-50"
              onClick={enroll}
            >
              Set up authenticator
            </button>
            {secret && (
              <div className="rounded-lg bg-surface-muted p-4">
                <p className="text-sm">
                  In your authenticator, add an account manually using this
                  setup key. Keep it private, then verify a code below.
                </p>
                <code className="mt-3 block break-all select-all">
                  {secret}
                </code>
              </div>
            )}
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void verify(reload);
              }}
            >
              <label className="block text-sm">
                Six-digit code
                <input
                  className={`${input} mt-2`}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                />
              </label>
              <button
                className={button}
                disabled={pending || needsSignIn || !factor}
              >
                Verify authenticator
              </button>
            </form>
            <button
              type="button"
              disabled={
                pending ||
                needsSignIn ||
                !factor ||
                !status?.factors.some((f) => f.id === factor)
              }
              className="rounded-lg border border-danger-border px-4 py-2 text-danger disabled:opacity-50"
              aria-busy={removing}
              onClick={() => {
                if (!canStartRemoval()) return;
                const selected = factor;
                if (
                  !window.confirm(
                    "Remove this authenticator from your account? Codes from this authenticator will no longer work. If this is your last verified factor, your account will no longer have MFA protection. Mandatory-MFA accounts cannot remove verified factors here.",
                  )
                )
                  return;
                void removeAuthenticator(selected, reload);
              }}
            >
              {removing
                ? "Removing authenticator…"
                : "Remove selected authenticator"}
            </button>
            <Link href="/login" className="block text-sm text-link">
              Sign in again if your session needs refreshing →
            </Link>
            <p className="text-sm text-muted">
              Lost your phone? Self-service factor recovery is not implemented.
              Do not enroll until you have secured your authenticator backup.
              Contact the project owner for identity review; this app cannot
              promise account recovery.
            </p>
            <Link className="text-link" href="/reset-password">
              Return to password update
            </Link>
          </section>
          <section className={`${card} space-y-4`}>
            <h2 className="font-semibold">Password and email</h2>
            <Link href="/forgot-password" className="block text-link">
              Request a password recovery email →
            </Link>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void requestEmailChange();
              }}
            >
              <label className="block text-sm">
                New email
                <input
                  className={`${input} mt-2`}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <p className="text-sm text-muted">
                Requires a login within the last ten minutes and MFA if
                enrolled. Your email stays unchanged until Supabase confirms the
                change.
              </p>
              <button className={button} disabled={pending || needsSignIn}>
                Request email change
              </button>
            </form>
            <p className="text-sm text-muted">
              Login notification emails are not enabled.
            </p>
          </section>
        </>
      )}
    </ProfileShell>
  );
}
