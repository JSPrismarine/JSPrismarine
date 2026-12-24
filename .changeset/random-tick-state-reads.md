---
'@jsprismarine/block-behaviors': patch
---

`WorldActions` has a new optional `blockStateAt(x, y, z)`, which answers what `getBlock` does without the position. A leaf looking for its log, grass and mycelium, farmland looking for water, kelp and the growing vines read the blocks around them through it, and through `getBlock` on a host that leaves it out. A leaf first walks straight to the trunk the last leaf beside it found, and searches every way only when no log stands at the end of that one. The search keeps the leaves it reached in one buffer that every search uses, and a lawn works out what a block above it blocks once for each block state. `lightDampeningOf` takes a block without its position. `fluidOfBlockAt`, from `@jsprismarine/block-behaviors/rules/fluid`, is gone; `fluidAt` reads the fluid at a position. What decays, spreads and grows is unchanged.
