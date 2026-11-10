/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { loadFeature } = require("./feature-loader.cjs");
function fixture() {
  let index = 0,
    now = 1000,
    calls = 0,
    get = async () => ({ avatarUrl: "/renewed.png" });
  const slots = [],
    effects = [],
    timers = new Map(),
    listeners = new Map();
  let timerId = 0;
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
  const document = {
    visibilityState: "visible",
    addEventListener: (n, f) => listeners.set(n, f),
    removeEventListener: (n) => listeners.delete(n),
  };
  const feature = loadFeature(
    path.join(__dirname, "../app/profile/use-private-avatar.ts"),
    (name) =>
      name === "react"
        ? hooks
        : name === "@/lib/profile-api"
          ? {
              profileApi: {
                get: () => {
                  calls++;
                  return get();
                },
              },
            }
          : undefined,
    {
      Date: class extends Date {
        static now() {
          return now;
        }
      },
      document,
      window: {
        addEventListener: (n, f) => listeners.set(n, f),
        removeEventListener: (n) => listeners.delete(n),
      },
      setTimeout: (fn) => {
        timers.set(++timerId, fn);
        return timerId;
      },
      clearTimeout: (id) => timers.delete(id),
    },
  );
  return {
    render(source = "/original.png") {
      index = 0;
      const result = feature.usePrivateAvatar(source);
      while (effects.length) effects.shift()();
      return result;
    },
    get calls() {
      return calls;
    },
    set get(fn) {
      get = fn;
    },
    document,
    listeners,
    advance(ms) {
      now += ms;
      const callbacks = [...timers.values()];
      timers.clear();
      callbacks.forEach((fn) => fn());
    },
    unmount() {
      slots.forEach((s) => s?.cleanup?.());
    },
    get timerCount() {
      return timers.size;
    },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
test("private avatar renews before expiry without mutations and defers while hidden", async () => {
  const f = fixture();
  f.render();
  assert.equal(f.calls, 0);
  f.document.visibilityState = "hidden";
  f.advance(240000);
  assert.equal(f.calls, 0);
  f.document.visibilityState = "visible";
  f.listeners.get("visibilitychange")();
  await flush();
  assert.equal(f.calls, 1);
  const picture = f.render();
  assert.equal(picture.src, "/renewed.png");
  picture.loaded();
  f.render();
  f.advance(240000);
  await flush();
  assert.equal(f.calls, 2);
});
test("broken image receives one automatic attempt, then only explicit retry", async () => {
  const f = fixture();
  let p = f.render();
  p.imageFailed();
  p.imageFailed();
  await flush();
  assert.equal(f.calls, 1);
  p = f.render();
  p.imageFailed();
  p = f.render();
  assert.equal(p.failed, true);
  p.imageFailed();
  await flush();
  assert.equal(f.calls, 1);
  p.retry();
  await flush();
  assert.equal(f.calls, 2);
  p = f.render();
  p.loaded();
  assert.equal(p.failed, false);
});
test("failed renewal exposes retry without automatic request loop", async () => {
  const f = fixture();
  f.get = async () => {
    throw new Error("offline");
  };
  f.render().imageFailed();
  await flush();
  assert.equal(f.render().failed, true);
  f.advance(1000000);
  await flush();
  assert.equal(f.calls, 1);
  f.get = async () => ({ avatarUrl: "/retry.png" });
  f.render().retry();
  await flush();
  assert.equal(f.render().src, "/retry.png");
});
test("changing source and unmounting discard stale in-flight renewals", async () => {
  const f = fixture();
  let finish;
  f.get = () => new Promise((resolve) => (finish = resolve));
  f.render().imageFailed();
  f.render("/replacement.png");
  finish({ avatarUrl: "/stale.png" });
  await flush();
  assert.equal(f.render("/replacement.png").src, "/replacement.png");
  f.unmount();
  assert.equal(f.timerCount, 0);
  assert.equal(f.listeners.size, 0);
});
