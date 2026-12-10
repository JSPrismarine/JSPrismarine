---
'@jsprismarine/block-behaviors': patch
---

`dripstoneFamily` runs Java 26.4's `IcicleBlock.randomTick` for the icicle. An icicle hanging from packed ice grows down at pointed dripstone's chance until its column is past four blocks, grows no stalagmite and stops at an opposing tip instead of merging. A segment that does not start its column melts where block light is above 4, water evaporates, or a `#minecraft:melts_icicle_above` block is one or two below it: a stalagmite or a tip with something under it breaks with its drop, and any other segment falls with the segments hanging from it. `WorldActions` takes two optional members for it, `blockLight` and `waterEvaporates`, and `VoxelDimension` implements both.
