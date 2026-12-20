import { Injectable } from '@nestjs/common';
import { DomainError } from '../domain-error';
import { randomUUID } from 'node:crypto';
import { supabase } from '../config';
import { MarketSyncModel } from './market-sync.model';

export type ModerationAction =
  'ban' | 'unban' | 'timeout' | 'restore_account' | 'remove_timeout' | 'restrict_comments' | 'restore_comments';
type Role = 'user' | 'admin';

export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  suspended: boolean;
  accountStatus: 'active' | 'banned' | 'timedOut';
  timeoutUntil: string | null;
  commentsRestricted: boolean;
  commentsRestrictedAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  cashBalance: string | null;
}

interface AdminOverview {
  users: number;
  admins: number;
  active: number;
  suspended: number;
  banned: number;
  timedOut: number;
  commentRestricted: number;
  newThisWeek: number;
  tradesToday: number;
  totalCash: string;
}

export interface SimulatorSettings {
  configurable: boolean;
  startingCapital: number | null;
}

interface ModerationChange {
  action: ModerationAction;
  reason: string;
  expiresAt?: string;
  requestId?: string;
}

export interface AuditEvent {
  id: string;
  occurredAt: string;
  actorId: string;
  targetId: string | null;
  action: string;
  reason: string;
  requestId: string;
}

interface UserCursor {
  status?: AdminUser['accountStatus'];
  query: string;
  createdAt: string;
  id: string;
}

@Injectable()
export class AdminModel {
  constructor(private readonly marketSync: MarketSyncModel) {}

  async getOverview(adminId: string) {
    const [overview, lastSync, settings, audit] = await Promise.all([
      this.rpc<AdminOverview>('f17_admin_overview', { p_actor: adminId }),
      this.marketSync.lastSuccessfulSync(),
      this.getSettings(adminId),
      this.getAudit(adminId, 5),
    ]);
    return { ...overview, lastSync, ...settings, recentActivity: audit.items };
  }

  async findUsers(adminId: string, query: string, limit: number, cursor?: string, status?: AdminUser['accountStatus']) {
    const after = cursor === undefined ? null : this.parseCursor(cursor, query, status);
    const items = await this.readUsers(adminId, query, limit, after, undefined, status);
    const hasMore = items.length > limit;
    if (hasMore) items.pop();
    const last = items.at(-1);
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({
      query, status, createdAt: last.createdAt, id: last.id,
    }), 'utf8').toString('base64url') : null;
    return { items, nextCursor };
  }

  async updateUser(adminId: string, userId: string, changes: ModerationChange) {
    const auditArgs = {
      p_actor: adminId, p_target: userId, p_reason: changes.reason.trim(),
      p_request_id: changes.requestId ?? randomUUID(),
    };
    if (changes.action === 'remove_timeout') {
      await this.rpc('f17_remove_timeout', auditArgs);
    } else {
      await this.rpc('f17_moderate', { ...auditArgs, p_action: changes.action,
        p_until: changes.expiresAt ?? null, p_role: null });
    }
    return this.getUser(adminId, userId);
  }

  async getAudit(adminId: string, limit: number, cursor?: string) {
    const items = await this.rpc<AuditEvent[]>('f17_admin_audit', {
      p_actor: adminId, p_limit: limit, p_before_id: cursor ?? null,
    });
    const hasMore = items.length > limit;
    if (hasMore) items.pop();
    return { items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null };
  }

  async getUser(adminId: string, userId: string) {
    const [updated] = await this.readUsers(adminId, '', 1, null, userId);
    if (!updated) throw new DomainError('notFound', 'Account not found');
    return updated;
  }

  getSettings(adminId: string) {
    return this.rpc<SimulatorSettings>('f17_admin_settings', { p_actor: adminId });
  }

  async updateSettings(adminId: string, settings: { startingCapital: number; reason?: string; requestId?: string }) {
    if (!(await this.getSettings(adminId)).configurable) {
      throw new DomainError('conflict', 'Configurable starting capital is disabled');
    }
    await this.rpc<number>('f17_set_starting_capital', {
      p_actor: adminId, p_amount: settings.startingCapital,
      p_reason: settings.reason?.trim() ?? 'Starting capital updated',
      p_request_id: settings.requestId ?? randomUUID(),
    });
    return this.getSettings(adminId);
  }

  private readUsers(adminId: string, query: string, limit: number, cursor: UserCursor | null, target?: string, status?: AdminUser['accountStatus']) {
    return this.rpc<AdminUser[]>('f17_admin_users', {
      p_actor: adminId, p_query: query, p_limit: limit,
      p_before_created_at: cursor?.createdAt ?? null, p_before_id: cursor?.id ?? null,
      p_target: target ?? null, p_status: status ?? null,
    });
  }

  private parseCursor(value: string, query: string, status?: AdminUser['accountStatus']): UserCursor {
    try {
      if (value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
      const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as UserCursor;
      if (cursor.query !== query || cursor.status !== status || typeof cursor.createdAt !== 'string' ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(cursor.createdAt) ||
          !Number.isFinite(Date.parse(cursor.createdAt)) || typeof cursor.id !== 'string' ||
          !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cursor.id)) throw new Error();
      return cursor;
    } catch {
      throw new DomainError('invalidInput', 'Invalid user list cursor');
    }
  }

  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase().rpc(name, args);
    switch (error?.code) {
      case '22023': throw new DomainError('invalidInput', 'Invalid administrative request');
      case '42501': throw new DomainError('forbidden', 'Administrative operation is not allowed');
      case 'P0002':
        if (name === 'f17_moderate' || name === 'f17_remove_timeout') throw new DomainError('notFound', 'Account not found');
        break;
      case '23514': case '23505': case '40001': case '40P01':
        throw new DomainError('conflict', 'Administrative request conflicts with the current account state or request ID');
    }
    if (error || data === null) throw new DomainError('unavailable', 'Administrative data is temporarily unavailable');
    return data as T;
  }
}
