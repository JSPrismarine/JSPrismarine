---
'@jsprismarine/engine-systems': patch
---

`runRandomTicks` also takes a `RandomTickSections`, a list of sections a host can keep from tick to tick and change in place with `splice`, with the part of it to draw from. A section in the list can have a `RandomTickMask`, which says which of its blocks take random ticks, and the driver then reads the world only for a draw that lands on one of them. The host marks each block as it writes it. A host that keeps the list can also answer the new optional `getRandomlyTickedBlock`, which gets the list and the section's place in it, so the block is read where the host stores that section. The mask replaces the readers a host could add to `WorldAccess` for the same test, so `getBlockRuntimeId`, `getBlockByRuntimeId`, `isRandomlyTickingRuntimeId`, `sectionRuntimeIds` and `sectionRandomTickIds` are removed. An array of section corners still works, and the driver then asks `isRandomlyTicking`, or reads the block itself.
