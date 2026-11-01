// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal · Sprint 1
// Backend: backend/src/controllers/trade.controller.ts
import { request } from "./api";

export const tradeApi = {
  buy: (symbol: string, quantity: number) =>
    request<unknown>("/trades/buy", { symbol, quantity }),
  sell: (symbol: string, quantity: number) =>
    request<unknown>("/trades/sell", { symbol, quantity }),
  getTrades: () => request<unknown[]>("/trades"),
  getHoldings: () => request<unknown[]>("/trades/holdings"),
};
