---
'@jsprismarine/entities': patch
'@jsprismarine/item-behaviors': patch
'@jsprismarine/prismarine': patch
---

A wild horse refuses a saddle or horse armor. It grows angry, lets nobody on, and the player keeps the item; before, the saddle left the player's hand and was lost. `minecraft:tamemount` reads `auto_reject_items`, and `rejectsMountItem` says whether a mount refuses an item. `WorldActions` gains an optional `equipOnTarget`, which says whether the entity a use landed on took the item; `minecraft:equippable`'s `equip_on_interact` keeps the item when it did not.
