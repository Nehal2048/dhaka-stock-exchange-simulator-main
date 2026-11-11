// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal
// Backend: backend/src/controllers/trade.controller.ts
// Amounts are exact decimal strings (format them with bdt() from wallet-api).
import { ApiError } from "./api";
import { profileRequest } from "./profile-api";

export type Side = "buy" | "sell";

export interface Holding {
  symbol: string;
  name: string | null;
  quantity: string;
  saleableQuantity: string;
  averageCost: string;
  lastPrice: string | null;
}

export interface TradeQuote {
  symbol: string;
  price: string;
  sessionDate: string;
  commissionRate: string;
  availableBalance: string;
  holding: Holding | null;
}

export interface Trade {
  id: string;
  symbol: string;
  side: Side;
  quantity: string;
  price: string;
  fee: string;
  total: string;
  realizedPnl: string | null;
  createdAt: string;
}

export interface TradeResult extends Trade {
  idempotencyKey: string;
  balanceAfter: string;
  cashReferenceId: string;
}

export interface TradeOrder {
  symbol: string;
  quantity: number;
  // New for every order; reuse the same key only to retry that order.
  idempotencyKey: string;
}

// Trades use the wallet's MFA check, so they raise the same step-up event.
async function tradeRequest<T>(path: string, body?: object): Promise<T> {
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

export const tradeApi = {
  getQuote: (symbol: string) =>
    tradeRequest<TradeQuote>(`/trades/quote/${encodeURIComponent(symbol)}`),
  buy: (order: TradeOrder) => tradeRequest<TradeResult>("/trades/buy", order),
  sell: (order: TradeOrder) => tradeRequest<TradeResult>("/trades/sell", order),
  getTrades: (symbol?: string) =>
    tradeRequest<Trade[]>(
      symbol ? `/trades?symbol=${encodeURIComponent(symbol)}` : "/trades",
    ),
  getHoldings: () => tradeRequest<Holding[]>("/trades/holdings"),
};

export function newOrderKey() {
  return `order-${crypto.randomUUID()}`;
}

// Estimates match the database's rounding: value rounded to cents, fee on the value.
export function estimate(price: string, quantity: number, rate: string, side: Side) {
  const value = Math.round(Number(price) * quantity * 100) / 100;
  const fee = Math.round(value * Number(rate) * 100) / 100;
  const total = side === "buy" ? value + fee : value - fee;
  return { value, fee, total };
}

export function money(value: number | string) {
  const n = typeof value === "string" ? Number(value) : value;
  return `BDT ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
