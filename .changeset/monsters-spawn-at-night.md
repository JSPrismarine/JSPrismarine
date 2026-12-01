---
'@jsprismarine/spawning': patch
'@jsprismarine/prismarine': patch
---

Spawn hostile mobs on open ground at night. A spawn rule's `minecraft:brightness_filter` with `adjust_for_weather` now compares the sky light darkened by the hour and the weather, through the new optional `SpawnWorld.skyDarkenedLight`, as Java's `Monster.isDarkEnoughToSpawn` does. The surface used to read a full sky at every hour, so monsters spawned only in caves.
