/* eslint-disable @typescript-eslint/no-require-imports, @next/next/no-assign-module-variable -- Node CommonJS test harness transpiles modules without changing app build configuration. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function fixture(responses) {
  const store = new Map([
    ["dse.accessToken", "access-old"],
    ["dse.refreshToken", "refresh-old"],
  ]);
  const calls = [];
  const modules = {};
  const sandbox = {
    process: { env: {} },
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    fetch: async (url, options) => {
      calls.push({ url, options });
      const next = responses.shift();
      const reply = typeof next === "function" ? await next() : next;
      if (reply instanceof Error) throw reply;
      return {
        ok: reply.status < 400,
        status: reply.status,
        json: async () => reply.body,
      };
    },
  };
  function load(name) {
    if (modules[name]) return modules[name].exports;
    const module = { exports: {} };
    modules[name] = module;
    const code = ts.transpileModule(
      fs.readFileSync(path.join(__dirname, "../lib", name + ".ts"), "utf8"),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.CommonJS,
        },
      },
    ).outputText;
    vm.runInNewContext(
      `(function(require,module,exports){${code}\n})`,
      sandbox,
    )((specifier) => load(specifier.replace("./", "")), module, module.exports);
    return module.exports;
  }
  return {
    api: load("wallet-api").walletApi,
    auth: load("api").api,
    store,
    calls,
  };
}
test("cash auth refresh retries preserve the exact amount/key without extra parameters", async () => {
  const f = fixture([
    { status: 401, body: { message: "expired" } },
    {
      status: 200,
      body: { accessToken: "access-new", refreshToken: "refresh-new" },
    },
    { status: 201, body: { referenceId: "fixture" } },
  ]);
  const body = Object.freeze({
    amount: "1.25",
    idempotencyKey: "logical-request",
  });
  await f.api.deposit(body);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls[0].options.body, f.calls[2].options.body);
  assert.equal(f.calls[2].options.headers.Authorization, "Bearer access-new");
  assert.deepEqual(JSON.parse(f.calls[2].options.body), body);
});
test("network retry reuses caller request and uses withdrawal endpoint", async () => {
  const f = fixture([
    new Error("offline"),
    { status: 201, body: { referenceId: "fixture" } },
  ]);
  const body = Object.freeze({
    amount: "20.00",
    idempotencyKey: "same-key-on-retry",
  });
  await assert.rejects(f.api.withdraw(body));
  await f.api.withdraw(body);
  assert.equal(f.calls[0].options.body, f.calls[1].options.body);
  assert.ok(f.calls.every((c) => c.url.endsWith("/wallet/withdraw")));
});
test("definitive validation/funds error is surfaced without automatic new-key resubmission", async () => {
  const f = fixture([
    { status: 400, body: { message: "Insufficient available funds" } },
  ]);
  await assert.rejects(
    f.api.withdraw({ amount: "20.00", idempotencyKey: "logical-request" }),
    (e) => e.status === 400,
  );
  assert.equal(f.calls.length, 1);
});

test("a refresh completing after logout cannot restore cleared credentials", async () => {
  let finish;
  const f = fixture([
    { status: 401, body: { message: "expired" } },
    () => new Promise((resolve) => (finish = resolve)),
    { status: 201, body: { message: "Session revoked" } },
  ]);
  const request = f.api.getWallet();
  const rejected = assert.rejects(request, (e) => e.status === 401);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(finish);
  assert.equal((await f.auth.logout()).revoked, true);
  assert.equal(f.store.has("dse.accessToken"), false);
  assert.equal(f.store.has("dse.refreshToken"), false);
  finish({
    status: 200,
    body: { accessToken: "late-access", refreshToken: "late-refresh" },
  });
  await rejected;
  assert.equal(f.store.has("dse.accessToken"), false);
  assert.equal(f.store.has("dse.refreshToken"), false);
});

test("a superseded refresh cannot replace a newer session or force another login", async () => {
  let finish;
  const f = fixture([
    { status: 401, body: { message: "expired" } },
    () => new Promise((resolve) => (finish = resolve)),
  ]);
  const request = f.api.getWallet();
  const rejected = assert.rejects(
    request,
    (e) => e.status === 0 && e.message.includes("session changed"),
  );
  await new Promise((resolve) => setImmediate(resolve));
  f.store.set("dse.accessToken", "newer-access");
  f.store.set("dse.refreshToken", "newer-refresh");
  finish({
    status: 200,
    body: { accessToken: "stale-access", refreshToken: "stale-refresh" },
  });
  await rejected;
  assert.equal(f.store.get("dse.accessToken"), "newer-access");
  assert.equal(f.store.get("dse.refreshToken"), "newer-refresh");
});
