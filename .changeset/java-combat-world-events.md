---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
'@jsprismarine/lighting': patch
'@jsprismarine/errors': patch
---

Java Edition clients now see combat and the world's events. A blow flashes the entity it hit and plays its hurt sound, tilts a hurt player's camera toward it and pushes the player back. Java clients also see other players' arm swings, critical and magic critical hits, animals falling in love, and entering and leaving combat. In the world, a Java client sees block events such as a chest's lid, other players' block breaking, a zombie at a door, a villager's sparkles, explosions, sign text in chunks and when it changes, and the light a block change moves. The light engine reports the sections whose light changed through `takeChangedSections`, and the protocol package defines the Java packets these need. A Java chunk now carries its block entities, so the `JavaChunkHasBlockEntities` error is gone.
