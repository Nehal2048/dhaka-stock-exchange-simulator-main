// Feature 18: Price Alerts and Market Notifications · Owner: Tahmid · Sprint 3
// Backend: backend/src/controllers/alerts.controller.ts (UML PriceAlert)
import { request } from "./api";

export type AlertDirection = "above" | "below";

export interface PriceAlert {
  id: number;
  symbol: string;
  name: string | null;
  targetPrice: number;
  direction: AlertDirection;
  triggered: boolean;
  triggeredAt: string | null;
  read: boolean;
  createdAt: string;
  lastPrice: number | null;
}

export const alertsApi = {
  getAll: () => request<PriceAlert[]>("/alerts"),
  unreadCount: () => request<{ count: number }>("/alerts/unread"),
  create: (symbol: string, targetPrice: number, direction: AlertDirection) =>
    request<PriceAlert>("/alerts", { symbol, targetPrice, direction }),
  markRead: (id: number) =>
    request<void>(`/alerts/${id}/read`, undefined, "PATCH"),
  delete: (id: number) => request<void>(`/alerts/${id}`, undefined, "DELETE"),
};
