import type { User } from "./api";
import { profileRequest as request } from "./profile-api";

export type AccountStatus = "active" | "banned" | "timedOut";
export type ModerationAction = "ban" | "unban" | "timeout" | "remove_timeout" |
  "restore_account" | "restrict_comments" | "restore_comments";

export interface AuditEvent {
  id: string;
  occurredAt: string;
  actorId: string;
  targetId: string | null;
  action: string;
  reason: string;
  requestId: string;
}

export interface SimulatorSettings {
  configurable: boolean;
  startingCapital: number | null;
}

export interface AdminOverview extends SimulatorSettings {
  users: number;
  admins: number;
  suspended: number;
  active: number;
  banned: number;
  timedOut: number;
  commentRestricted: number;
  newThisWeek: number;
  tradesToday: number;
  totalCash: string;
  lastSync: string | null;
  recentActivity: AuditEvent[];
}

export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  role: "user" | "admin";
  suspended: boolean;
  accountStatus: AccountStatus;
  timeoutUntil: string | null;
  commentsRestricted: boolean;
  commentsRestrictedAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  cashBalance: string | null;
}

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function filters(values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  return query.size ? "?" + query.toString() : "";
}

export const adminApi = {
  identity: () => request<User>("/auth/me"),
  overview: () => request<AdminOverview>("/admin/overview"),
  users: (params: { q?: string; status?: AccountStatus; cursor?: string; limit?: number }) =>
    request<Page<AdminUser>>("/admin/users" + filters(params)),
  user: (id: string) => request<AdminUser>("/admin/users/" + encodeURIComponent(id)),
  audit: (params: { cursor?: string; limit?: number }) =>
    request<Page<AuditEvent>>("/admin/audit" + filters(params)),
  updateUser: (id: string, body: { suspended: boolean; reason: string; requestId?: string }) =>
    request<AdminUser>("/admin/users/" + encodeURIComponent(id), body, "PATCH"),
  moderate: (id: string, body: { action: ModerationAction; reason: string; expiresAt?: string; requestId: string }) =>
    request<AdminUser>("/admin/users/" + encodeURIComponent(id) + "/moderation", body, "POST"),
  settings: () => request<SimulatorSettings>("/admin/settings"),
  updateSettings: (body: { startingCapital: number; reason?: string; requestId: string }) =>
    request<SimulatorSettings>("/admin/settings", body, "PUT"),
};
