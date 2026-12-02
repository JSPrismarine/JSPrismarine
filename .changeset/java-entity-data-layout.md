---
'@jsprismarine/protocol': patch
---

Add `ENTITY_DATA` to `@jsprismarine/protocol/java/versions/newest`, which gives the index and serializer of each synced field of each Java entity type, read from the release's server jar. Look up a field by type and Java name, such as `ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_VILLAGER_DATA')`. The same field sits at different indices on different types.
