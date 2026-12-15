# Imperium Maledictum: Superiority Tracker

Foundry VTT v13/v14, system `impmal`.

* **Automatic Superiority** (active GM only, during a started combat):
  * End of each round: +gain when the number of Troops defeated in that round reaches the threshold (highest Resolve among Troops and Leaders, or a fixed number); +gain per defeated Elite; +gain per defeated Leader.
  * Immediately: -loss for a party member's first Critical Wound in the combat; -loss for a defeated party member (each once per member per combat).
  * Every number is a setting, because the exact values should match your copy of the rulebook (p. 197).
* **Floating window** with the current Superiority for everybody. Drag it anywhere; the position is remembered per user (as a share of the screen, so it survives other resolutions). Double-click the title to reset. The GM gets +/- buttons. Personal scale and on/off switch; the world setting can show it always, only in combat, or never.
* Changes are announced in chat (GM whisper by default).

The module keeps its own counters and does not need impmal-combat-resolve. If you keep both, its chat reminders still appear, which is harmless.

Macro API: `game.modules.get("impmal-superiority-tracker").api.adjust(+1)`.

## WFRP 4e/5e system (`wfrp4e`)

Momentum in 5e is a yes/no status per character, and the system already gains and removes it by itself (melee opposed win, Charge, damage, failed melee test, conditions, end of combat). So this module changes nothing there. It only shows a floating window with everybody who currently has Momentum in the viewed combat.

* Started only when the world uses a 5e rule switch (Edition Configuration: Tests, Career Advancement, Advancement Costs, Armour Criticals or Ambitions set to 5e). The Dark Deals and Resilience/Resolve options are ignored on purpose, they are on by default even in a 4e world. In a pure 4e world the module does nothing at all.
* Same window behaviour as for Imperium Maledictum: drag anywhere, double-click the title to reset, personal scale and on/off switch. The world setting defaults to "Only during combat".
* Players never see hidden tokens. Enemies' Momentum is shown to players unless you turn off "Show enemies' Momentum to players". The GM gets an x button to remove Momentum from a row.

## Foundry installation

Install through Foundry using this Manifest URL:

https://github.com/woopseg/impmal-superiority-tracker/releases/download/v0.2.0/module.json
