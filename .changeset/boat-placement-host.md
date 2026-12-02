---
'@jsprismarine/prismarine': patch
---

Answer the item behaviors' view queries, so a boat goes onto the water a player looks at: the player's view is traced from its eyes out to its block interaction range, stopping at a block's shape or a fluid's surface, a boat is refused where the player's eyes are inside an entity or the boat would overlap a block or another boat, and a placed entity takes the yaw and custom name its item gives.
