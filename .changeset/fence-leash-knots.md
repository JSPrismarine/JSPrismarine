---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/item-behaviors': patch
'@jsprismarine/prismarine': patch
---

Tie the mobs a player leads within 7 blocks of a fence to a knot on it when the player clicks the fence, whatever the hand holds, as Java's `FenceBlock.useWithoutItem` and `LeadItem.bindPlayerMobs` do, reusing a knot already there. A lead used on a fence with nothing to tie no longer leaves a knot behind.
