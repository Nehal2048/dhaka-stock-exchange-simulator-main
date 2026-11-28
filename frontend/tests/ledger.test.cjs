/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
function apiFixture() {
  let current = true,
    reply = async () => ({ entries: [] });
  const calls = [],
    events = [];
  const feature = loadFeature(
    path.join(__dirname, "../lib/ledger-api.ts"),
    (name) =>
      name === "./api"
        ? { ApiError }
        : name === "./profile-api"
          ? {
              profileRequest: async (p) => {
                calls.push(p);
                return reply();
              },
            }
          : name === "./session-lifecycle"
            ? { captureSession: () => ({}), sessionIsCurrent: () => current }
            : undefined,
    {
      URLSearchParams,
      Event,
      window: { dispatchEvent: (e) => events.push(e.type) },
    },
  );
  return {
    api: feature.ledgerApi,
    calls,
    events,
    setReply: (fn) => (reply = fn),
    invalidate: () => (current = false),
  };
}
test("adapter sends GET-only encoded period and cursor filters", async () => {
  const f = apiFixture();
  await f.api.getLedger({
    kind: "cash",
    period: "custom",
    symbol: "GP",
    from: "2026-11-17",
    limit: 25,
    cursor: "signed-cursor",
    type: "",
  });
  assert.equal(
    f.calls[0],
    "/ledger?kind=cash&period=custom&symbol=GP&from=2026-11-17&limit=25&cursor=signed-cursor",
  );
});
test("successful response from superseded session is rejected", async () => {
  const f = apiFixture();
  f.setReply(async () => {
    f.invalidate();
    return { entries: [{ id: "old-owner" }] };
  });
  await assert.rejects(f.api.getLedger(), /Session changed/);
});
test("only current-session wallet MFA denial emits step-up", async () => {
  const f = apiFixture();
  f.setReply(async () => {
    throw new ApiError("WALLET_MFA_REQUIRED: verify", 403);
  });
  await assert.rejects(f.api.getLedger());
  assert.deepEqual(f.events, ["dse:wallet-step-up-required"]);
  f.invalidate();
  await assert.rejects(f.api.getLedger());
  assert.equal(f.events.length, 1);
});
function hookFixture() {
  let index = 0,
    current = true;
  const slots = [],
    effects = [],
    pending = [],
    listeners = new Map();
  const hooks = {
    useState(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = initial;
      return [
        slots[i],
        (v) => (slots[i] = typeof v === "function" ? v(slots[i]) : v),
      ];
    },
    useEffect(fn, deps) {
      const i = index++,
        old = slots[i];
      if (!old || deps.some((d, n) => d !== old.deps[n]))
        effects.push(() => {
          old?.cleanup?.();
          slots[i] = { deps, cleanup: fn() };
        });
    },
  };
  const feature = loadFeature(
    path.join(__dirname, "../app/ledger/use-ledger.ts"),
    (name) =>
      name === "react"
        ? hooks
        : name === "../../lib/ledger-api"
          ? {
              ledgerApi: {
                getRecord: () =>
                  new Promise((resolve, reject) =>
                    pending.push({ resolve, reject }),
                  ),
                getLedger: () =>
                  new Promise((resolve, reject) =>
                    pending.push({ resolve, reject }),
                  ),
              },
            }
          : name === "../../lib/session-lifecycle"
            ? { captureSession: () => ({}), sessionIsCurrent: () => current }
            : undefined,
    {
      Error,
      window: {
        addEventListener: (k, v) => listeners.set(k, v),
        removeEventListener: (k) => listeners.delete(k),
      },
    },
  );
  return {
    pending,
    listeners,
    invalidate: () => (current = false),
    render(filter = {}) {
      index = 0;
      const result = feature.useLedger(filter);
      while (effects.length) effects.shift()();
      return result;
    },
    renderRecord(id) {
      index = 0;
      const result = feature.useLedgerRecord(id);
      while (effects.length) effects.shift()();
      return result;
    },
  };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("details navigation rejects old replies, clears other sessions and retries safely", async () => {
  const f = hookFixture();
  f.renderRecord("shares:1");
  f.renderRecord("cash:14");
  f.pending[1].resolve({ entry: { id: "cash:14" }, relatedEntry: null });
  await tick();
  f.pending[0].resolve({ entry: { id: "shares:1" }, relatedEntry: null });
  await tick();
  assert.equal(f.renderRecord("cash:14").data.entry.id, "cash:14");
  f.listeners.get("storage")({ key: "dse.accessToken" });
  assert.equal(f.renderRecord("cash:14").data, null);
  const g = hookFixture();
  g.renderRecord("shares:1");
  g.pending[0].reject(new Error("Details unavailable"));
  await tick();
  assert.equal(g.renderRecord("shares:1").error, "Details unavailable");
  g.renderRecord("shares:1").retry();
  g.renderRecord("shares:1");
  assert.equal(g.pending.length, 2);
});

test("record adapter encodes source identifiers without accepting ownership parameters", async () => {
  const f = apiFixture();
  await f.api.getRecord("shares:9007199254740993");
  assert.equal(f.calls[0], "/ledger/shares%3A9007199254740993");
});
test("latest filter wins and old rows disappear immediately", async () => {
  const f = hookFixture();
  f.render({ symbol: "GP" });
  f.render({ symbol: "BATBC" });
  f.pending[1].resolve({ entries: [{ id: "new" }] });
  await tick();
  assert.equal(f.render({ symbol: "BATBC" }).data.entries[0].id, "new");
  f.pending[0].resolve({ entries: [{ id: "old" }] });
  await tick();
  assert.equal(f.render({ symbol: "BATBC" }).data.entries[0].id, "new");
  assert.equal(f.render({ symbol: "OTHER" }).data, null);
});
test("session changes suppress in-flight success and storage events clear visible rows", async () => {
  const f = hookFixture();
  f.render();
  f.invalidate();
  f.pending[0].resolve({ entries: [{ id: "old" }] });
  await tick();
  assert.equal(f.render().data, null);
  const g = hookFixture();
  g.render();
  g.pending[0].resolve({ entries: [{ id: "old" }] });
  await tick();
  assert.ok(g.render().data);
  g.listeners.get("storage")({ key: "dse.session.revision" });
  assert.equal(g.render().data, null);
});
test("read failures expose retry without partial records", async () => {
  const f = hookFixture();
  f.render();
  f.pending[0].reject(new Error("source unavailable"));
  await tick();
  const state = f.render();
  assert.equal(state.data, null);
  assert.equal(state.error, "source unavailable");
  state.retry();
  assert.equal(f.render().error, "");
  assert.equal(f.pending.length, 2);
});

test("ledger uses the real refresh-once transport and retains filters", async () => {
  const store = new Map([
    ["dse.accessToken", "expired"],
    ["dse.refreshToken", "refresh"],
  ]);
  const calls = [];
  const replies = [
    { status: 401, body: { message: "expired" } },
    {
      status: 200,
      body: { accessToken: "renewed", refreshToken: "renewed-refresh" },
    },
    { status: 200, body: { entries: [], pagination: { limit: 25 } } },
  ];
  const feature = loadFeature(
    path.join(__dirname, "../lib/ledger-api.ts"),
    () => undefined,
    {
      URLSearchParams,
      Event,
      Error,
      process: { env: {} },
      setTimeout,
      clearTimeout,
      localStorage: {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, value),
        removeItem: (key) => store.delete(key),
      },
      fetch: async (url, options) => {
        calls.push({ url, options });
        const reply = replies.shift();
        return {
          ok: reply.status < 400,
          status: reply.status,
          json: async () => reply.body,
        };
      },
    },
  );
  await feature.ledgerApi.getLedger({ symbol: "GP", limit: 25 });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, calls[2].url);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[2].options.headers.Authorization, "Bearer renewed");
  assert.equal(calls[1].options.method, "POST");
  assert.match(calls[1].url, /auth\/refresh$/);
});
