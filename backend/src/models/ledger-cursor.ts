import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { LedgerEffective, LedgerKey, LedgerQuery } from './ledger.types';
type Cursor = {
  v: 1;
  owner: string;
  filter: string;
  effective: LedgerEffective;
  after: LedgerKey | null;
  expires: number;
};
export function canonical(query: LedgerQuery): string {
  const { cursor, ...filter } = query;
  void cursor;
  return JSON.stringify(filter);
}
function secret(): string {
  const value = process.env.LEDGER_CURSOR_SECRET;
  if (!value || Buffer.byteLength(value) < 32)
    throw new ServiceUnavailableException(
      'Ledger is not ready. Contact the simulator owner.',
    );
  return value;
}
export function cursorReady(): void {
  secret();
}
export function signCursor(
  owner: string,
  query: LedgerQuery,
  effective: LedgerEffective,
  after: LedgerKey | null,
  expires = Date.now() + 86400000,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      owner,
      filter: canonical(query),
      effective,
      after,
      expires,
    } satisfies Cursor),
  ).toString('base64url');
  return (
    payload +
    '.' +
    createHmac('sha256', secret()).update(payload).digest('base64url')
  );
}
export function readCursor(
  token: string,
  owner: string,
  query: LedgerQuery,
): Cursor {
  const key = secret();
  try {
    if (token.length > 4096) throw new Error();
    const [payload, signature, extra] = token.split('.');
    if (extra || !payload || !signature) throw new Error();
    const actual = Buffer.from(signature, 'base64url'),
      expected = createHmac('sha256', key).update(payload).digest();
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      throw new Error();
    const value = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as Cursor;
    if (
      value.v !== 1 ||
      value.owner !== owner ||
      value.filter !== canonical(query) ||
      !Number.isSafeInteger(value.expires) ||
      value.expires <= Date.now()
    )
      throw new Error();
    if (
      !value.effective ||
      value.effective.period !== query.period ||
      (value.after !== null &&
        (!value.after ||
          ![0, 1].includes(value.after.rank) ||
          !/^\d+$/.test(value.after.id) ||
          !Number.isFinite(Date.parse(value.after.date))))
    )
      throw new Error();
    return value;
  } catch {
    throw new BadRequestException(
      'Invalid, expired or mismatched ledger cursor. Start a new browse.',
    );
  }
}
