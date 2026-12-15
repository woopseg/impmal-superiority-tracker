import { MODULE_ID, troopThreshold, roundGain, newIds, pcChanges, applyDelta } from "./logic.mjs";
import { SuperiorityHud } from "./hud.mjs";
import { startMomentum } from "./momentum.mjs";

const S = (key) => game.settings.get(MODULE_ID, key);
/** the active window, whichever system is running */
let activeHud = null;
const hudRefresh = (fn) => activeHud?.[fn]?.();
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/* ---------- settings ---------- */

Hooks.once("init", () => {
  const reg = (key, data) => game.settings.register(MODULE_ID, key, data);
  const num = (key, def, extra = {}) =>
    reg(key, {
      name: `IMSUP.Settings.${extra.label ?? key}.Name`,
      hint: `IMSUP.Settings.${extra.label ?? key}.Hint`,
      scope: "world", config: true, type: Number, default: def,
      range: { min: 0, max: 20, step: 1 },
      requiresReload: false,
    });

  if (game.system.id === "impmal") {
    reg("auto", { name: "IMSUP.Settings.Auto.Name", hint: "IMSUP.Settings.Auto.Hint", scope: "world", config: true, type: Boolean, default: true });
    reg("troopMode", {
      name: "IMSUP.Settings.TroopMode.Name", hint: "IMSUP.Settings.TroopMode.Hint",
      scope: "world", config: true, type: String, default: "highest",
      choices: { highest: "IMSUP.Settings.TroopModeHighest", fixed: "IMSUP.Settings.TroopModeFixed" },
    });
    reg("troopFixed", {
      name: "IMSUP.Settings.TroopFixed.Name", hint: "IMSUP.Settings.TroopFixed.Hint",
      scope: "world", config: true, type: Number, default: 5, range: { min: 1, max: 30, step: 1 },
    });
    num("troopGain", 1, { label: "TroopGain" });
    num("eliteGain", 1, { label: "EliteGain" });
    num("leaderGain", 1, { label: "LeaderGain" });
    num("critLoss", 1, { label: "CritLoss" });
    num("defeatLoss", 1, { label: "DefeatLoss" });
    reg("minValue", {
      name: "IMSUP.Settings.Min.Name", hint: "IMSUP.Settings.Min.Hint",
      scope: "world", config: true, type: Number, default: 0, range: { min: -10, max: 10, step: 1 },
    });
    reg("announce", {
      name: "IMSUP.Settings.Announce.Name", scope: "world", config: true, type: String, default: "gm",
      choices: { gm: "IMSUP.Settings.AnnounceGM", public: "IMSUP.Settings.AnnouncePublic", none: "IMSUP.Settings.AnnounceNone" },
    });
  }
  if (game.system.id === "wfrp4e") {
    reg("showEnemies", { name: "IMSUP.Settings.ShowEnemies.Name", hint: "IMSUP.Settings.ShowEnemies.Hint", scope: "world", config: true, type: Boolean, default: true, onChange: () => hudRefresh("schedule") });
  }
  reg("hudShow", {
    name: "IMSUP.Settings.HudShow.Name", hint: "IMSUP.Settings.HudShow.Hint",
    scope: "world", config: true, type: String, default: game.system.id === "wfrp4e" ? "combat" : "always",
    choices: { always: "IMSUP.Settings.HudShowAlways", combat: "IMSUP.Settings.HudShowCombat", never: "IMSUP.Settings.HudShowNever" },
    onChange: () => hudRefresh("refreshVisibility"),
  });
  reg("hudEnabled", {
    name: "IMSUP.Settings.HudEnabled.Name", hint: "IMSUP.Settings.HudEnabled.Hint",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => hudRefresh("refreshVisibility"),
  });
  reg("hudScale", {
    name: "IMSUP.Settings.HudScale.Name", hint: "IMSUP.Settings.HudScale.Hint",
    scope: "client", config: true, type: Number, default: 100, range: { min: 50, max: 250, step: 10 },
    onChange: () => { hudRefresh("applyScale"); hudRefresh("applyPosition"); },
  });
  reg("hudPos", { scope: "client", config: false, type: Object, default: { fx: 0.72, fy: 0.08 } });
});

Hooks.once("ready", () => {
  if (game.system.id === "impmal") {
    SuperiorityHud.init();
    activeHud = SuperiorityHud;
  } else if (game.system.id === "wfrp4e") {
    activeHud = startMomentum(); // null on a pure 4e world: nothing is started
  }
});

/* ---------- automation (active GM only) ---------- */

const isActiveGM = () => game.system.id === "impmal" && game.user.isGM && (game.users.activeGM ? game.users.activeGM.isSelf : true);
const flag = (combat, key) => combat.getFlag(MODULE_ID, key);

// Everything that touches Superiority goes through one queue, so two events never read the same old value.
let queue = Promise.resolve();
const enqueue = (fn) => {
  queue = queue.then(fn).catch((e) => console.error(`${MODULE_ID} |`, e));
  return queue;
};

const pcName = (combat, id) => combat.combatants.get(id)?.name ?? "?";

async function announce(from, to, lines) {
  const mode = S("announce");
  if (mode === "none" || !lines.length) return;
  const esc = foundry.utils.escapeHTML ?? ((s) => s);
  const content = `<div class="impmal"><strong>${esc(t("IMSUP.Chat.Header"))}: ${esc(t("IMSUP.Chat.Changed", { from, to }))}</strong><br>${lines
    .map(esc)
    .join("<br>")}</div>`;
  const data = { content, speaker: { alias: t("IMSUP.Title") } };
  if (mode === "gm") data.whisper = ChatMessage.getWhisperRecipients("GM").map((u) => u.id);
  await ChatMessage.create(data);
}

