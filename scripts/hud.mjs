import { MODULE_ID, applyDelta } from "./logic.mjs";

const DEFAULT_POS = { fx: 0.72, fy: 0.08 };

/** A free-floating, draggable window made of plain DOM (no Foundry Application needed). */
export class FloatingHud {
  el = null;
  id = "ims-hud";
  titleKey = "IMSUP.Title";

  /** Subclasses fill `this.body` and may add buttons. */
  buildBody() {}

  /** Subclasses can add a condition on top of the user's own settings. */
  extraVisible() {
    return true;
  }

  shouldShow() {
    if (!game.settings.get(MODULE_ID, "hudEnabled")) return false;
    const mode = game.settings.get(MODULE_ID, "hudShow");
    if (mode === "never") return false;
    if (mode === "combat" && !game.combats?.some((c) => c.started)) return false;
    return this.extraVisible();
  }

  build() {
    const el = document.createElement("div");
    el.id = this.id;
    el.dataset.tooltip = game.i18n.localize("IMSUP.HudHint");
    if (game.user.isGM) el.classList.add("gm");

    const title = document.createElement("div");
    title.className = "ims-title";
    title.textContent = game.i18n.localize(this.titleKey);
    el.appendChild(title);
    // enableDrag() captures the pointer on `el`, which retargets click/dblclick to `el` itself,
    // so a listener on the title never fires. Listen on the whole HUD and test the original hit point.
    el.addEventListener("dblclick", (ev) => {
      if (ev.target.closest("button")) return;
      const r = title.getBoundingClientRect();
      const inTitle = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      if (inTitle) this.resetPosition();
    });

    this.body = document.createElement("div");
    this.body.className = "ims-body";
    el.appendChild(this.body);

    this.el = el;
    this.buildBody();
    this.enableDrag(el);
    document.body.appendChild(el);
    return el;
  }

  enableDrag(el) {
    let start = null;
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.target.closest("button")) return;
      const rect = el.getBoundingClientRect();
      start = { dx: ev.clientX - rect.left, dy: ev.clientY - rect.top };
      el.setPointerCapture(ev.pointerId);
      el.classList.add("dragging");
      ev.preventDefault();
    });
    el.addEventListener("pointermove", (ev) => {
      if (!start) return;
      this.place(el, ev.clientX - start.dx, ev.clientY - start.dy);
    });
    const end = (ev) => {
      if (!start) return;
      start = null;
      el.classList.remove("dragging");
      try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* already released */ }
      this.savePosition();
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  /** Put the element at pixel coordinates, keeping it fully inside the viewport. */
  place(el, left, top) {
    const w = el.offsetWidth * this.scale();
    const h = el.offsetHeight * this.scale();
    const x = Math.min(Math.max(0, left), Math.max(0, window.innerWidth - w));
    const y = Math.min(Math.max(0, top), Math.max(0, window.innerHeight - h));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  scale() {
    const s = Number(game.settings.get(MODULE_ID, "hudScale"));
    return Number.isFinite(s) ? Math.min(2.5, Math.max(0.5, s / 100)) : 1;
  }

  applyScale() {
    if (this.el) this.el.style.transform = `scale(${this.scale()})`;
  }

  savePosition() {
    const rect = this.el.getBoundingClientRect();
    const fx = window.innerWidth ? rect.left / window.innerWidth : DEFAULT_POS.fx;
    const fy = window.innerHeight ? rect.top / window.innerHeight : DEFAULT_POS.fy;
    game.settings.set(MODULE_ID, "hudPos", { fx, fy }).catch(() => {});
  }

  applyPosition() {
    if (!this.el) return;
    const pos = game.settings.get(MODULE_ID, "hudPos") ?? DEFAULT_POS;
    const fx = Number.isFinite(pos.fx) ? pos.fx : DEFAULT_POS.fx;
    const fy = Number.isFinite(pos.fy) ? pos.fy : DEFAULT_POS.fy;
    this.place(this.el, fx * window.innerWidth, fy * window.innerHeight);
  }

  resetPosition() {
    this.place(this.el, DEFAULT_POS.fx * window.innerWidth, DEFAULT_POS.fy * window.innerHeight);
    game.settings.set(MODULE_ID, "hudPos", { ...DEFAULT_POS }).then(() => this.applyPosition());
  }

  refreshVisibility() {
    if (!this.el) return;
    this.el.hidden = !this.shouldShow();
    if (!this.el.hidden) this.applyPosition();
  }

  start() {
    this.build();
    this.applyScale();
    this.refreshVisibility();
    window.addEventListener("resize", () => this.applyPosition());
  }
}

/** Imperium Maledictum: the Superiority number. */
class ImpmalHud extends FloatingHud {
  last = null;

  getValue() {
    return Number(game.settings.get("impmal", "superiority")) || 0;
  }

  buildBody() {
    const row = document.createElement("div");
    row.className = "ims-row";
    const mk = (act, text, label) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ims-btn";
      b.textContent = text;
      b.setAttribute("aria-label", game.i18n.localize(label));
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.manualChange(act === "plus" ? 1 : -1);
      });
      return b;
    };
    this.valueEl = document.createElement("div");
    this.valueEl.className = "ims-value";
    this.valueEl.textContent = "0";
    row.append(mk("minus", "−", "IMSUP.Minus"), this.valueEl, mk("plus", "+", "IMSUP.Plus"));
    this.body.appendChild(row);
  }

  async manualChange(delta) {
    if (!game.user.isGM) return;
    const min = Number(game.settings.get(MODULE_ID, "minValue")) || 0;
    const { value } = applyDelta(this.getValue(), delta, min);
    if (value !== this.getValue()) await game.settings.set("impmal", "superiority", value);
  }

  update(value = this.getValue(), animate = true) {
    if (!this.el) return;
    this.valueEl.textContent = String(value);
    if (animate && this.last !== null && value !== this.last) {
      this.el.classList.remove("up", "down");
      void this.el.offsetWidth; // restart the animation
      this.el.classList.add(value > this.last ? "up" : "down");
    }
    this.last = value;
  }

  init() {
    this.start();
    this.update(this.getValue(), false);
    Hooks.on("impmal:superiorityChanged", (v) => this.update(Number(v) || 0));
    for (const h of ["createCombat", "deleteCombat", "updateCombat", "combatStart"]) {
      Hooks.on(h, () => this.refreshVisibility());
    }
  }
}

export const SuperiorityHud = new ImpmalHud();
