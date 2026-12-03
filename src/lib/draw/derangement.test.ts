import test from "node:test";
import assert from "node:assert/strict";
import { generateSattoloDerangement, verifyDerangement } from "./derangement.ts";

test("rejects fewer than 2 participants", () => {
  assert.throws(() => generateSattoloDerangement([]));
  assert.throws(() => generateSattoloDerangement(["only-one"]));
});

test("guarantees 100% derangement and single cycle across 1,000 randomized trials", () => {
  for (const n of [2, 3, 5, 17, 50]) {
    const participants = Array.from({ length: n }, (_, i) => `member-${i + 1}`);

    for (let trial = 0; trial < 200; trial++) {
      const mapping = generateSattoloDerangement(participants);
      const check = verifyDerangement(participants, mapping);
      assert.equal(check.valid, true, check.reason);

      // Verify single Hamiltonian cycle (no isolated 2-person loops when n >= 3)
      const visited = new Set<string>();
      let curr = participants[0];
      while (!visited.has(curr)) {
        visited.add(curr);
        curr = mapping.get(curr)!;
      }
      assert.equal(visited.size, n, `Expected single cycle of length ${n}`);
      assert.equal(curr, participants[0]);
    }
  }
});

test("verifyDerangement detects self-draws and duplicates", () => {
  const selfDraw = new Map([
    ["A", "A"],
    ["B", "B"],
  ]);
  assert.equal(verifyDerangement(["A", "B"], selfDraw).valid, false);

  const duplicateTarget = new Map([
    ["A", "B"],
    ["B", "B"],
    ["C", "A"],
  ]);
  assert.equal(verifyDerangement(["A", "B", "C"], duplicateTarget).valid, false);
});
