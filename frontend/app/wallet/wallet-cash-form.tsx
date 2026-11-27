"use client";
import { bdt } from "@/lib/wallet-api";
import { button, card, input } from "../profile/profile-shell";
import { useWalletCash } from "./use-wallet-cash";
export function WalletCashForm({
  userId,
  refresh,
}: {
  userId: string;
  refresh: () => Promise<void>;
}) {
  const {
    kind,
    setKind,
    amount,
    setAmount,
    operation,
    setOperation,
    pending,
    uncertain,
    message,
    error,
    ready,
    prepare,
    submit,
  } = useWalletCash(userId, refresh);
  return (
    <section className={`${card} space-y-4`} aria-busy={pending}>
      <h2 className="font-semibold">Simulated cash movements</h2>
      <p className="text-sm text-muted">
        Virtual BDT only. No real money is accepted or paid out. Buy and
        sell shares from any company&apos;s page; resetting the wallet is not
        available.
      </p>
      {message && (
        <p role="status" className="break-words text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!operation ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            prepare();
          }}
          className="space-y-4"
        >
          <div
            className="flex gap-3"
            role="group"
            aria-label="Cash movement type"
          >
            {(["deposit", "withdraw"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                disabled={!ready || pending}
                onClick={() => setKind(value)}
                className={
                  kind === value
                    ? button
                    : "rounded-lg border border-border-strong px-4 py-2"
                }
              >
                {value === "deposit" ? "Deposit" : "Withdraw"}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            Amount in virtual BDT
            <input
              className={`${input} mt-2`}
              inputMode="decimal"
              name="walletAmount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              disabled={!ready || pending}
              placeholder="0.00"
            />
          </label>
          <p className="text-xs text-muted">
            BDT 0.01–999,999,999,999.99 per request. Withdrawals are limited by
            available buying power.
          </p>
          <button className={button} disabled={!ready || pending}>
            Review {kind === "deposit" ? "deposit" : "withdrawal"}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <p>
            Confirm {operation.kind === "deposit" ? "deposit" : "withdrawal"} of{" "}
            <strong>{bdt(operation.amount)}</strong> in simulated cash?
          </p>
          {uncertain && (
            <p className="text-sm text-muted">
              This request may already have completed. Retry uses its original
              key and returns the original result without posting twice. Keep
              this tab/session until resolved.
            </p>
          )}
          <p className="break-all text-xs text-muted">
            Request key: {operation.idempotencyKey}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              className={button}
              onClick={submit}
              disabled={pending || !ready}
            >
              {pending
                ? "Processing…"
                : uncertain
                  ? "Retry same request"
                  : "Confirm transaction"}
            </button>
            {!uncertain && (
              <button
                className="rounded-lg border border-border-strong px-4 py-2"
                disabled={pending}
                onClick={() => setOperation(null)}
              >
                Back
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
