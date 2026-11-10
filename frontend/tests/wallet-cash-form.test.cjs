/* eslint-disable @typescript-eslint/no-require-imports, @next/next/no-assign-module-variable -- Node CommonJS test harness transpiles modules without changing app build configuration. */
// Component state-flow tests with isolated React hooks, mocked services and storage.
// No browser login, live network or Supabase client is used.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadFeature } = require("./feature-loader.cjs");
const path = require("node:path");
function fixture(saved) {
  const values = [];
  let index = 0;
  let effects = [];
  let keyCount = 0;
  let calls = [];
  let refreshes = 0;
  const storage = new Map(
    saved ? [["dse.wallet.pending.owner", JSON.stringify(saved)]] : [],
  );
  let respond = async () => ({
    referenceId: "fixture-ref",
    balanceAfter: "101.00",
  });
  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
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
    useEffect: (effect) => {
      const i = index++;
      if (!(i in values)) {
        values[i] = true;
        effects.push(effect);
      }
    },
  };
  const jsx = (type, props) => ({ type, props: props ?? {} });
  const sandbox = {
    Error,
    sessionStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    crypto: {
      randomUUID: () => {
        keyCount++;
        return "fixture-key-" + keyCount;
      },
    },
    setTimeout,
    clearTimeout,
  };
  const module = {
    exports: loadFeature(
      path.join(__dirname, "../app/wallet/wallet-cash-form.tsx"),
      (name) => {
        if (name === "react") return hooks;
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
        if (name === "@/lib/api") return { ApiError };
        if (name === "../profile/profile-shell")
          return { button: "button", card: "card", input: "input" };
        if (name === "@/lib/wallet-api")
          return {
            bdt: (v) => "BDT " + v,
            walletApi: {
              deposit: async (body) => {
                calls.push({ kind: "deposit", body });
                return respond();
              },
              withdraw: async (body) => {
                calls.push({ kind: "withdraw", body });
                return respond();
              },
            },
          };
        return undefined;
      },
      sandbox,
    ),
  };
  const render = () => {
    index = 0;
    const tree = module.exports.WalletCashForm({
      userId: "owner",
      refresh: async () => {
        refreshes++;
      },
    });
    while (effects.length) effects.shift()();
    return tree;
  };
  function nodes(tree) {
    if (!tree || typeof tree !== "object") return [];
    return [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
  }
  const text = (node) =>
    typeof node === "string"
      ? node
      : typeof node === "number"
        ? String(node)
        : node?.props
          ? [node.props.children].flat(Infinity).map(text).join("")
          : "";
  const find = (tree, type, label) => {
    const node = nodes(tree).find(
      (n) => n.type === type && (!label || text(n).includes(label)),
    );
    assert.ok(node, `Missing ${type}: ${label}`);
    return node;
  };
  render();
  return {
    render,
    find,
    text,
    storage,
    calls,
    get keyCount() {
      return keyCount;
    },
    get refreshes() {
      return refreshes;
    },
    set respond(fn) {
      respond = fn;
    },
    ApiError,
  };
}
function prepare(f) {
  let tree = f.render();
  f.find(tree, "input").props.onChange({ target: { value: "10.50" } });
  tree = f.render();
  f.find(tree, "form").props.onSubmit({ preventDefault() {} });
  return f.render();
}
test("confirmation required; successful submit persists before dispatch and refreshes activity", async () => {
  const f = fixture();
  let tree = prepare(f);
  assert.equal(f.calls.length, 0);
  assert.ok(f.text(tree).includes("Confirm deposit"));
  assert.equal(f.keyCount, 1);
  f.respond = async () => {
    assert.ok(f.storage.has("dse.wallet.pending.owner"));
    return { referenceId: "fixture-ref", balanceAfter: "101.00" };
  };
  await f.find(tree, "button", "Confirm transaction").props.onClick();
  assert.equal(f.calls.length, 1);
  assert.equal(f.refreshes, 1);
  assert.equal(f.storage.size, 0);
  assert.ok(f.text(f.render()).includes("Confirmed virtual deposit"));
});
test("uncertain failure locks payload and retries original key without generating a second operation", async () => {
  const f = fixture();
  let tree = prepare(f);
  f.respond = async () => {
    throw new Error("offline");
  };
  await f.find(tree, "button", "Confirm transaction").props.onClick();
  tree = f.render();
  assert.ok(f.text(tree).includes("Retry same request"));
  assert.ok(f.storage.size === 1);
  assert.ok(!f.text(tree).includes("Back"));
  f.respond = async () => ({
    referenceId: "fixture-ref",
    balanceAfter: "101.00",
  });
  await f.find(tree, "button", "Retry same request").props.onClick();
  assert.equal(f.keyCount, 1);
  assert.equal(f.calls[0].body.idempotencyKey, f.calls[1].body.idempotencyKey);
  assert.equal(f.calls[0].body.amount, f.calls[1].body.amount);
});
test("reload restores unresolved operation and key without regeneration", async () => {
  const saved = {
    kind: "withdraw",
    amount: "10.50",
    idempotencyKey: "original-saved-key",
  };
  const f = fixture(saved);
  const tree = f.render();
  assert.equal(f.keyCount, 0);
  assert.ok(f.text(tree).includes("Confirm withdrawal"));
  await f.find(tree, "button", "Retry same request").props.onClick();
  assert.equal(f.calls[0].kind, "withdraw");
  assert.equal(f.calls[0].body.idempotencyKey, saved.idempotencyKey);
});
test("double submit is suppressed while in flight and definitive funds rejection permits correction", async () => {
  const f = fixture();
  const tree = prepare(f);
  let reject;
  f.respond = () =>
    new Promise((_, no) => {
      reject = no;
    });
  const first = f.find(tree, "button", "Confirm transaction").props.onClick();
  await f.find(tree, "button", "Confirm transaction").props.onClick();
  assert.equal(f.calls.length, 1);
  assert.ok(f.find(f.render(), "button", "Processing").props.disabled);
  reject(new f.ApiError("Insufficient available funds", 400));
  await first;
  assert.equal(f.storage.size, 0);
  assert.ok(f.find(f.render(), "form"));
  assert.ok(f.text(f.render()).includes("Insufficient available funds"));
});
