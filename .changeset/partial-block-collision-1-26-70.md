---
'@jsprismarine/blocks': patch
---

The slabs, stairs and walls 1.26.70 adds, and 1.26.60's `minecraft:ice_crystal` and `minecraft:icicle`, no longer collide as full cubes (#4269). A block the shape table has no row for now takes the row of the captured blocks of its kind, those with its behavior family, its state schema and the same Java state, when they all share one shape. `minecraft:ice_crystal` takes `minecraft:amethyst_cluster`'s shape and `minecraft:icicle` takes `minecraft:pointed_dripstone`'s, which Java gives them too. `bedrockGeometrySourceOf` names the block a shape came from, and `bedrockCollisionTopOf` takes the state's values as a third argument.
