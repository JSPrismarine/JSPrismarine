---
'@jsprismarine/blocks': patch
---

`behaviorFor` gives `minecraft:brittle_ice` its own `jsprismarine:brittle_ice` family in place of the glass family, and the overlay pack names it. `BlockStepOnEvent` gains `standing`, which is true when an entity stands on top of the block, as Java's `Block.stepOn` hears it, and absent when its box moved into the block.
