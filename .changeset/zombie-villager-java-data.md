---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

A Java client no longer disconnects with "Invalid entity data item type for field 19" when a zombie villager comes into view. The server sent a zombie villager's villager data at a villager's index, where a zombie villager keeps its conversion flag; it now sends it at index 20, and sends no villager data for other entity types. `JavaEntityDataIndex` gains `ZombieVillagerData`.
