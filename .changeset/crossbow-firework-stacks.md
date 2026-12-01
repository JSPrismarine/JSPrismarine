---
'@jsprismarine/item-behaviors': minor
'@jsprismarine/prismarine': patch
---

Load a crossbow with the whole rocket stack, as Java's `ChargedProjectiles` keeps it, so a rocket it fires flies and bursts by its own flight and explosions. A crossbow's rocket now flies straight from just under the shooter's eyes at Java's speed of 1.6 and explodes on what it hits.

Breaking for `@jsprismarine/item-behaviors`: `WorldActions.takeAmmo` returns an `AmmoStack`, the item and the components its stack carries, rather than the item's identifier.