async function changeSuperiority(delta, lines) {
  if (!delta) return;
  const cur = Number(game.settings.get("impmal", "superiority")) || 0;
  const { value } = applyDelta(cur, delta, S("minValue"));
  if (value === cur) return;
  await game.settings.set("impmal", "superiority", value);
  await announce(cur, value, lines);
}

const pcsOf = (combat) =>
  combat.combatants
    .filter((c) => c.actor?.type === "character")
    .map((c) => ({ id: c.id, crits: c.actor.system?.combat?.criticals?.value ?? 0, defeated: c.isDefeated }));

/** Party members: first Critical Wound and defeat. Safe to call any number of times. */
async function checkParty(combat) {
  if (!combat?.started || !S("auto")) return;
  const { critNew, defNew, state } = pcChanges(pcsOf(combat), flag(combat, "pc"));
  const before = flag(combat, "pc");
  if (JSON.stringify(before) !== JSON.stringify(state)) await combat.setFlag(MODULE_ID, "pc", state);

  const critLoss = S("critLoss");
  const defLoss = S("defeatLoss");
  const lines = [];
  let delta = 0;
  if (critNew.length && critLoss) {
    delta -= critNew.length * critLoss;
    lines.push(t("IMSUP.Chat.Crit", { names: critNew.map((id) => pcName(combat, id)).join(", ") }));
  }
  if (defNew.length && defLoss) {
    delta -= defNew.length * defLoss;
    lines.push(t("IMSUP.Chat.Defeat", { names: defNew.map((id) => pcName(combat, id)).join(", ") }));
  }
  await changeSuperiority(delta, lines);
}

const npcs = (combat) => combat.combatants.filter((c) => c.actor?.type === "npc");

/** NPCs defeated during the round that just ended. */
async function checkRound(combat, round) {
  if (!combat?.started || !S("auto")) return;
  const defeated = npcs(combat).filter((c) => c.isDefeated);
  const ids = defeated.map((c) => c.id);
  const accounted = flag(combat, "accounted");

  if (accounted === undefined) { // module enabled mid-combat: take a baseline, count nothing
    await combat.setFlag(MODULE_ID, "accounted", ids);
    await combat.setFlag(MODULE_ID, "lastRound", round);
    return;
  }

  const fresh = new Set(newIds(ids, accounted));
  const counts = { troop: 0, elite: 0, leader: 0 };
  for (const c of defeated) if (fresh.has(c.id) && c.actor.system.role in counts) counts[c.actor.system.role]++;

  const resolves = npcs(combat)
    .filter((c) => ["troop", "leader"].includes(c.actor.system.role))
    .map((c) => c.actor.system.combat?.resolve);
  const threshold = troopThreshold({ mode: S("troopMode"), fixed: S("troopFixed"), resolves });
  const { total, parts } = roundGain(
    counts,
    { troopGain: S("troopGain"), eliteGain: S("eliteGain"), leaderGain: S("leaderGain") },
    threshold
  );

  await combat.setFlag(MODULE_ID, "accounted", ids);
  await combat.setFlag(MODULE_ID, "lastRound", round);
  const lines = parts.map((p) =>
    t(`IMSUP.Chat.${p.key[0].toUpperCase()}${p.key.slice(1)}`, { count: p.count, threshold: p.threshold })
  );
  await changeSuperiority(total, lines);
}

/* debounce: many hooks fire for one change (status effect, token, combatant) */
const timers = new Map();
function scheduleParty(combat) {
  if (!isActiveGM() || !combat?.started) return;
  clearTimeout(timers.get(combat.id));
  timers.set(combat.id, setTimeout(() => enqueue(() => checkParty(combat)), 300));
}
const activeCombat = () => game.combats?.find((c) => c.started && c.active) ?? game.combat;

Hooks.on("combatStart", (combat) => {
  if (!isActiveGM()) return;
  enqueue(async () => {
    await combat.setFlag(MODULE_ID, "pc", { base: {}, crit: [], def: [] });
    await combat.setFlag(MODULE_ID, "accounted", []);
    await combat.setFlag(MODULE_ID, "lastRound", combat.round ?? 1);
    await checkParty(combat);
  });
});

Hooks.on("updateCombat", (combat, changes) => {
  if (!isActiveGM() || !combat.started) return;
  if (changes.round === undefined) return;
  const last = flag(combat, "lastRound");
  if (last !== undefined && changes.round <= last) return; // going back or repeating a round
  enqueue(() => checkRound(combat, changes.round));
  scheduleParty(combat);
});

const poke = () => scheduleParty(activeCombat());
Hooks.on("updateCombatant", poke);
Hooks.on("createCombatant", poke);
Hooks.on("createActiveEffect", poke);
Hooks.on("deleteActiveEffect", poke);
Hooks.on("updateActor", (actor, changes) => {
  if (actor.type === "character") poke();
});
Hooks.on("createItem", (item) => { if (item.parent?.type === "character") poke(); });
Hooks.on("deleteItem", (item) => { if (item.parent?.type === "character") poke(); });

/* API for macros: game.modules.get("impmal-superiority-tracker").api */
Hooks.once("ready", () => {
  const mod = game.modules.get(MODULE_ID);
  if (mod && game.system.id === "impmal") {
    mod.api = {
      adjust: (delta) => SuperiorityHud.manualChange(delta),
      get: () => SuperiorityHud.getValue(),
    };
  }
});
