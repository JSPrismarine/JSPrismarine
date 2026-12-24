---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': patch
---

A light flood looks at a neighbor's light before it reads the neighbor's block, and passes over one that is already as bright as the step could make it. `BlockLightView` has an optional `sectionAt` that hands the engine a whole section, so a flood no longer looks up the chunk and the section for each block. Light levels and the order the work is done in are unchanged.
