---
'@jsprismarine/prismarine': patch
---

Placing a block with an off-center collision box no longer checks the player's overlap against the mirrored half of the cell. The check reads the box through `collisionShapeOf`.
