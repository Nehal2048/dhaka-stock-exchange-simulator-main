import type { WalletTransaction } from "@/lib/wallet-api";
export type HistoryRange = "1W" | "1M" | "1Y";

// PostgreSQL timestamptz values arrive as ISO timestamps with up to six fractional
// digits. Parse the whole second separately so Date.parse cannot discard micros.
export function timestampMicros(value: string): bigint | null {
  const parts =
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/i.exec(
      value,
    );
  if (!parts) return null;
  const milliseconds = Date.parse(parts[1] + parts[3]);
  if (!Number.isFinite(milliseconds)) return null;
  return (
    BigInt(milliseconds) * BigInt(1000) +
    BigInt((parts[2] ?? "").padEnd(6, "0"))
  );
}

function compareIds(a: string, b: string): number {
  const aNumeric = /^\d+$/.test(a);
  const bNumeric = /^\d+$/.test(b);
  if (aNumeric && bNumeric) {
    const left = BigInt(a),
      right = BigInt(b);
    if (left !== right) return left < right ? -1 : 1;
  } else if (aNumeric !== bNumeric) {
    return aNumeric ? -1 : 1;
  }
  // Deterministic fallback for nonnumeric fixture IDs or equal numeric spellings.
  return a < b ? -1 : a > b ? 1 : 0;
}

export function cashHistory(
  rows: WalletTransaction[],
  range: HistoryRange,
  now: number,
) {
  const start = now - { "1W": 7, "1M": 30, "1Y": 365 }[range] * 86400000;
  const source = Array.isArray(rows) ? rows : [];
  if (!Number.isFinite(now))
    return { start, opening: undefined, points: [], invalid: true };
  const valid = source.flatMap((row) => {
    if (
      row === null ||
      typeof row !== "object" ||
      typeof row.id !== "string" ||
      typeof row.createdAt !== "string" ||
      typeof row.balanceAfter !== "string" ||
      !/^-?\d{1,15}(\.\d{1,2})?$/.test(row.balanceAfter)
    )
      return [];
    const time = timestampMicros(row.createdAt);
    return time === null ? [] : [{ row, time }];
  });
  const ordered = valid.sort((a, b) =>
    a.time < b.time ? -1 : a.time > b.time ? 1 : compareIds(a.row.id, b.row.id),
  );
  const startMicros = BigInt(Math.trunc(start)) * BigInt(1000);
  const endMicros = BigInt(Math.trunc(now)) * BigInt(1000);
  const opening = ordered.filter(({ time }) => time < startMicros).at(-1)?.row;
  return {
    start,
    opening,
    points: ordered
      .filter(({ time }) => time >= startMicros && time <= endMicros)
      .map(({ row }) => row),
    invalid: !Array.isArray(rows) || valid.length !== source.length,
  };
}
