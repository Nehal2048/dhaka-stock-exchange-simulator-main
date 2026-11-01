// Feature 2: Virtual Wallet and Account Management · Owner: Toha · Sprint 1
// Backend: backend/src/controllers/wallet.controller.ts
import { request } from "./api";

export interface Wallet {
  userId: string;
  ledgerBalance: number;
  availableBalance: number;
}

export const walletApi = {
  getWallet: () => request<Wallet>("/wallet"),
  getCashHistory: () => request<unknown[]>("/wallet/history"),
  deposit: (amount: number) => request<Wallet>("/wallet/deposit", { amount }),
  withdraw: (amount: number) => request<Wallet>("/wallet/withdraw", { amount }),
};
