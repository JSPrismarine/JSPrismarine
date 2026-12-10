---
'@jsprismarine/prismarine': patch
---

Mob pathfinding passes a block's state to `bedrockCollisionTopOf`, so a top slab of a kind newer than the shape table, such as `minecraft:calcite_slab`, is a full block high rather than half of one (#4269).
