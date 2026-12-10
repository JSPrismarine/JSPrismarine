---
'@jsprismarine/prismarine': patch
---

An `ItemStackRequest` no longer reaches the slots of a block's screen once the player has left that block's world, has its eyes as far from the block's box as its block interaction range plus 4, or the block is gone, as Java closes such a screen. A furnace that lit and an anvil that wore down still count as the same block.
