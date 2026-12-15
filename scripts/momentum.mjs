import { MODULE_ID, is5eWorld, momentumRows } from "./logic.mjs";
import { FloatingHud } from "./hud.mjs";

/** WFRP 5e rules: Momentum is a yes/no status per character. The system itself gains and removes it. */
class MomentumHud extends FloatingHud {
  id = "ims-hud";
  titleKey = "IMSUP.Momentum.Title";
  pending = false;

  buildBody() {
    this.el.classList.add("momentum");
    this.list = document.createElement("div");
    this.list.className = "ims-list";
    this.body.appendChild(this.list);
  }

  rows() {
    const combat = game.combat;
    if (!combat) return [];
    const all = combat.combatants.map((c) => ({
      id: c.id,
      name: c.token?.name ?? c.name,
      img: c.token?.texture?.src ?? c.img,
      isPC: c.actor?.type === "character",
      hidden: !!(c.hidden || c.token?.hidden),
      momentum: !!c.actor?.system?.status?.momentum,
    }));
    return momentumRows(all, {
      isGM: game.user.isGM,
      showEnemies: game.settings.get(MODULE_ID, "showEnemies"),
    });
  }

  render() {
    if (!this.el) return;
    const rows = this.rows();
    this.list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "ims-empty";
      empty.textContent = game.i18n.localize("IMSUP.Momentum.Empty");
      this.list.appendChild(empty);
    }
    for (const r of rows) {
      const row = document.createElement("div");
      row.className = "ims-entry" + (r.isPC ? "" : " enemy");
      const img = document.createElement("img");
      img.src = r.img || "";
      img.alt = "";
      const name = document.createElement("span");
      name.textContent = r.name;
      row.append(img, name);
      if (game.user.isGM) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ims-btn ims-x";
        b.textContent = "×";
        b.setAttribute("aria-label", game.i18n.localize("IMSUP.Momentum.Remove"));
        b.dataset.tooltip = game.i18n.localize("IMSUP.Momentum.Remove");
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const actor = game.combat?.combatants.get(r.id)?.actor;
          if (actor) actor.update({ "system.status.momentum": false });
        });
        row.appendChild(b);
      }
      this.list.appendChild(row);
    }
    this.el.classList.toggle("has-momentum", rows.length > 0);
    this.refreshVisibility();
    this.applyPosition();
  }

  /** Many hooks fire for one change; draw once per frame. */
  schedule() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.render();
    });
  }

  init() {
    this.start();
    this.render();
    const events = [
      "updateActor", "updateToken", "createActiveEffect", "deleteActiveEffect",
      "createCombat", "deleteCombat", "updateCombat", "combatStart",
      "createCombatant", "deleteCombatant", "updateCombatant",
    ];
    for (const h of events) Hooks.on(h, () => this.schedule());
  }
}

/** Starts the Momentum window when the world uses any 5e rule switch. */
export function startMomentum() {
  if (game.system.id !== "wfrp4e") return null;
  if (!is5eWorld(game.wfrp5e)) return null; // pure 4e: do nothing
  const hud = new MomentumHud();
  hud.init();
  return hud;
}
