---
'@jsprismarine/java-packs': minor
---

Draw a custom block state's own geometry as Java block model elements, with its bones' and cubes' rotations and its `minecraft:transformation` rotation composed into each element's, and draw borrowed tripwire states as well as note block states. `JavaCustomBlockState` now takes `materials`, each material instance's texture short name, in place of `textures`, and optionally `geometry`, `hiddenBones`, `rotation` and `rotationPivot`. `JavaBorrowedBlock` no longer takes `vanilla` and `vanillaModel`: the new `@jsprismarine/java-packs/borrowedBlocks` entry lists each borrowed block with the values its real blocks are sent with, and the converter keeps vanilla's models for those states.
