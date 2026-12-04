---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

Java Edition clients see the maps they carry. A filled map's stack carries its `minecraft:map_id`, and the pixels and markers a carried map fills in reach a Java client as `Map Data`. The protocol package defines `Map Data` and the map decoration type registry, and an item stack reads and writes `minecraft:map_id`.
