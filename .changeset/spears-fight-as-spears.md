---
'@jsprismarine/prismarine': patch
'@jsprismarine/parity': patch
---

Spears now fight as spears rather than plain melee weapons. A player's attack with a piercing weapon stabs along their look: it reaches as far as the weapon's `minecraft:attack_range` says, jabs every entity the stab crosses, deals the weapon's `minecraft:damage_type` once charged past its `minecraft:minimum_attack_charge`, and scales damage with the `minecraft:kinetic_weapon` charge. The `spear-reaches-jabs-and-charges` parity rows now pass, closing https://github.com/JSPrismarine/JSPrismarine/issues/4015.
