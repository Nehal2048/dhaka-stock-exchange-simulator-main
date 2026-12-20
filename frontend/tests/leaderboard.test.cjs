/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { test } = require("node:test");
const { loadFeature } = require("./feature-loader.cjs");

test("leaderboard passes exact sort, top-50 limit and abort signal to the authenticated GET transport", async () => {
  const calls = [];
  const { leaderboardApi } = loadFeature(path.join(__dirname, "../lib/leaderboard-api.ts"), name => {
    if (name === "./api") return { ApiError: Error };
    if (name === "./profile-api") return { profileRequest: async (...args) => {
      calls.push(args);
      return { sortedBy: new URLSearchParams(args[0].split("?")[1]).get("sort"), entries: [] };
    } };
  }, { URLSearchParams });
  const { signal } = new AbortController();
  for (const sort of ["returnPct", "totalPnl", "portfolioValue"]) {
    await leaderboardApi.get(sort, signal);
    assert.deepEqual(calls.at(-1), ["/leaderboard?sort=" + sort + "&limit=50", undefined, "GET", signal]);
  }
});

test("mismatched category and malformed response cannot replace the active ranking", async () => {
  let reply = { sortedBy: "totalPnl", entries: [] };
  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }
  const { leaderboardApi } = loadFeature(path.join(__dirname, "../lib/leaderboard-api.ts"), name => {
    if (name === "./api") return { ApiError };
    if (name === "./profile-api") return { profileRequest: async () => reply };
  }, { URLSearchParams });
  const { signal } = new AbortController();
  await assert.rejects(leaderboardApi.get("returnPct", signal), error => error.status === 502);
  reply = null;
  await assert.rejects(leaderboardApi.get("portfolioValue", signal), error => error.status === 502);
});
