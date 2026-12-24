---
'@jsprismarine/engine-systems': patch
---

`runRandomTicks` accepts a mask with each section, `SectionOrigin.ticking`, which has one bit for each block that takes random ticks, and reads the world only for a draw that lands on a set bit. The host updates the mask as it writes blocks. The mask replaces the readers a host could add to `WorldAccess` for the same test, so `getBlockRuntimeId`, `getBlockByRuntimeId`, `isRandomlyTickingRuntimeId`, `sectionRuntimeIds` and `sectionRandomTickIds` are removed. A host that passes no mask still answers `isRandomlyTicking`, or the block itself.
