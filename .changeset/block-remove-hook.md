---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Add the `onRemove` block hook, Java's `affectNeighborsAfterRemoval`: a write that tells its neighbors and replaces a block with a different one raises it on the block that was there, after the new block is written and before its `onPlace`. Removing redstone dust now tells the dust at its corners, a step up or down, which goes dark and redraws, and a removed tripwire hook or piece of string lets the string go. The server also tells comparators when a block they read changes, as Java's `updateNeighbourForOutputSignal` does, so a comparator follows a cake or cauldron behind it.
