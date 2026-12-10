---
'@jsprismarine/mapping': patch
'@jsprismarine/items': patch
---

The packages export the Java 26.4 tables, which map onto the 1.26.70 palette of the new Bedrock default, in place of 26.3's. Java 26.4 adds the jukebox's `playlist_mode`, which Bedrock has no state for, to the dropped properties; the repeater's `locked` and the scaffolding's `bottom` leave them, since 1.26.70 gives both blocks those states. `minecraft:ice_caves` maps in both directions. The 26.3 tables stay committed for the 26.3 pair, where `minecraft:ice_caves` is still a loss.
