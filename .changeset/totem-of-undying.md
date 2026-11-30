---
'@jsprismarine/prismarine': patch
---

Let a totem of undying save its holder as Java's `checkTotemDeathProtection` does: a lethal blow that does not bypass invulnerability leaves a player or mob holding one at 1 health, clears its effects, applies the totem's `death_effects` and uses it up. Before, nothing called the totem and its holder died. `Item.rawComponent` reads a data component as written, and the entity host can answer the new `useDeathProtection`.
