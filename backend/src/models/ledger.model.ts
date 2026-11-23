import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { supabase } from '../config';
import { cursorReady, readCursor, signCursor } from './ledger-cursor';
import type { LedgerEntry, LedgerPage, LedgerQuery } from './ledger.types';
@Injectable()
export class LedgerModel {
  private async fetch(
    owner: string,
    q: LedgerQuery,
    record: string | null = null,
  ): Promise<{ page: LedgerPage; expires?: number }> {
    const cursor = q.cursor ? readCursor(q.cursor, owner, q) : null;
    let result;
    try {
      result = await supabase()
        .rpc('ledger_read_page', {
          p_user_id: owner,
          p_period: q.period,
          p_from: q.from,
          p_to: q.to,
          p_kind: q.kind,
          p_type: q.type,
          p_symbol: q.symbol,
          p_reference: q.reference,
          p_limit: q.limit,
          p_effective: cursor?.effective ?? null,
          p_after: cursor?.after ?? null,
          p_record_id: record,
        })
        .abortSignal(AbortSignal.timeout(15000));
    } catch {
      throw new ServiceUnavailableException(
        'Ledger is temporarily unavailable',
      );
    }
    if (result.error || !result.data)
      throw new ServiceUnavailableException(
        'Ledger is temporarily unavailable. Please try again or contact the simulator owner.',
      );
    const page = result.data as LedgerPage;
    if (
      !Array.isArray(page.entries) ||
      page.entries.length > q.limit ||
      typeof page.hasMore !== 'boolean' ||
      (page.hasMore && !page.entries.length) ||
      !page.effective ||
      page.effective.period !== q.period ||
      ![
        page.effective.anchor,
        page.effective.until,
        ...(page.effective.from === null ? [] : [page.effective.from]),
      ].every(
        (value) =>
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) &&
          Number.isFinite(Date.parse(value)),
      )
    )
      throw new ServiceUnavailableException('Invalid ledger response');
    for (const entry of page.entries) this.validate(entry);
    return { page, expires: cursor?.expires };
  }
  private validate(entry: LedgerEntry): void {
    const fail = () => {
      throw new ServiceUnavailableException('Exact ledger record unavailable');
    };
    if (
      !['cash', 'shares'].includes(entry.kind) ||
      entry.id !== entry.kind + ':' + entry.sourceId ||
      !/^\d+$/.test(entry.sourceId) ||
      entry.sourceRank !== (entry.kind === 'cash' ? 1 : 0) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(entry.date)
    )
      fail();
    for (const key of [
      'quantity',
      'amount',
      'fee',
      'price',
      'total',
      'realizedPnl',
      'balanceAfter',
    ] as const)
      if (
        entry[key] !== null &&
        (typeof entry[key] !== 'string' ||
          !/^[-]?\d+(\.\d+)?$/.test(entry[key]!))
      )
        fail();
    if (
      !entry.settlement ||
      ![
        'verified',
        'missing',
        'ambiguous',
        'unavailable',
        'inconsistent',
      ].includes(entry.settlement.status)
    )
      fail();
    if (
      entry.kind === 'shares' &&
      (entry.amount !== null || entry.fee === null || entry.quantity === null)
    )
      fail();
    if (
      entry.kind === 'cash' &&
      (entry.quantity !== null || entry.amount === null || entry.fee !== null)
    )
      fail();
    if (
      entry.settlement.status === 'verified' &&
      (!entry.settlement.relatedRecordId ||
        !entry.settlement.tradeId ||
        !entry.settlement.cashTransactionId ||
        !entry.settlement.cashReferenceId)
    )
      fail();
  }
  async readPage(owner: string, q: LedgerQuery) {
    cursorReady();
    const fetched = await this.fetch(owner, q),
      page = fetched.page,
      expires = fetched.expires ?? Date.now() + 86400000;
    const original = q.cursor ? readCursor(q.cursor, owner, q) : null;
    const last = page.entries.at(-1);
    return {
      entries: page.entries,
      effective: page.effective,
      pagination: {
        limit: q.limit,
        hasMore: page.hasMore,
        totalCount: null,
        pageCursor: signCursor(
          owner,
          q,
          page.effective,
          original?.after ?? null,
          expires,
        ),
        nextCursor:
          page.hasMore && last
            ? signCursor(
                owner,
                q,
                page.effective,
                { date: last.date, rank: last.sourceRank, id: last.sourceId },
                expires,
              )
            : null,
      },
      consistency:
        'Anchored keyset browsing; late commits or edits may change visibility. Refresh to start a new browse.',
    };
  }
  async readRecord(owner: string, id: string) {
    const q: LedgerQuery = {
      period: 'all',
      kind: 'all',
      type: null,
      symbol: null,
      reference: null,
      from: null,
      to: null,
      limit: 1,
    };
    const { page } = await this.fetch(owner, q, id),
      entry = page.entries[0];
    if (!entry) throw new NotFoundException('Ledger record not found');
    let relatedEntry: LedgerEntry | null = null;
    if (entry.settlement.status === 'verified') {
      const related = await this.fetch(
        owner,
        q,
        entry.settlement.relatedRecordId,
      );
      relatedEntry = related.page.entries[0] ?? null;
      if (
        !relatedEntry ||
        relatedEntry.settlement.status !== 'verified' ||
        relatedEntry.settlement.relatedRecordId !== entry.id
      )
        throw new ServiceUnavailableException(
          'Settlement changed. Reload record details.',
        );
    }
    return { entry, relatedEntry };
  }
}
