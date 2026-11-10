/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
function fixture() {
  const values = [];
  let index = 0,
    calls = 0,
    saved = 0,
    reloads = 0,
    confirmed = true;
  const store = new Map([
    ["dse.accessToken", "old"],
    ["dse.refreshToken", "old-refresh"],
  ]);
  let respond = async () => ({
    removed: true,
    reauthenticationRequired: false,
    session: { accessToken: "next", refreshToken: "next-refresh" },
    status: {
      factors: [],
      assurance: { currentLevel: "aal1", nextLevel: "aal1" },
    },
    message: "Authenticator removed.",
  });
  const status = {
    factors: [{ id: "owned-factor", status: "verified" }],
    assurance: { currentLevel: "aal2", nextLevel: "aal2" },
  };
  let securityRespond = async () => status;
  const securityCalls = [];
  const hooks = {
    useState: (initial) => {
      const i = index++;
      if (!(i in values)) values[i] = initial;
      return [
        values[i],
        (value) => {
          values[i] = typeof value === "function" ? value(values[i]) : value;
        },
      ];
    },
    useRef: (initial) => {
      const i = index++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
  };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const mod = {
    exports: loadFeature(
      path.join(__dirname, "../app/profile/security/page.tsx"),
      (name) => {
        if (name === "react") return hooks;
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "next/link") return { default: "a" };
        if (name === "@/lib/api")
          return { token: { clear: () => store.delete("dse.accessToken") } };
        if (name === "../profile-shell")
          return {
            ProfileShell: "shell",
            button: "button",
            card: "card",
            input: "input",
          };
        if (name === "@/lib/profile-api")
          return {
            profileApi: {
              security: async (...args) => {
                securityCalls.push(args);
                return securityRespond(...args);
              },
              removeAuthenticator: async () => {
                calls++;
                return respond();
              },
            },
            saveSession: (session) => {
              saved++;
              store.set("dse.accessToken", session.accessToken);
            },
          };
        return undefined;
      },
      {
        window: { confirm: () => confirmed },
        localStorage: {
          getItem: (k) => store.get(k) ?? null,
          setItem: (k, v) => store.set(k, v),
          removeItem: (k) => store.delete(k),
        },
        Error,
      },
    ),
  };
  const render = () => {
    index = 0;
    return mod.exports.default().props.children({ aal: "aal2" }, async () => {
      reloads++;
    });
  };
  const nodes = (n) =>
    !n || typeof n !== "object"
      ? []
      : [n, ...[n.props?.children].flat(Infinity).flatMap(nodes)];
  const text = (n) =>
    typeof n === "string"
      ? n
      : n?.props
        ? [n.props.children].flat(Infinity).map(text).join("")
        : "";
  const find = (tree, type, label) => {
    const n = nodes(tree).find(
      (n) => n.type === type && (!label || text(n).includes(label)),
    );
    assert.ok(n, `Missing ${type} ${label}`);
    return n;
  };
  return {
    render,
    securityCalls,
    set securityRespond(fn) {
      securityRespond = fn;
    },
    find,
    text,
    store,
    get calls() {
      return calls;
    },
    get saved() {
      return saved;
    },
    get reloads() {
      return reloads;
    },
    set respond(fn) {
      respond = fn;
    },
    set confirmed(v) {
      confirmed = v;
    },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
async function loaded(f) {
  await f.find(f.render(), "button", "Load authenticators").props.onClick();
  return f.render();
}
test("cancelled confirmation performs no removal", async () => {
  const f = fixture();
  const tree = await loaded(f);
  f.confirmed = false;
  f.find(tree, "button", "Remove selected").props.onClick();
  assert.equal(f.calls, 0);
});
test("confirmed removal saves refreshed session and clears old factor state", async () => {
  const f = fixture();
  const tree = await loaded(f);
  f.find(tree, "button", "Remove selected").props.onClick();
  await flush();
  assert.equal(f.calls, 1);
  assert.equal(f.saved, 1);
  assert.equal(f.reloads, 1);
  assert.match(f.text(f.render()), /Authenticator removed/);
  assert.equal(
    f.find(f.render(), "button", "Remove selected").props.disabled,
    true,
  );
});
test("AAL1/expired-proof denial shows the error and retains existing verification flow", async () => {
  const f = fixture();
  const tree = await loaded(f);
  f.respond = async () => {
    throw new Error("Verify a fresh authenticator code");
  };
  f.find(tree, "button", "Remove selected").props.onClick();
  await flush();
  assert.match(f.text(f.render()), /Verify a fresh authenticator code/);
  assert.equal(f.saved, 0);
  assert.equal(
    f.find(f.render(), "button", "Verify authenticator").props.disabled,
    false,
  );
});
test("removal lock suppresses double clicks and exposes loading state", async () => {
  const f = fixture();
  const tree = await loaded(f);
  let finish;
  f.respond = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const click = f.find(tree, "button", "Remove selected").props.onClick;
  click();
  click();
  assert.equal(f.calls, 1);
  assert.match(f.text(f.render()), /Removing authenticator/);
  finish({
    removed: true,
    reauthenticationRequired: true,
    status: null,
    session: null,
    message: "Authenticator removed. Sign in again.",
  });
  await flush();
});
test("post-removal refresh failure clears stale credentials and asks for fresh login", async () => {
  const f = fixture();
  const tree = await loaded(f);
  f.respond = async () => ({
    removed: true,
    reauthenticationRequired: true,
    status: null,
    session: null,
    message: "Authenticator removed. Sign in again.",
  });
  f.find(tree, "button", "Remove selected").props.onClick();
  await flush();
  assert.equal(f.store.has("dse.accessToken"), false);
  assert.equal(f.store.has("dse.refreshToken"), false);
  assert.equal(f.saved, 0);
  assert.match(f.text(f.render()), /Sign in again/);
  assert.match(f.text(f.render()), /Current session: Sign-in required/);
});
test("uncertain provider failure never displays removal success", async () => {
  const f = fixture();
  const tree = await loaded(f);
  f.respond = async () => {
    throw new Error(
      "Unable to confirm removal. Reload authenticators before retrying.",
    );
  };
  f.find(tree, "button", "Remove selected").props.onClick();
  await flush();
  assert.match(f.text(f.render()), /Unable to confirm removal/);
  assert.doesNotMatch(f.text(f.render()), /Authenticator removed/);
  assert.equal(f.store.get("dse.accessToken"), "old");
});

test("enrollment and verification retain setup display, token save and status reload", async () => {
  const f = fixture();
  let verified = false;
  f.securityRespond = async (action) =>
    action === "enroll"
      ? { id: "new-factor", totp: { secret: "synthetic-setup-only" } }
      : action === "verify"
        ? ((verified = true),
          { accessToken: "verified-access", refreshToken: "verified-refresh" })
        : {
            factors: verified ? [{ id: "new-factor", status: "verified" }] : [],
            assurance: {
              currentLevel: verified ? "aal2" : "aal1",
              nextLevel: "aal2",
            },
          };
  await f.find(f.render(), "button", "Load authenticators").props.onClick();
  await f.find(f.render(), "button", "Set up authenticator").props.onClick();
  assert.match(f.text(f.render()), /synthetic-setup-only/);
  f.find(f.render(), "form").props.onSubmit({ preventDefault() {} });
  await flush();
  assert.equal(f.saved, 1);
  assert.equal(f.reloads, 1);
  assert.doesNotMatch(f.text(f.render()), /synthetic-setup-only/);
  assert.match(f.text(f.render()), /Current session: aal2/);
});
test("verification failure preserves the factor and does not claim AAL2 success", async () => {
  const f = fixture();
  await loaded(f);
  f.securityRespond = async () => {
    throw new Error("Authenticator verification failed");
  };
  f.find(f.render(), "form").props.onSubmit({ preventDefault() {} });
  await flush();
  assert.equal(f.saved, 0);
  assert.match(f.text(f.render()), /Authenticator verification failed/);
  assert.doesNotMatch(f.text(f.render()), /Authenticator verified\./);
});
