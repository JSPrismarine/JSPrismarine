---
'@jsprismarine/block-behaviors': patch
---

`WorldActions` has a new optional `blockStateAt(x, y, z)`, which answers what `getBlock` does without the position. A leaf looking for its log, grass and mycelium, farmland looking for water, kelp and the growing vines read the blocks around them through it, and through `getBlock` on a host that leaves it out. The search for a log keeps the leaves it reached in one buffer that every search uses, and a lawn works out what a block above it blocks once for each block state. `lightDampeningOf` takes a block without its position. What decays, spreads and grows is unchanged.
