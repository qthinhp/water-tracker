// Exercises the real scanGuard.ts against a localStorage stub.
import assert from "node:assert/strict";
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const g = await import("./scanGuard.ts");

assert.equal(g.secondsSinceLastScan("abc123"), null, "unseen bottle has no history");

g.rememberScan("abc123");
const age = g.secondsSinceLastScan("abc123");
assert.ok(age !== null && age < 2, `just-scanned should read ~0s, got ${age}`);
assert.ok(age < g.DOUBLE_SCAN_SECONDS, "an immediate re-tap must hit the guard");

assert.equal(g.secondsSinceLastScan("other9"), null, "guard is per-bottle");

store.set("last-scan-v1", JSON.stringify({ abc123: Date.now() - 91_000 }));
const older = g.secondsSinceLastScan("abc123");
assert.ok(older >= g.DOUBLE_SCAN_SECONDS, `a 91s-old scan must pass the guard, got ${older}s`);

store.set("last-scan-v1", JSON.stringify({ abc123: Date.now() }));
g.forgetLastScan("abc123");
assert.equal(g.secondsSinceLastScan("abc123"), null, "undo must clear the guard");

// corrupt storage must not break scanning
store.set("last-scan-v1", "{not json");
assert.equal(g.secondsSinceLastScan("abc123"), null, "corrupt storage degrades safely");

// the store stays bounded
store.delete("last-scan-v1");
for (let i = 0; i < 30; i++) g.rememberScan(`b${i}`);
assert.ok(Object.keys(JSON.parse(store.get("last-scan-v1"))).length <= 20, "store stays bounded");

console.log("✓ records scans, blocks re-taps, per-bottle, expires at 90s, clears on undo, bounded, crash-safe");
console.log("ALL DOUBLE-SCAN GUARD TESTS PASSED ✅");
