---
'@jsprismarine/blocks': patch
---

The overlay pack and the generated tables cover the 1.26.70 palette. The 28 blocks 1.26.70 adds take their behavior from Java 26.4, and `minecraft:ice_crystal` and `minecraft:icicle` do too, so they are no longer reviewed Bedrock-only exceptions; `minecraft:disc_press`, which 1.26.70 drops, leaves the pack. `BLOCKS_WITHOUT_CAPTURED_GEOMETRY` lists the 28, which the shape table has no rows for (#3106), so each is a full cube.
