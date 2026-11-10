import { ApiError } from "./api";
import { profileRequest } from "./profile-api";
export interface Wallet {
  userId: string;
  ledgerBalance: string;
  availableBalance: string;
  reservedBalance: string;
  updatedAt: string;
}
export interface WalletTransaction {
  id: string;
  referenceId: string;
  idempotencyKey: string | null;
  type: string;
  amount: string;
  balanceAfter: string;
  note: string | null;
  createdAt: string;
}
export interface WalletCashRequest {
  amount: string;
  idempotencyKey: string;
}
export interface WalletAccess {
  allowed: boolean;
  requiresMfa: boolean;
  enrollmentRequired: boolean;
  assurance: { currentLevel: string; nextLevel: string };
  factors: { id: string; friendlyName: string }[];
}
async function protectedWalletRequest<T>(
  path: string,
  body?: object,
): Promise<T> {
  try {
    return await profileRequest<T>(path, body);
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.message.startsWith("WALLET_MFA_REQUIRED") &&
      typeof window !== "undefined"
    )
      window.dispatchEvent(new Event("dse:wallet-step-up-required"));
    throw error;
  }
}
export const walletApi = {
  getAccess: () => profileRequest<WalletAccess>("/wallet/access"),
  deposit: (body: WalletCashRequest) =>
    protectedWalletRequest<WalletTransaction>("/wallet/deposit", body),
  withdraw: (body: WalletCashRequest) =>
    protectedWalletRequest<WalletTransaction>("/wallet/withdraw", body),
  getWallet: () => protectedWalletRequest<Wallet>("/wallet"),
  getCashHistory: () =>
    protectedWalletRequest<WalletTransaction[]>("/wallet/history"),
};
// String/BigInt formatting preserves cents even beyond Number.MAX_SAFE_INTEGER.
export function bdt(value: string): string {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return "Unavailable";
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  return `${negative ? "-" : ""}BDT ${BigInt(whole).toLocaleString("en-BD")}.${fraction.padEnd(2, "0")}`;
}
