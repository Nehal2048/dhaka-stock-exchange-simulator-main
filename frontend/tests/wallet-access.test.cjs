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
const factorId = "22222222-2222-4222-8222-222222222222";
function fixture() {
  let index = 0,
    elevated = false,
    reads = 0,
    verification = 0;
  const storage = new Map([
    ["dse.accessToken", "synthetic-owner"],
    ["dse.refreshToken", "synthetic-refresh"],
  ]);
  const slots = [],
    effects = [],
    listeners = new Map(),
    saved = [],
    redirects = [];
  let reply = async () => ({
    accessToken: "elevated",
    refreshToken: "new-refresh",
  });
  let access = async () => ({
    allowed: elevated,
    requiresMfa: !elevated,
    enrollmentRequired: false,
    factors: [{ id: factorId, friendlyName: "Test Authenticator" }],
    assurance: { currentLevel: elevated ? "aal2" : "aal1", nextLevel: "aal2" },
  });
  const hooks = {
    useState(initial) {
      const i = index++;
      if (!(i in slots))
        slots[i] = typeof initial === "function" ? initial() : initial;
      return [
        slots[i],
        (v) => (slots[i] = typeof v === "function" ? v(slots[i]) : v),
      ];
    },
    useRef(initial) {
      const i = index++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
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
    path.join(__dirname, "../app/wallet/use-wallet-access.ts"),
    (name) =>
      name === "react"
        ? hooks
        : name === "next/navigation"
          ? { useRouter: () => ({ replace: (url) => redirects.push(url) }) }
          : name === "@/lib/api"
            ? { ApiError }
            : name === "@/lib/profile-api"
              ? {
                  profileApi: {
                    security: async (action, id, code) => {
                      verification++;
                      assert.equal(action, "verify");
                      assert.equal(id, factorId);
                      assert.equal(code, "123456");
                      return reply();
                    },
                  },
                  saveSession: (session) => {
                    saved.push(session);
                    elevated = true;
                  },
                }
              : name === "@/lib/wallet-api"
                ? {
                    walletApi: {
                      getAccess: () => {
                        reads++;
                        return access();
                      },
                    },
                  }
                : undefined,
    {
      localStorage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => storage.set(k, v),
        removeItem: (k) => storage.delete(k),
      },
      Error,
      window: {
        addEventListener: (n, f) => listeners.set(n, f),
        removeEventListener: (n) => listeners.delete(n),
      },
    },
  );
  return {
    render() {
      index = 0;
      const value = feature.useWalletAccess();
      while (effects.length) effects.shift()();
      return value;
    },
    get reads() {
      return reads;
    },
    get verification() {
      return verification;
    },
    set reply(fn) {
      reply = fn;
    },
    set access(fn) {
      access = fn;
    },
    saved,
    redirects,
    listeners,
    unmount() {
      slots.forEach((s) => s?.cleanup?.());
    },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
test("wallet gate starts closed and only reflects server access metadata", async () => {
  const f = fixture();
  assert.equal(f.render().access, null);
  await flush();
  assert.equal(f.render().access.allowed, false);
  assert.equal(f.reads, 1);
});
test("verified challenge stores both tokens then rechecks server before granting access; repeats are locked", async () => {
  const f = fixture();
  f.render();
  await flush();
  f.render().setCode("123456");
  let finish;
  f.reply = () => new Promise((resolve) => (finish = resolve));
  const pending = f.render().verify();
  assert.equal(f.render().pending, true);
  await f.render().verify();
  assert.equal(f.verification, 1);
  finish({ accessToken: "elevated", refreshToken: "new-refresh" });
  await pending;
  assert.equal(f.render().access.allowed, true);
  assert.equal(f.saved.length, 1);
  assert.equal(f.reads, 2);
  assert.equal(f.render().code, "");
});
test("invalid code never calls MFA API and provider rejection never opens wallet", async () => {
  const f = fixture();
  f.render();
  await flush();
  f.render().setCode("12");
  await f.render().verify();
  assert.equal(f.verification, 0);
  f.render().setCode("123456");
  f.reply = async () => {
    throw new ApiError("Authenticator verification failed", 400);
  };
  await f.render().verify();
  assert.equal(f.render().access.allowed, false);
  assert.match(f.render().error, /verification failed/);
  assert.equal(f.saved.length, 0);
  assert.equal(f.render().pending, false);
});
test("expired/refresh-failed access goes to login; incomplete verification tokens are rejected", async () => {
  const f = fixture();
  f.access = async () => {
    throw new ApiError("Log in again", 401);
  };
  f.render();
  await flush();
  assert.deepEqual(f.redirects, ["/login"]);
  assert.equal(f.render().access, null);
  const g = fixture();
  g.render();
  await flush();
  g.render().setCode("123456");
  g.reply = async () => ({ accessToken: "", refreshToken: "" });
  await g.render().verify();
  assert.equal(g.saved.length, 0);
  assert.equal(g.render().access.allowed, false);
});
test("AAL2 and optional-MFA users do not submit a challenge; missing verified factor cannot be used", async () => {
  for (const allowed of [true, false]) {
    const f = fixture();
    f.access = async () => ({
      allowed,
      requiresMfa: !allowed,
      enrollmentRequired: !allowed,
      assurance: { currentLevel: "aal1", nextLevel: "aal1" },
      factors: [],
    });
    f.render();
    await flush();
    f.render().setCode("123456");
    await f.render().verify();
    assert.equal(f.verification, 0);
    assert.equal(f.render().access.allowed, allowed);
  }
});
test("session changes discard late verification results and renewed MFA denial hides previous authorization", async () => {
  const f = fixture();
  f.render();
  await flush();
  f.render().setCode("123456");
  let finish;
  f.reply = () => new Promise((resolve) => (finish = resolve));
  const pending = f.render().verify();
  f.listeners.get("storage")({ key: "dse.accessToken" });
  finish({ accessToken: "old-user", refreshToken: "old-refresh" });
  await pending;
  assert.equal(f.saved.length, 0);
  await flush();
  assert.equal(f.render().access.allowed, false);
  f.access = async () => ({
    allowed: true,
    requiresMfa: false,
    enrollmentRequired: false,
    assurance: { currentLevel: "aal2", nextLevel: "aal2" },
    factors: [],
  });
  await f.render().check();
  assert.equal(f.render().access.allowed, true);
  f.access = async () => ({
    allowed: false,
    requiresMfa: true,
    enrollmentRequired: false,
    assurance: { currentLevel: "aal1", nextLevel: "aal2" },
    factors: [{ id: factorId }],
  });
  f.listeners.get("dse:wallet-step-up-required")();
  assert.equal(f.render().access, null);
  await flush();
  assert.equal(f.render().access.allowed, false);
  f.unmount();
  assert.equal(f.listeners.size, 0);
});
test("wallet adapter preserves mutation payloads and signals only the explicit server MFA denial", async () => {
  let thrown = null;
  const events = [],
    requests = [];
  const api = loadFeature(
    path.join(__dirname, "../lib/wallet-api.ts"),
    (name) =>
      name === "./api"
        ? { ApiError }
        : name === "./profile-api"
          ? {
              profileRequest: async (p, b) => {
                requests.push([p, b]);
                if (thrown) throw thrown;
                return {};
              },
            }
          : undefined,
    {
      localStorage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => storage.set(k, v),
        removeItem: (k) => storage.delete(k),
      },
      Error,
      window: { dispatchEvent: (e) => events.push(e.type) },
      Event: class {
        constructor(type) {
          this.type = type;
        }
      },
    },
  ).walletApi;
  await api.deposit({ amount: "0.01", idempotencyKey: "same-key" });
  assert.equal(requests[0][0], "/wallet/deposit");
  assert.equal(requests[0][1].idempotencyKey, "same-key");
  thrown = new ApiError("WALLET_MFA_REQUIRED: verify", 403);
  await assert.rejects(api.getWallet());
  assert.deepEqual(events, ["dse:wallet-step-up-required"]);
  thrown = new ApiError("Other rejection", 403);
  await assert.rejects(
    api.withdraw({ amount: "0.01", idempotencyKey: "same-key" }),
  );
  assert.equal(events.length, 1);
});
