/**
 * Runs the original rule and store tests (../tests/*.test.js, 47 tests) against the COPIES in
 * src/legacy/ that the React app uses, so the REACT: edits can never break a rule.
 * Run: node tests/legacy-rules.cjs
 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const app = path.join(__dirname, ".."), repo = path.join(app, "..");
const ctx = { console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, setTimeout };
ctx.window = ctx; ctx.crypto = globalThis.crypto;
vm.createContext(ctx);
["src/legacy/config.js", "src/legacy/rules.js", "src/legacy/store.js", "src/legacy/analytics.js", "src/legacy/xlsx.js"].map((f) => path.join(app, f))
  .concat(["tests/memory-storage.js", "tests/harness.js", "tests/rules.test.js", "tests/store.test.js"].map((f) => path.join(repo, f)))
  .forEach((f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f }));
ctx.T.run((name, ok, msg) => { if (!ok) console.log(`FAIL ${name}\n     ${msg}`); })
  .then((r) => { const bad = r.filter((x) => !x.ok).length; console.log(`legacy rules on the React copies: ${r.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0); });
