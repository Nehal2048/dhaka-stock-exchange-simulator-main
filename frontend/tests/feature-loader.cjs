/* eslint-disable @typescript-eslint/no-require-imports */
// Load real feature Views and their extracted hooks into one isolated mocked environment.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function loadFeature(file, resolve, sandbox = {}) {
  const cache = new Map();
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const loaded = { exports: {} };
    cache.set(filename, loaded);
    const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    const dependency = (name) => {
      const mocked = resolve(name);
      if (mocked !== undefined) return mocked;
      if (!name.startsWith("."))
        throw new Error(`Unmocked dependency: ${name}`);
      const base = path.resolve(path.dirname(filename), name);
      const source = [base + ".ts", base + ".tsx"].find((candidate) =>
        fs.existsSync(candidate),
      );
      if (!source) throw new Error(`Missing feature dependency: ${name}`);
      return load(source);
    };
    vm.runInNewContext(
      `(function(require,module,exports){${code}\n})`,
      sandbox,
    )(dependency, loaded, loaded.exports);
    return loaded.exports;
  }
  const filename = process.env.DSE_FEATURE_SOURCE_ROOT
    ? path.join(
        process.env.DSE_FEATURE_SOURCE_ROOT,
        path.relative(path.resolve(__dirname, ".."), path.resolve(file)),
      )
    : path.resolve(file);
  return load(filename);
}
exports.loadFeature = loadFeature;
