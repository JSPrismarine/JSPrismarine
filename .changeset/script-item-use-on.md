---
'@jsprismarine/script-host': patch
---

Implement `world.beforeEvents.itemUseOn` and `world.afterEvents.itemUseOn` for packs on `@minecraft/server` 1.19.0 and earlier. A block click with an item in hand raises them after `playerInteractWithBlock`, and canceling the before-event cancels the click.
