---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

`/summon` takes Bedrock's spawn event overload, `/summon <entityType> <spawnPos> <yRot> <xRot> [spawnEvent] [nameTag]`, so `/summon minecraft:horse ~ ~ ~ 0 0 minecraft:spawn_tame_adult` summons a grown, tamed horse. The event runs in place of `minecraft:entity_spawned`, and a type that has no such event summons nothing. `EntityCommandHost.summon` takes the event as its `spawnEvent` option. An SNBT compound argument now has to open with `{`, so the overload's yaw parses where Java's `<nbt>` would have taken the rest of the line.
