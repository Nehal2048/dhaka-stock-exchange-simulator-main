import type { WalletTransaction } from "@/lib/wallet-api";
import { bdt } from "@/lib/wallet-api";
import { timestampMicros } from "./wallet-history-data";
const zero = BigInt(0),
  hundred = BigInt(100);
function cents(value: string) {
  const [whole, fraction = ""] = value.replace("-", "").split(".");
  const absolute = BigInt(whole) * hundred + BigInt(fraction.padEnd(2, "0"));
  return value.startsWith("-") ? -absolute : absolute;
}
function currency(value: bigint) {
  const absolute = value < zero ? -value : value;
  return `${value < zero ? "-" : ""}${absolute / hundred}.${(absolute % hundred).toString().padStart(2, "0")}`;
}
export function ledgerTimestamp(value: string) {
  const time = timestampMicros(value);
  if (time === null) return "Timestamp unavailable";
  const unit = BigInt(1000000),
    fraction = ((time % unit) + unit) % unit;
  return `${new Date(Number((time - fraction) / BigInt(1000))).toISOString().slice(0, 19).replace("T", " ")}.${fraction.toString().padStart(6, "0")} UTC`;
}
export function axisCurrency(value: bigint) {
  return bdt(currency(value));
}
export function ledgerGeometry(
  rows: WalletTransaction[],
  width = 800,
  movements = false,
) {
  const balances = rows.map((row) => {
    if (!movements) return cents(row.balanceAfter);
    return typeof row.amount === "string" &&
      /^-?\d+(\.\d{1,2})?$/.test(row.amount)
      ? cents(row.amount)
      : null;
  });
  let min = movements ? zero : (balances[0] ?? zero),
    max = min;
  for (const v of balances) {
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  // Keep at least BDT 1 of context so a paisa is discoverable without
  // presenting it as a dramatic change. All scale arithmetic stays in cents.
  const spread = max - min;
  const context = spread < hundred ? hundred : spread;
  const padding = (context + BigInt(9)) / BigInt(10);
  const extra = context - spread;
  const lower = min - extra / BigInt(2) - padding;
  const upper = max + (extra + BigInt(1)) / BigInt(2) + padding;
  const span = upper - lower;
  const y = (value: bigint) =>
    218 - (Number(value - lower) / Number(span)) * 194;
  const times = rows.map((row) => timestampMicros(row.createdAt)!);
  const first = times[0] ?? zero,
    last = times.at(-1) ?? first;
  const points = rows.map((row, index) => ({
    row,
    index,
    x:
      last === first
        ? (110 + width - 20) / 2
        : 110 +
          (Number(times[index] - first) / Number(last - first)) * (width - 130),
    y: balances[index] === null ? 12 : y(balances[index]),
    movement: movements ? balances[index] : null,
  }));
  const ticks = movements
    ? Array.from(new Set([min, zero, max]))
        .filter((value) => value === zero || Math.abs(y(value) - y(zero)) >= 18)
        .map((value) => ({
          value,
          y: y(value),
        }))
    : [0, 1, 2, 3, 4].map((i) => {
        const value = lower + (span * BigInt(i)) / BigInt(4);
        return { value, y: y(value) };
      });
  const path = points
    .map((p, i) =>
      i === 0
        ? `M ${p.x} ${p.y}`
        : `L ${p.x} ${points[i - 1].y} L ${p.x} ${p.y}`,
    )
    .join(" ");
  const areaPath =
    points.length > 1
      ? `${path} L ${points.at(-1)!.x} 218 L ${points[0].x} 218 Z`
      : "";
  const label = (index: number) => {
    const full = ledgerTimestamp(rows[index].createdAt);
    if (width < 600)
      return ledgerTimestamp(rows[0].createdAt).slice(0, 10) ===
        ledgerTimestamp(rows.at(-1)!.createdAt).slice(0, 10)
        ? full.slice(11, 19)
        : full.slice(5, 10);
    return last - first < BigInt(1000000)
      ? full.slice(11, 26)
      : full.slice(0, 16);
  };
  const xTicks = rows.length
    ? last === first
      ? [
          {
            x: (88 + width - 20) / 2,
            label: label(0),
            anchor: "middle" as const,
          },
        ]
      : [
          { x: 110, label: label(0), anchor: "start" as const },
          {
            x: width - 20,
            label: label(rows.length - 1),
            anchor: "end" as const,
          },
        ]
    : [];
  return {
    points,
    zeroY: y(zero),
    ticks,
    xTicks,
    path,
    areaPath,
    lower,
    upper,
    zoomed: lower > zero || upper < zero,
    spread: currency(spread),
    plotLeft: 110,
    plotRight: width - 20,
    plotBottom: 218,
    plotTop: 24,
  };
}
