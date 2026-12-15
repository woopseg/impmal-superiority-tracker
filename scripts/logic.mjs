// Pure rules logic: no Foundry globals, so it can be unit-tested with node.

export const MODULE_ID = "impmal-superiority-tracker";

/**
 * Number of defeated Troops in one round that is needed for a Superiority gain.
 * mode "highest": highest Resolve among Troops and Leaders of the combat.
 * mode "fixed":   a fixed number.
 * Returns null when it cannot be determined (then Troops give nothing).
 */
export function troopThreshold({ mode, fixed, resolves = [] }) {
  if (mode === "fixed") {
    const n = Math.floor(Number(fixed));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const valid = resolves.map(Number).filter(Number.isFinite);
  const max = valid.length ? Math.max(...valid) : 0;
  return max > 0 ? max : null;
}

/**
 * Superiority gain for the NPCs defeated during the round that just ended.
 * counts: {troop, elite, leader}; cfg: {troopGain, eliteGain, leaderGain}
 */
export function roundGain(counts, cfg, threshold) {
  const parts = [];
  const troop = counts.troop ?? 0;
  const elite = counts.elite ?? 0;
  const leader = counts.leader ?? 0;
  if (threshold && troop >= threshold && cfg.troopGain) {
    parts.push({ key: "troop", count: troop, gain: cfg.troopGain, threshold });
  }
  if (elite > 0 && cfg.eliteGain) parts.push({ key: "elite", count: elite, gain: elite * cfg.eliteGain });
  if (leader > 0 && cfg.leaderGain) parts.push({ key: "leader", count: leader, gain: leader * cfg.leaderGain });
  return { total: parts.reduce((s, p) => s + p.gain, 0), parts };
}

/** Ids present in `current` but not in `accounted`. */
export function newIds(current, accounted) {
  const seen = new Set(accounted);
  return current.filter((id) => !seen.has(id));
}

/**
 * Party-member events since the last check.
 * pcs: [{id, crits, defeated}]
 * state: {base: {id: crits at the start}, crit: [ids already penalised], def: [ids already penalised]}
 * Returns the ids to penalise and the new state. The input is not mutated.
 */
export function pcChanges(pcs, state = {}) {
  const base = { ...(state.base ?? {}) };
  const crit = [...(state.crit ?? [])];
  const def = [...(state.def ?? [])];
  const critNew = [];
  const defNew = [];
  for (const pc of pcs) {
    const value = Number(pc.crits) || 0;
    if (base[pc.id] === undefined) base[pc.id] = value; // first sighting: baseline, no penalty
    if (value > base[pc.id] && !crit.includes(pc.id)) {
      crit.push(pc.id);
      critNew.push(pc.id);
    }
    if (pc.defeated && !def.includes(pc.id)) {
      def.push(pc.id);
      defNew.push(pc.id);
    }
  }
  return { critNew, defNew, state: { base, crit, def } };
}

/** New Superiority value after a change, never below `min`. */
export function applyDelta(current, delta, min = 0) {
  const cur = Number(current) || 0;
  const value = Math.max(Number(min) || 0, cur + delta);
  return { value, applied: value - cur };
}

/**
 * True when the WFRP world uses any 5th edition rule switch.
 * `wfrp5e` is the system's own `game.wfrp5e`. Only switches that default to 4e count:
 * darkDeals and resilienceResolve are `true` even in a pure 4e world, so they are ignored.
 */
export function is5eWorld(wfrp5e) {
  if (!wfrp5e) return false;
  return !!(
    wfrp5e.tests ||
    wfrp5e.careerAdvancement ||
    wfrp5e.advancementCosts ||
    wfrp5e.ambitions ||
    wfrp5e.armourCriticals === "5e"
  );
}

/**
 * Entries for the Momentum window.
 * all: [{id, name, img, isPC, hidden, momentum}]
 * Players never see hidden combatants; enemies are shown to players only if `showEnemies`.
 */
export function momentumRows(all, { isGM, showEnemies }) {
  return all.filter((c) => {
    if (!c.momentum) return false;
    if (isGM) return true;
    if (c.hidden) return false;
    return c.isPC || showEnemies;
  });
}
