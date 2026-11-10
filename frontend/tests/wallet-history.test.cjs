/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const path = require("node:path");
const sandbox = { exports: {} };
vm.runInNewContext(
  ts.transpileModule(
    fs.readFileSync(
      path.join(__dirname, "../app/wallet/wallet-history-data.ts"),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
  sandbox,
);
const { cashHistory } = sandbox.exports;
const now = Date.parse("2026-11-09T12:00:00Z");
const row = (id, days, balanceAfter = "100.00") => ({
  id,
  createdAt: new Date(now - days * 86400000).toISOString(),
  balanceAfter,
});
test("ranges use real dates, retain opening record and exclude future events", () => {
  const r = cashHistory(
    [row("old", 10), row("current", 1), row("future", -1)],
    "1W",
    now,
  );
  assert.equal(r.opening.id, "old");
  assert.equal(r.points.length, 1);
  assert.equal(r.points[0].id, "current");
});
test("same timestamp uses stable ledger ID ordering without mutating source", () => {
  const rows = [row("b", 1), row("a", 1)];
  const r = cashHistory(rows, "1M", now);
  assert.equal(r.points.map((x) => x.id).join(","), "a,b");
  assert.equal(rows[0].id, "b");
});
test("sparse and empty histories never fabricate points", () => {
  assert.equal(cashHistory([], "1Y", now).points.length, 0);
  assert.equal(cashHistory([row("a", 1)], "1Y", now).points.length, 1);
});
test("malformed data is signalled and exact decimal strings are retained", () => {
  const r = cashHistory(
    [
      row("a", 1, "999999999999.99"),
      row("bad", 1, "NaN"),
      { id: "x", createdAt: "invalid", balanceAfter: "0" },
    ],
    "1W",
    now,
  );
  assert.equal(r.invalid, true);
  assert.equal(r.points[0].balanceAfter, "999999999999.99");
});

test("null and malformed response containers do not crash the chart", () => {
  assert.equal(cashHistory(null, "1W", now).invalid, true);
  assert.equal(
    cashHistory([null, {}, row("valid", 1)], "1W", now).invalid,
    true,
  );
});

const event = (id, createdAt, balanceAfter = "100.00") => ({
  id,
  createdAt,
  balanceAfter,
});
const ids = (result) => result.points.map((r) => r.id).join(",");
test("numeric tie-break fixes closing balance for IDs 9 and 10 without mutating input", () => {
  const time = "2026-11-09T00:00:00.000001Z";
  const rows = [event("10", time, "200.00"), event("9", time, "100.00")];
  const before = JSON.stringify(rows);
  const result = cashHistory(rows, "1W", now);
  assert.equal(ids(result), "9,10");
  assert.equal(result.points.at(-1).balanceAfter, "200.00");
  assert.equal(JSON.stringify(rows), before);
  assert.equal(ids(cashHistory([...rows].reverse(), "1W", now)), "9,10");
});
test("IDs beyond safe integers remain exact, including unequal string lengths", () => {
  const time = "2026-11-09T00:00:00Z";
  const result = cashHistory(
    [
      event("10000000000000000000", time),
      event("9007199254740993", time),
      event("9999999999999999999", time),
      event("9007199254740992", time),
    ],
    "1M",
    now,
  );
  assert.equal(
    ids(result),
    "9007199254740992,9007199254740993,9999999999999999999,10000000000000000000",
  );
});
test("microseconds take precedence over IDs and original timestamps/balances are preserved", () => {
  const first = event("10", "2026-11-09T00:00:00.123001Z", "100.01");
  const last = event("9", "2026-11-09T00:00:00.123999Z", "100.02");
  const result = cashHistory([last, first], "1W", now);
  assert.equal(ids(result), "10,9");
  assert.equal(result.points[0].createdAt, first.createdAt);
  assert.equal(result.points.at(-1).balanceAfter, "100.02");
});
test("equivalent timezone offsets and fractional precisions use numeric IDs for identical instants", () => {
  const rows = [
    event("10", "2026-11-09T06:00:00.100000+06:00"),
    event("9", "2026-11-09T00:00:00.1Z"),
    event("8", "2026-11-08T19:00:00.100-05:00"),
  ];
  assert.equal(ids(cashHistory(rows, "1Y", now)), "8,9,10");
});
test("all ranges keep exact cutoff, opening and future-event boundaries at microsecond precision", () => {
  for (const [range, days] of [
    ["1W", 7],
    ["1M", 30],
    ["1Y", 365],
  ]) {
    const start = now - days * 86400000;
    const at = (milliseconds) => new Date(milliseconds).toISOString();
    const justBefore = at(start - 1).replace(".999Z", ".999999Z");
    const cutoff = at(start).replace(".000Z", ".000000Z");
    const justAfter = at(start).replace(".000Z", ".000001Z");
    const last = at(now).replace(".000Z", ".000000Z");
    const future = at(now).replace(".000Z", ".000001Z");
    const rows = [
      event("5", future),
      event("4", last, "200.00"),
      event("3", justAfter),
      event("2", cutoff),
      event("1", justBefore, "99.00"),
    ];
    const result = cashHistory(rows, range, now);
    assert.equal(ids(result), "2,3,4", range);
    assert.equal(result.opening.id, "1", range);
    assert.equal(result.points.at(-1).balanceAfter, "200.00");
  }
});
test("sparse ranges retain a prior recorded opening without creating chart events", () => {
  const rows = [row("9", 40, "99.99"), row("10", 40, "100.00")];
  for (const range of ["1W", "1M"]) {
    const result = cashHistory(rows, range, now);
    assert.equal(result.points.length, 0);
    assert.equal(result.opening.id, "10");
  }
  const year = cashHistory(rows, "1Y", now);
  assert.equal(year.points.length, 2);
  assert.equal(year.opening, undefined);
});
