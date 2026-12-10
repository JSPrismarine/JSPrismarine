---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
---

`behaviorFor` gives `minecraft:ice_crystal` the dripstone family that holds the amethyst clusters, so it pops off without the face it grows from and drops itself, gives `minecraft:packed_ice_bricks` and `minecraft:chiseled_packed_ice` the plain block family, and gives `minecraft:packed_ice`, `minecraft:blue_ice` and `minecraft:brittle_ice` the glass family, which drops the block only to silk touch. The ice family had claimed all six by name, which left water where they broke. The ice family no longer skips packed and blue ice on a random tick, since it holds only ice and frosted ice.
