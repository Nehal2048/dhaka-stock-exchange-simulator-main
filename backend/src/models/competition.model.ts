import { Injectable } from '@nestjs/common';
import { DomainError } from '../domain-error';
import { supabase } from '../config';

export type CompetitionStatus = 'upcoming' | 'active' | 'completed' | 'cancelled';
type CompetitionAction = 'create' | 'edit' | 'start' | 'end' | 'cancel' | 'join' | 'leave';

export interface CompetitionDraft {
  name: string;
  rules: string;
  startsAt: string;
  endsAt: string;
}

export interface Competition {
  id: string;
}

@Injectable()
export class CompetitionModel {
  async list(actor: string, admin: boolean, status: CompetitionStatus | null, limit: number, offset: number) {
    const items = await this.rpc<Competition[]>('f17_competition_read', {
      p_actor: actor, p_admin: admin, p_id: null, p_status: status, p_limit: limit, p_offset: offset,
    });
    const nextOffset = items.length > limit && offset + limit <= 10000 ? offset + limit : null;
    return { items: items.slice(0, limit), nextOffset };
  }

  details(actor: string, admin: boolean, id: string) {
    return this.rpc('f17_competition_read', {
      p_actor: actor, p_admin: admin, p_id: id, p_status: null, p_limit: 1, p_offset: 0,
    });
  }

  async change(actor: string, action: CompetitionAction, id: string | null, draft?: CompetitionDraft, reason?: string) {
    const result = await this.rpc<string>('f17_competition_write', {
      p_actor: actor, p_action: action, p_id: id, p_name: draft?.name.trim() ?? null,
      p_rules: draft?.rules.trim() ?? null, p_starts_at: draft?.startsAt ?? null,
      p_ends_at: draft?.endsAt ?? null, p_reason: reason?.trim() ?? null,
    });
    return { id: result };
  }

  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase().rpc(name, args);
    switch (error?.code) {
      case '22023': throw new DomainError('invalidInput', 'Invalid competition request');
      case '42501': throw new DomainError('forbidden', 'This account cannot perform the competition operation');
      case 'P0002': throw new DomainError('notFound', 'Competition not found');
      case '23514': case '23505': case '55P03': case '40P01': case '40001':
        throw new DomainError('conflict', 'Competition state changed or the operation is unavailable. Refresh before trying again.');
    }
    if (error || data === null) throw new DomainError('unavailable', 'Competitions are temporarily unavailable');
    return data as T;
  }
}
