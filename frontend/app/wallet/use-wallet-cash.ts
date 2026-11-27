"use client";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { bdt, walletApi, type WalletCashRequest } from "@/lib/wallet-api";
type Operation = WalletCashRequest & { kind: "deposit" | "withdraw" };
// Client request coordination only. The backend/RPC remains authoritative.
export function useWalletCash(userId: string, refresh: () => Promise<void>) {
  const storageKey = `dse.wallet.pending.${userId}`;
  const [kind, setKind] = useState<Operation["kind"]>("deposit");
  const [amount, setAmount] = useState("");
  const [operation, setOperation] = useState<Operation | null>(null);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const value = JSON.parse(saved) as Operation;
        if (
          !["deposit", "withdraw"].includes(value.kind) ||
          typeof value.amount !== "string" ||
          !/^\d{1,12}(\.\d{1,2})?$/.test(value.amount) ||
          typeof value.idempotencyKey !== "string" ||
          !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value.idempotencyKey)
        )
          throw new Error("Invalid saved request");
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore an unresolved browser-only request without generating a new key.
        setOperation(value);
        setUncertain(true);
      }
      setReady(true);
    } catch {
      setError(
        "Cannot restore pending wallet request. Do not submit another transaction until the pending request is reviewed.",
      );
    }
  }, [storageKey]);
  function prepare() {
    setError("");
    setMessage("");
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) {
      setError("Enter a positive amount with at most two decimal places.");
      return;
    }
    const [whole, fraction = ""] = amount.split(".");
    const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
    if (cents <= BigInt(0) || cents > BigInt("99999999999999")) {
      setError("Amount must be between BDT 0.01 and 999,999,999,999.99.");
      return;
    }
    setOperation({
      kind,
      amount: `${BigInt(whole)}.${fraction.padEnd(2, "0")}`,
      idempotencyKey: crypto.randomUUID(),
    });
  }
  async function submit() {
    if (!operation || lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    setMessage("");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Persist BEFORE dispatch. Reload/retry must reuse this exact payload/key.
      sessionStorage.setItem(storageKey, JSON.stringify(operation));
      setUncertain(true);
      const result = await Promise.race([
        walletApi[operation.kind]({
          amount: operation.amount,
          idempotencyKey: operation.idempotencyKey,
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error(
                  "Outcome unconfirmed. Retry this same request; do not start another transaction.",
                ),
              ),
            20000,
          );
        }),
      ]);
      setMessage(
        `Confirmed ${operation.kind === "deposit" ? "virtual deposit" : "virtual withdrawal"}: ${bdt(operation.amount)}. Reference: ${result.referenceId}. Original balance after: ${bdt(result.balanceAfter)}.`,
      );
      // If browser storage cleanup fails, retain the request for a safe replay.
      sessionStorage.removeItem(storageKey);
      setOperation(null);
      setUncertain(false);
      setAmount("");
      try {
        await refresh();
      } catch {
        setError(
          "Transaction confirmed, but balances/history could not refresh. Reload the wallet; do not resubmit as a new transaction.",
        );
      }
    } catch (e) {
      const definitive =
        e instanceof ApiError && [400, 404, 409].includes(e.status);
      setError(
        e instanceof Error
          ? e.message
          : "Outcome unconfirmed. Retry using this same request.",
      );
      if (definitive) {
        try {
          sessionStorage.removeItem(storageKey);
          setOperation(null);
          setUncertain(false);
        } catch {
          /* Preserve the existing key when cleanup is unavailable. */
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
      setPending(false);
      lock.current = false;
    }
  }
  return {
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
  };
}
