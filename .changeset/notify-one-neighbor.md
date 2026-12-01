---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Add `WorldActions.notifyNeighbor`, which tells one block that its neighbor changed and no other, Java's `Level.neighborChanged`, with `ContentBlockAccess.notifyNeighbor` and `WorldSystems.neighborChanged` behind it on the server. A repeater or comparator now tells only the block in front of it and that block's neighbors, as Java's `DiodeBlock.updateNeighborsInFront` does, so an observer beside a comparator no longer pulses when the comparator's output changes and its state does not.
