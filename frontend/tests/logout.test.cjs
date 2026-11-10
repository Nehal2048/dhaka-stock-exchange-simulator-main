/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
function fixture(reply) {
  const local = new Map([
      ["dse.accessToken", "synthetic-access"],
      ["dse.refreshToken", "synthetic-refresh"],
    ]),
    session = new Map(),
    calls = [];
  let timerCallback;
  const sandbox = {
    Error,
    process: { env: {} },
    localStorage: {
      getItem: (k) => local.get(k) || null,
      setItem: (k, v) => local.set(k, v),
      removeItem: (k) => local.delete(k),
    },
    sessionStorage: {
      getItem: (k) => session.get(k) || null,
      setItem: (k, v) => session.set(k, v),
      removeItem: (k) => session.delete(k),
    },
    setTimeout: (fn) => {
      timerCallback = fn;
      return 1;
    },
    clearTimeout: () => {},
    fetch: async (url, options) => {
      calls.push({
        url,
        options,
        hadCredentials: local.has("dse.accessToken"),
      });
      return reply(url, options);
    },
  };
  const api = loadFeature(
    path.join(__dirname, "../lib/api.ts"),
    () => undefined,
    sandbox,
  ).api;
  return { api, local, session, calls, timeout: () => timerCallback() };
}
test("logout captures authenticated POST before local clear and confirms successful revocation", async () => {
  let finish;
  const f = fixture(() => new Promise((resolve) => (finish = resolve)));
  const pending = f.api.logout();
  assert.equal(f.calls[0].options.method, "POST");
  assert.equal(
    f.calls[0].options.headers.Authorization,
    "Bearer synthetic-access",
  );
  assert.equal(f.calls[0].hadCredentials, true);
  assert.equal(f.calls[0].options.body, undefined);
  assert.equal(f.local.has("dse.accessToken"), false);
  assert.equal(f.local.has("dse.refreshToken"), false);
  assert.equal(f.session.get("dse.logout.notice"), "pending");
  finish({
    ok: true,
    status: 201,
    json: async () => ({
      message:
        "Session revoked. Existing access tokens expire at their configured expiry.",
    }),
  });
  assert.equal((await pending).revoked, true);
  assert.equal(f.session.get("dse.logout.notice"), "revoked");
});
test("offline and failed HTTP logout stay local-only without rejecting or retaining credentials", async () => {
  for (const reply of [
    () => {
      throw new Error("offline");
    },
    () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: "Please log in" }),
    }),
    () => ({
      ok: false,
      status: 503,
      json: async () => ({ message: "Unavailable" }),
    }),
    () => ({ ok: true, status: 201, json: async () => null }),
  ]) {
    const f = fixture(reply);
    assert.equal((await f.api.logout()).revoked, false);
    assert.equal(f.local.has("dse.accessToken"), false);
    assert.equal(f.local.has("dse.refreshToken"), false);
    assert.equal(f.session.get("dse.logout.notice"), "local");
  }
});
test("logout timeout is bounded, keeps local clear and never reports unconfirmed revocation as success", async () => {
  const f = fixture(() => new Promise(() => {}));
  const pending = f.api.logout();
  f.timeout();
  assert.equal((await pending).revoked, false);
  assert.equal(f.local.has("dse.accessToken"), false);
  assert.equal(f.local.has("dse.refreshToken"), false);
  assert.equal(f.session.get("dse.logout.notice"), "local");
});

test("late logout confirmation cannot overwrite a newer login notice state", async () => {
  let finish;
  const f = fixture((url) =>
    url.endsWith("/auth/logout")
      ? new Promise((resolve) => (finish = resolve))
      : {
          ok: true,
          status: 200,
          json: async () => ({
            accessToken: "new-access",
            refreshToken: "new-refresh",
          }),
        },
  );
  const logout = f.api.logout();
  await f.api.login("synthetic@example.invalid", "synthetic-password");
  assert.equal(f.session.has("dse.logout.notice"), false);
  finish({
    ok: true,
    status: 201,
    json: async () => ({ message: "Session revoked" }),
  });
  await logout;
  assert.equal(f.session.has("dse.logout.notice"), false);
  assert.equal(f.local.get("dse.accessToken"), "new-access");
});
