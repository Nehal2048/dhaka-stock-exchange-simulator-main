/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
function fixture() {
  const store = new Map([
    ["dse.accessToken", "synthetic-old"],
    ["dse.refreshToken", "synthetic-old-refresh"],
  ]);
  const localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  let pending = [];
  const sandbox = {
    localStorage,
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    process: { env: {} },
    setTimeout,
    clearTimeout,
    fetch: async (url) => {
      if (url.endsWith("/profile/security"))
        return new Promise((resolve) =>
          pending.push((body) =>
            resolve({ ok: true, status: 200, json: async () => body }),
          ),
        );
      return {
        ok: true,
        status: 200,
        json: async () =>
          url.endsWith("/auth/login") || url.endsWith("/auth/signup")
            ? {
                accessToken: "synthetic-new-account",
                refreshToken: "synthetic-new-refresh",
              }
            : { message: "Session revoked" },
      };
    },
  };
  const resolve = () => undefined;
  const auth = loadFeature(
    path.join(__dirname, "../lib/api.ts"),
    resolve,
    sandbox,
  );
  const profile = loadFeature(
    path.join(__dirname, "../lib/profile-api.ts"),
    resolve,
    sandbox,
  );
  const hooks = {
    useState: (v) => [v, () => {}],
    useRef: (v) => ({ current: v }),
  };
  const mod = loadFeature(
    path.join(__dirname, "../app/profile/security/use-account-security.ts"),
    (name) =>
      name === "react"
        ? hooks
        : name === "@/lib/api"
          ? auth
          : name === "@/lib/profile-api"
            ? profile
            : undefined,
    sandbox,
  );
  const lifecycle = loadFeature(
    path.join(__dirname, "../lib/session-lifecycle.ts"),
    resolve,
    sandbox,
  );
  return {
    store,
    auth: auth.api,
    hook: () => mod.useAccountSecurity(),
    lifecycle,
    complete: (body) => pending.shift()(body),
    completeAt: (index, body) => pending.splice(index, 1)[0](body),
  };
}
const session = {
  accessToken: "synthetic-elevated",
  refreshToken: "synthetic-elevated-refresh",
};
const removal = {
  removed: true,
  reauthenticationRequired: false,
  session,
  status: {
    factors: [],
    assurance: { currentLevel: "aal1", nextLevel: "aal1" },
  },
  message: "Removed",
};
for (const operation of ["verify", "remove"]) {
  const start = (f) =>
    operation === "verify"
      ? f.hook().verify(async () => {})
      : f.hook().removeAuthenticator("synthetic-factor", async () => {});
  const reply = operation === "verify" ? session : removal;
  test(`${operation}: normal session response is saved`, async () => {
    const f = fixture(),
      p = start(f);
    f.complete(reply);
    // Verification also requests refreshed factor status.
    if (operation === "verify") {
      await new Promise((r) => setImmediate(r));
      f.complete({ factors: [], assurance: null });
    }
    await p;
    assert.equal(f.store.get("dse.accessToken"), session.accessToken);
  });
  for (const supersede of ["logout", "login"])
    test(`${operation}: delayed response after ${supersede} cannot overwrite credentials`, async () => {
      const f = fixture(),
        p = start(f);
      if (supersede === "logout") await f.auth.logout();
      else
        await f.auth.login("synthetic@example.invalid", "synthetic-password");
      f.complete(reply);
      await p;
      assert.equal(
        f.store.get("dse.accessToken"),
        supersede === "logout" ? undefined : "synthetic-new-account",
      );
      assert.equal(
        f.store.get("dse.refreshToken"),
        supersede === "logout" ? undefined : "synthetic-new-refresh",
      );
    });
}
test("latest session-changing operation wins even when earlier results arrive later", () => {
  const f = fixture(),
    a = f.lifecycle.beginSessionChange(),
    b = f.lifecycle.beginSessionChange();
  assert.equal(f.lifecycle.acceptSession(b, session), true);
  assert.equal(
    f.lifecycle.acceptSession(a, {
      accessToken: "synthetic-stale",
      refreshToken: "synthetic-stale-refresh",
    }),
    false,
  );
  assert.equal(f.store.get("dse.accessToken"), session.accessToken);
});
test("normal refresh within an MFA operation preserves its ticket; elevation supersedes older refresh", () => {
  const f = fixture(),
    ticket = f.lifecycle.beginSessionChange();
  assert.equal(f.lifecycle.acceptSession(ticket, session, false), true);
  assert.equal(f.lifecycle.sessionIsCurrent(ticket), true);
  assert.equal(f.lifecycle.acceptSession(ticket, session), true);
  assert.equal(
    f.lifecycle.acceptSession(
      ticket,
      {
        accessToken: "synthetic-stale",
        refreshToken: "synthetic-stale-refresh",
      },
      false,
    ),
    false,
  );
});
test("logout during pending login or signup discards response", async () => {
  for (const kind of ["login", "signup"]) {
    const f = fixture();
    const pending =
      kind === "login"
        ? f.auth.login("synthetic@example.invalid", "synthetic-password")
        : f.auth.signup(
            "Synthetic",
            "synthetic@example.invalid",
            "01712345678",
            "synthetic-password",
          );
    const logout = f.auth.logout();
    await assert.rejects(pending, /superseded/);
    await logout;
    assert.equal(f.store.has("dse.accessToken"), false);
    assert.equal(f.store.has("dse.refreshToken"), false);
  }
});

test("overlapping mocked MFA verification requests complete out of order without restoring older session", async () => {
  const f = fixture();
  const old = f.hook().verify(async () => {});
  const recent = f.hook().verify(async () => {});
  f.completeAt(1, session);
  await new Promise((r) => setImmediate(r));
  f.completeAt(1, { factors: [], assurance: null });
  await recent;
  f.complete({
    accessToken: "synthetic-older",
    refreshToken: "synthetic-older-refresh",
  });
  await old;
  assert.equal(f.store.get("dse.accessToken"), session.accessToken);
  assert.equal(f.store.get("dse.refreshToken"), session.refreshToken);
});
