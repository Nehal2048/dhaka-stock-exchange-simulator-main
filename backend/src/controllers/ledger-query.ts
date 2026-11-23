import { BadRequestException } from '@nestjs/common';
import type { LedgerQuery } from '../models/ledger.types';
export function recordId(value: string): string {
  if (
    !/^(cash|shares):[1-9]\d{0,18}$/.test(value) ||
    BigInt(value.split(':')[1]) > 9223372036854775807n
  )
    throw new BadRequestException('Invalid ledger record ID');
  return value;
}
export function ledgerQuery(raw: Record<string, unknown>): LedgerQuery {
  for (const [key, value] of Object.entries(raw)) {
    if (
      ![
        'period',
        'kind',
        'type',
        'symbol',
        'reference',
        'from',
        'to',
        'limit',
        'cursor',
      ].includes(key) ||
      typeof value !== 'string' ||
      !value
    )
      throw new BadRequestException(
        'Unsupported, empty or repeated ledger parameter',
      );
  }
  const q = raw as Record<string, string>;
  const period = q.period ?? '1M',
    kind = q.kind ?? 'all';
  if (
    !['1D', '1W', '1M', '1Y', 'all', 'custom'].includes(period) ||
    !['all', 'cash', 'shares'].includes(kind)
  )
    throw new BadRequestException('Invalid ledger period or kind');
  if (
    q.type &&
    ![
      'initial_capital',
      'deposit',
      'withdrawal',
      'buy',
      'sell',
      'other',
    ].includes(q.type)
  )
    throw new BadRequestException('Invalid event type');
  if (kind === 'shares' && q.type && !['buy', 'sell'].includes(q.type))
    throw new BadRequestException('Conflicting kind and event');
  if (q.symbol && !/^[A-Za-z0-9]{1,15}$/.test(q.symbol))
    throw new BadRequestException('Invalid company symbol');
  for (const value of [q.from, q.to])
    if (value) {
      const time = /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? Date.parse(value + 'T00:00:00Z')
        : NaN;
      if (
        !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0, 10) !== value ||
        value < '0001-01-01'
      )
        throw new BadRequestException('Invalid UTC date');
    }
  if (period === 'custom' ? !q.from && !q.to : !!(q.from || q.to))
    throw new BadRequestException('Custom dates require the Custom period');
  if (q.from && q.to && q.from > q.to)
    throw new BadRequestException('Start date follows end date');
  if (
    q.reference &&
    !/^(?:(?:cash|shares):[1-9]\d{0,18}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(
      q.reference,
    )
  )
    throw new BadRequestException(
      'Use a namespaced record ID or cash UUID reference',
    );
  if (q.reference?.includes(':')) recordId(q.reference);
  if (q.limit && (!/^[1-9]\d{0,2}$/.test(q.limit) || Number(q.limit) > 100))
    throw new BadRequestException('Page size must be 1–100');
  if (
    q.cursor &&
    (q.cursor.length > 4096 || !/^[-\w]+\.[-\w]+$/.test(q.cursor))
  )
    throw new BadRequestException('Invalid ledger cursor');
  return {
    period: period as LedgerQuery['period'],
    kind: kind as LedgerQuery['kind'],
    type: q.type ?? null,
    symbol: q.symbol?.toUpperCase() ?? null,
    reference: q.reference?.toLowerCase() ?? null,
    from: q.from ?? null,
    to: q.to ?? null,
    limit: q.limit ? Number(q.limit) : 25,
    ...(q.cursor ? { cursor: q.cursor } : {}),
  };
}
