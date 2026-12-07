// Feature 17: Admin Dashboard and User Management · Owner: Toha · Sprint 4
// Backend: backend/src/controllers/admin.controller.ts (UML User, SimulatorSettings)
// The market data sync (Feature 7) has its own calls in lib/admin-sync-api.ts.
import { request } from "./api";

export interface AdminOverview {
  users: number;
  admins: number;
  suspended: number;
  newThisWeek: number;
  tradesToday: number;
  totalCash: number;
  lastSync: string | null;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  suspended: boolean;
  createdAt: string;
  lastSignInAt: string | null;
  cashBalance: number | null;
}

export interface SimulatorSettings {
  startingCapital: number;
}

export const adminApi = {
  overview: () => request<AdminOverview>("/admin/overview"),
  users: (q?: string) =>
    request<AdminUser[]>(
      `/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`,
    ),
  updateUser: (
    id: string,
    changes: { role?: "user" | "admin"; suspended?: boolean },
  ) => request<AdminUser>(`/admin/users/${id}`, changes, "PATCH"),
  settings: () => request<SimulatorSettings>("/admin/settings"),
  updateSettings: (settings: SimulatorSettings) =>
    request<SimulatorSettings>("/admin/settings", settings, "PUT"),
};
