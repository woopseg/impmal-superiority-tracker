import test from "node:test";
import assert from "node:assert/strict";
import { troopThreshold, roundGain, newIds, pcChanges, applyDelta } from "../scripts/logic.mjs";

test("threshold: highest Resolve", () => {
  assert.equal(troopThreshold({ mode: "highest", resolves: [3, 5, 4] }), 5);
  assert.equal(troopThreshold({ mode: "highest", resolves: [] }), null);
  assert.equal(troopThreshold({ mode: "highest", resolves: [undefined, "x"] }), null);
});
test("threshold: fixed", () => {
  assert.equal(troopThreshold({ mode: "fixed", fixed: 4 }), 4);
  assert.equal(troopThreshold({ mode: "fixed", fixed: 0 }), null);
});
test("roundGain: troops reach the threshold exactly once", () => {
  const cfg = { troopGain: 1, eliteGain: 1, leaderGain: 1 };
  assert.equal(roundGain({ troop: 4 }, cfg, 5).total, 0);
  assert.equal(roundGain({ troop: 5 }, cfg, 5).total, 1);
  assert.equal(roundGain({ troop: 12 }, cfg, 5).total, 1);
  assert.equal(roundGain({ troop: 9 }, cfg, null).total, 0);
});
test("roundGain: elites and leaders per head, zero disables", () => {
  const r = roundGain({ troop: 5, elite: 2, leader: 1 }, { troopGain: 1, eliteGain: 1, leaderGain: 2 }, 5);
  assert.equal(r.total, 1 + 2 + 2);
  assert.deepEqual(r.parts.map((p) => p.key), ["troop", "elite", "leader"]);
  assert.equal(roundGain({ elite: 3 }, { eliteGain: 0 }, null).total, 0);
});
test("newIds", () => {
  assert.deepEqual(newIds(["a", "b", "c"], ["b"]), ["a", "c"]);
  assert.deepEqual(newIds([], ["b"]), []);
});
test("pcChanges: baseline, first crit once, defeat once", () => {
  let r = pcChanges([{ id: "p1", crits: 1, defeated: false }, { id: "p2", crits: 0, defeated: false }]);
  assert.deepEqual([r.critNew, r.defNew], [[], []]); // existing crit at start is not a penalty
  r = pcChanges([{ id: "p1", crits: 2, defeated: false }, { id: "p2", crits: 1, defeated: false }], r.state);
  assert.deepEqual(r.critNew, ["p1", "p2"]);
  r = pcChanges([{ id: "p1", crits: 3, defeated: true }, { id: "p2", crits: 2, defeated: false }], r.state);
  assert.deepEqual(r.critNew, []); // already penalised
  assert.deepEqual(r.defNew, ["p1"]);
  r = pcChanges([{ id: "p1", crits: 3, defeated: false }], r.state);
  r = pcChanges([{ id: "p1", crits: 3, defeated: true }], r.state);
  assert.deepEqual(r.defNew, []); // toggling does not stack
});
test("pcChanges does not mutate its input state", () => {
  const st = { base: { a: 0 }, crit: [], def: [] };
  pcChanges([{ id: "a", crits: 1, defeated: true }], st);
  assert.deepEqual(st, { base: { a: 0 }, crit: [], def: [] });
});
test("applyDelta respects the minimum", () => {
  assert.deepEqual(applyDelta(1, -3, 0), { value: 0, applied: -1 });
  assert.deepEqual(applyDelta(2, 1, 0), { value: 3, applied: 1 });
  assert.deepEqual(applyDelta(0, -1, -2), { value: -1, applied: -1 });
});

import { is5eWorld, momentumRows } from "../scripts/logic.mjs";
test("is5eWorld: pure 4e world stays off even with default-true booleans", () => {
  const e4 = { tests: false, careerAdvancement: false, advancementCosts: false, armourCriticals: "4e", darkDeals: true, resilienceResolve: true, ambitions: false };
  assert.equal(is5eWorld(e4), false);
  assert.equal(is5eWorld(undefined), false);
});
test("is5eWorld: any 5e switch turns it on", () => {
  const base = { tests: false, careerAdvancement: false, advancementCosts: false, armourCriticals: "4e", ambitions: false };
  for (const k of ["tests", "careerAdvancement", "advancementCosts", "ambitions"]) {
    assert.equal(is5eWorld({ ...base, [k]: true }), true, k);
  }
  assert.equal(is5eWorld({ ...base, armourCriticals: "5e" }), true);
});
test("momentumRows: visibility rules", () => {
  const all = [
    { id: "pc", isPC: true, hidden: false, momentum: true },
    { id: "pc0", isPC: true, hidden: false, momentum: false },
    { id: "foe", isPC: false, hidden: false, momentum: true },
    { id: "ambush", isPC: false, hidden: true, momentum: true },
  ];
  const ids = (o) => momentumRows(all, o).map((r) => r.id);
  assert.deepEqual(ids({ isGM: true, showEnemies: false }), ["pc", "foe", "ambush"]);
  assert.deepEqual(ids({ isGM: false, showEnemies: true }), ["pc", "foe"]);
  assert.deepEqual(ids({ isGM: false, showEnemies: false }), ["pc"]);
});
