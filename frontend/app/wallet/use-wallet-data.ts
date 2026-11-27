"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import {
  walletApi,
  type Wallet,
  type WalletTransaction,
} from "@/lib/wallet-api";
export function useWalletData() {
  const router = useRouter();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [rows, setRows] = useState<WalletTransaction[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([walletApi.getWallet(), walletApi.getCashHistory()])
      .then(([w, r]) => {
        if (active) {
          setWallet(w);
          setRows(r);
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Wallet unavailable");
          if (e instanceof ApiError && e.status === 401)
            router.replace("/login");
        }
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function refresh() {
    const [updatedWallet, updatedRows] = await Promise.all([
      walletApi.getWallet(),
      walletApi.getCashHistory(),
    ]);
    setWallet(updatedWallet);
    setRows(updatedRows);
    setLoaded(true);
    setError("");
  }
  return { wallet, rows, error, loaded, refresh };
}

export function useLedgerHistory() {
  const [rows, setRows] = useState<WalletTransaction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    walletApi
      .getCashHistory()
      .then((r) => {
        if (active) {
          setRows(r);
          setLoaded(true);
        }
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "History unavailable");
      });
    return () => {
      active = false;
    };
  }, []);

  return { rows, loaded, error };
}
