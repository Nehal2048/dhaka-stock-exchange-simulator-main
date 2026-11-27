/* eslint-disable @typescript-eslint/no-require-imports -- Node-only regression tests. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function fixture(choice, systemDark = false) {
  const storage = new Map(choice ? [["dse.theme", choice]] : []);
  const attributes = new Map();
  let systemChange;
  const media = {
    matches: systemDark,
    addEventListener: (_, fn) => {
      systemChange = fn;
    },
    removeEventListener: () => {},
  };
  const context = vm.createContext({
    exports: {},
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    document: {
      documentElement: { setAttribute: (k, v) => attributes.set(k, v) },
    },
    matchMedia: () => media,
  });
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../lib/theme.ts"), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    },
  ).outputText;
  vm.runInContext(code, context);
  return {
    api: context.exports,
    storage,
    attributes,
    paint: () => vm.runInContext(context.exports.themeScript, context),
    system: (dark) => {
      media.matches = dark;
      systemChange?.();
    },
  };
}
test("pre-paint theme respects saved preference over opposite system theme", () => {
  for (const [saved, os] of [
    ["light", true],
    ["dark", false],
  ]) {
    const f = fixture(saved, os);
    f.paint();
    assert.equal(f.attributes.get("data-theme"), saved);
  }
});
test("theme changes persist and pre-paint reload applies the same choice", () => {
  const f = fixture("light", false);
  let notifications = 0;
  const unsubscribe = f.api.subscribeToTheme(() => {
    notifications++;
  });
  f.api.setThemeChoice("dark");
  assert.equal(f.storage.get("dse.theme"), "dark");
  assert.equal(f.attributes.get("data-theme"), "dark");
  f.paint();
  assert.equal(f.attributes.get("data-theme"), "dark");
  assert.equal(notifications, 1);
  unsubscribe();
});
test("system theme follows OS only when no explicit preference is saved", () => {
  const f = fixture(undefined, true);
  f.paint();
  assert.equal(f.attributes.get("data-theme"), "dark");
  f.api.subscribeToTheme(() => {});
  f.system(false);
  assert.equal(f.attributes.get("data-theme"), "light");
  f.api.setThemeChoice("light");
  f.system(true);
  assert.equal(f.attributes.get("data-theme"), "light");
});
