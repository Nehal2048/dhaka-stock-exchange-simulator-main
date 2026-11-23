/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
const data = loadFeature(
  path.join(__dirname, "../app/wallet/wallet-chart-presentation.ts"),
  (name) =>
    name === "@/lib/wallet-api"
      ? { bdt: (value) => `BDT ${value}` }
      : undefined,
);
const row = (id, time, balanceAfter) => ({ id, createdAt: time, balanceAfter });
test("adaptive axis retains at least BDT 1 of context for a one-paisa movement", () => {
  const geometry = data.ledgerGeometry([
    row("9", "2026-11-10T00:00:00Z", "100000.00"),
    row("10", "2026-11-10T00:00:01Z", "100000.01"),
  ]);
  assert.ok(geometry.lower > BigInt(0));
  assert.equal(geometry.zoomed, true);
  assert.ok(geometry.upper - geometry.lower >= BigInt(100));
  assert.ok(geometry.upper >= BigInt(10000001));
  assert.ok(Math.abs(geometry.points[1].y - geometry.points[0].y) < 2);
  assert.match(geometry.path, /L /);
  assert.doesNotMatch(geometry.path, /[CHVQ]/);
  assert.match(geometry.areaPath, / Z$/);
});
test("UTC details preserve exact microseconds and normalize timezone offsets", () => {
  assert.equal(
    data.ledgerTimestamp("2026-11-10T06:00:00.123456+06:00"),
    "2026-11-10 00:00:00.123456 UTC",
  );
});
test("identical timestamps retain every individual record without artificial x jitter", () => {
  const rows = [
    row("9", "2026-11-10T00:00:00.123456Z", "100.00"),
    row("10", "2026-11-10T00:00:00.123456Z", "100.01"),
  ];
  const g = data.ledgerGeometry(rows);
  assert.equal(g.points.length, 2);
  assert.equal(g.points[0].x, g.points[1].x);
  assert.equal(g.points[1].row.balanceAfter, "100.01");
});
test("microsecond geometry preserves temporal order independent of numeric ID order", () => {
  const g = data.ledgerGeometry([
    row("10", "2026-11-10T00:00:00.000001Z", "100.00"),
    row("9", "2026-11-10T00:00:00.000002Z", "100.01"),
  ]);
  assert.ok(g.points[0].x < g.points[1].x);
});
test("empty and flat histories have finite geometry and honest point counts", () => {
  assert.equal(data.ledgerGeometry([]).points.length, 0);
  const g = data.ledgerGeometry([row("1", "2026-11-10T00:00:00Z", "0.00")]);
  assert.equal(g.points.length, 1);
  assert.ok(Number.isFinite(g.points[0].y));
  assert.equal(g.path.split("M").length, 2);
});

test("adaptive scale encloses actual rises and falls with honest padding and distinct labels", () => {
  const g = data.ledgerGeometry([
    row("1", "2026-11-10T00:00:00Z", "1000000.00"),
    row("2", "2026-11-10T00:00:01Z", "1000150.00"),
    row("3", "2026-11-10T00:00:02Z", "1000050.00"),
  ]);
  assert.ok(g.lower < BigInt(100000000));
  assert.ok(g.upper > BigInt(100015000));
  assert.ok(g.points[1].y < g.points[0].y);
  assert.ok(g.points[2].y > g.points[1].y);
  assert.equal(new Set(g.ticks.map((t) => data.axisCurrency(t.value))).size, 5);
});

test("mobile geometry fits every marker and tick without hiding the balance axis", () => {
  const g = data.ledgerGeometry(
    [
      row("1", "2026-11-10T00:00:00Z", "1000000.00"),
      row("2", "2026-11-10T00:00:01Z", "1000250.00"),
    ],
    400,
  );
  assert.equal(g.points[0].x, 110);
  assert.equal(g.points[1].x, 380);
  assert.ok(g.xTicks.every((t) => t.x >= 110 && t.x <= 380));
  assert.equal(g.xTicks[0].label, "00:00:00");
});

test("line and area use every exact recorded point without smoothing or synthetic event geometry", () => {
  const g = data.ledgerGeometry([
    row("9", "2026-11-10T00:00:00.000001Z", "100.00"),
    row("10", "2026-11-10T00:00:00.000002Z", "120.00"),
    row("11", "2026-11-10T00:00:00.000003Z", "100.01"),
  ]);
  assert.equal(g.points.length, 3);
  assert.equal((g.path.match(/L /g) || []).length, 4);
  for (const p of g.points) assert.ok(g.path.includes(`${p.x} ${p.y}`));
  assert.ok(g.points[1].y < g.points[0].y);
  assert.ok(g.points[2].y > g.points[1].y);
});

test("step segments hold the previous recorded balance until the next exact event time", () => {
  const g = data.ledgerGeometry([
    row("1", "2026-11-10T00:00:00Z", "100.00"),
    row("2", "2026-11-11T00:00:00Z", "200.00"),
  ]);
  const [a, b] = g.points;
  assert.equal(g.path, `M ${a.x} ${a.y} L ${b.x} ${a.y} L ${b.x} ${b.y}`);
  assert.equal(g.points.length, 2);
  assert.doesNotMatch(g.path, /[CQ]/);
});

test("full balance ticks remain distinct for a paisa-scale movement near one million", () => {
  const g = data.ledgerGeometry([
    row("1", "2026-11-10T00:00:00Z", "1000000.00"),
    row("2", "2026-11-11T00:00:00Z", "1000000.01"),
  ]);
  assert.equal(new Set(g.ticks.map((t) => data.axisCurrency(t.value))).size, 5);
  assert.equal(g.points[1].row.balanceAfter, "1000000.01");
});

test("cash movement endpoints diverge from zero using recorded signed amounts", () => {
  const time = "2026-11-10T00:00:00Z";
  const g = data.ledgerGeometry(
    [
      { ...row("1", time, "110.00"), amount: "10.00" },
      { ...row("2", time, "90.00"), amount: "-20.00" },
      { ...row("3", time, "90.00"), amount: null },
    ],
    400,
    true,
  );
  assert.ok(g.points[0].y < g.zeroY);
  assert.ok(g.points[1].y > g.zeroY);
  assert.equal(g.points[0].x, g.points[1].x);
  assert.equal(g.points[2].movement, null);
});

test("narrow multi-day chart uses compact truthful date labels and bounded markers", () => {
  const g = data.ledgerGeometry(
    [
      row("1", "2026-11-10T00:00:00Z", "100.00"),
      row("2", "2026-11-17T00:00:00Z", "200.00"),
    ],
    254,
  );
  assert.deepEqual(
    Array.from(g.xTicks, (t) => t.label),
    ["11-10", "11-17"],
  );
  assert.ok(g.points.every((p) => p.x >= g.plotLeft && p.x <= g.plotRight));
});
